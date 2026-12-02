from django.test import TestCase
from rest_framework.test import APIClient

from config.test_helpers import animal_form, client_for, make_adopter, make_staff

APPLICATION = {
    'full_name': 'Anna Ivanova',
    'phone': '+77001234567',
    'email': 'anna@mail.com',
    'message': 'I live in a house with a garden and I had a dog before.',
}


class ApplicationTests(TestCase):
    def setUp(self):
        self.guest = APIClient()
        self.staff = make_staff()
        self.staff_client = client_for(self.staff)
        self.adopter_client = client_for(make_adopter())

        response = self.staff_client.post('/api/animals/', animal_form(), format='multipart')
        self.animal_id = response.data['id']
        self.url = '/api/animals/%d/apply/' % self.animal_id

    def animal_status(self):
        return self.staff_client.get('/api/animals/%d/' % self.animal_id).data['status']

    def set_animal_status(self, status):
        response = self.staff_client.patch('/api/animals/%d/status/' % self.animal_id, {'status': status}, format='json')
        self.assertEqual(response.status_code, 200)

    def review(self, status):
        item = self.staff_client.get('/api/applications/').data['results'][0]
        response = self.staff_client.patch(f"/api/applications/{item['id']}/", {'status': status}, format='json')
        self.assertEqual(response.status_code, 200)

    def test_applying_reserves_the_animal(self):
        self.assertEqual(self.animal_status(), 'available')
        self.adopter_client.post(self.url, APPLICATION, format='json')
        self.assertEqual(self.animal_status(), 'reserved')
        other_adopter = client_for(make_adopter('petr@mail.com'))
        self.assertEqual(other_adopter.post(self.url, APPLICATION, format='json').status_code, 400)

    def test_review_decision_updates_animal_status(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        self.review('approved')
        self.assertEqual(self.animal_status(), 'adopted')
        self.review('declined')
        self.assertEqual(self.animal_status(), 'available')
        self.review('in_review')
        self.assertEqual(self.animal_status(), 'reserved')

    def test_declining_keeps_reserved_while_others_wait(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        self.set_animal_status('available')
        client_for(make_adopter('petr@mail.com')).post(self.url, APPLICATION, format='json')
        self.review('declined')  # newest application first
        self.assertEqual(self.animal_status(), 'reserved')

    def test_manual_status_change_still_works(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        self.set_animal_status('available')
        self.assertEqual(self.animal_status(), 'available')

    def test_send_application(self):
        response = self.adopter_client.post(self.url, APPLICATION, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['detail'], 'Application sent')

    def test_empty_field(self):
        data = dict(APPLICATION)
        data['phone'] = ''
        response = self.adopter_client.post(self.url, data, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('phone', response.data)

    def test_animal_not_available(self):
        self.staff_client.patch('/api/animals/%d/status/' % self.animal_id, {'status': 'reserved'}, format='json')
        response = self.adopter_client.post(self.url, APPLICATION, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], 'This animal is not available for adoption')

    def test_guest_must_log_in(self):
        response = self.guest.post(self.url, APPLICATION, format='json')
        self.assertEqual(response.status_code, 401)

    def test_second_application(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        response = self.adopter_client.post(self.url, APPLICATION, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], 'You already applied')
        detail = self.adopter_client.get('/api/animals/%d/' % self.animal_id)
        self.assertTrue(detail.data['has_applied'])

    def test_shelter_staff_cannot_apply(self):
        response = self.staff_client.post(self.url, APPLICATION, format='json')
        self.assertEqual(response.status_code, 403)

    def test_shelter_sees_applications(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        self.set_animal_status('available')  # staff reopens the pet by hand
        other_adopter = client_for(make_adopter('petr@mail.com'))
        other_adopter.post(self.url, dict(APPLICATION, full_name='Petr Petrov'), format='json')
        response = self.staff_client.get('/api/applications/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 2)
        item = response.data['results'][0]
        for field in ['full_name', 'phone', 'email', 'message', 'animal']:
            self.assertIn(field, item)

        other_staff = client_for(make_staff('other@mail.com', 'Other Shelter', 'Astana'))
        self.assertEqual(other_staff.get('/api/applications/').data['count'], 0)
        self.assertEqual(self.adopter_client.get('/api/applications/').status_code, 403)

    def test_adopter_sees_own_applications(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        other_adopter = client_for(make_adopter('petr@mail.com'))
        self.assertEqual(other_adopter.get('/api/my-applications/').data['count'], 0)

        response = self.adopter_client.get('/api/my-applications/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 1)
        item = response.data['results'][0]
        self.assertEqual(item['status'], 'new')
        self.assertEqual(item['status_label'], 'New')
        self.assertEqual(item['animal']['id'], self.animal_id)
        self.assertNotIn('phone', item)

        self.assertEqual(self.staff_client.get('/api/my-applications/').status_code, 403)
        self.assertEqual(self.guest.get('/api/my-applications/').status_code, 401)

    def test_only_own_shelter_can_review_application(self):
        self.adopter_client.post(self.url, APPLICATION, format='json')
        item = self.staff_client.get('/api/applications/').data['results'][0]
        url = f"/api/applications/{item['id']}/"
        self.assertEqual(item['status'], 'new')
        other_staff = client_for(make_staff('other@mail.com', 'Other Shelter', 'Astana'))
        self.assertEqual(other_staff.get(url).status_code, 404)
        self.assertEqual(other_staff.patch(url, {'status': 'approved'}, format='json').status_code, 404)
        self.assertEqual(self.adopter_client.get(url).status_code, 403)
        self.assertEqual(self.staff_client.patch(url, {'status': 'invalid'}, format='json').status_code, 400)
        for status in ('in_review', 'approved', 'declined'):
            self.assertEqual(self.staff_client.patch(url, {'status': status}, format='json').status_code, 200)
            self.assertEqual(self.staff_client.get(url).data['status'], status)
