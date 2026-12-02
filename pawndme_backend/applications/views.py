from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.permissions import IsAdopter, IsShelterStaff
from animals.models import Animal
from .models import Application
from .serializers import ApplicationInputSerializer, ApplicationSerializer, MyApplicationSerializer


@api_view(['POST'])
@permission_classes([IsAdopter])
def apply(request, animal_id):
    animal = get_object_or_404(Animal, pk=animal_id)
    # Checked first: applying reserves the pet, so a repeat would otherwise look "not available"
    if Application.objects.filter(user=request.user, animal=animal).exists():
        return Response({'detail': 'You already applied'}, status=400)

    if animal.status != 'available':
        return Response({'detail': 'This animal is not available for adoption'}, status=400)

    serializer = ApplicationInputSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=400)

    serializer.save(user=request.user, animal=animal)
    # The pet is held for this adopter while the shelter reviews the application
    animal.status = 'reserved'
    animal.save(update_fields=['status'])
    return Response({'detail': 'Application sent'}, status=201)


def sync_animal_status(application):
    """Move the pet's status along with the shelter's decision on an application.
    Staff can still change the pet's status by hand afterwards."""
    animal = application.animal
    if application.status == Application.Status.APPROVED:
        animal.status = 'adopted'
    elif application.status == Application.Status.DECLINED:
        # Free the pet only if nobody else is still waiting for it
        others_open = animal.applications.exclude(pk=application.pk).exclude(
            status=Application.Status.DECLINED).exists()
        animal.status = 'reserved' if others_open else 'available'
    else:
        animal.status = 'reserved'
    animal.save(update_fields=['status'])


@api_view(['GET'])
@permission_classes([IsAdopter])
def my_applications(request):
    applications = Application.objects.filter(user=request.user).select_related(
        'animal', 'animal__shelter').prefetch_related('animal__photos')
    data = MyApplicationSerializer(applications, many=True, context={'request': request}).data
    return Response({'count': len(data), 'results': data})


@api_view(['GET'])
@permission_classes([IsShelterStaff])
def application_list(request):
    applications = Application.objects.filter(animal__shelter=request.user.shelter).select_related('animal')
    data = ApplicationSerializer(applications, many=True).data
    return Response({'count': len(data), 'results': data})


@api_view(['GET', 'PATCH'])
@permission_classes([IsShelterStaff])
def application_detail(request, pk):
    application = get_object_or_404(
        Application.objects.select_related('animal'), pk=pk, animal__shelter=request.user.shelter,
    )
    if request.method == 'PATCH':
        status = request.data.get('status')
        if status not in Application.Status.values:
            return Response({'status': ['Choose a valid application status.']}, status=400)
        application.status = status
        application.save(update_fields=['status'])
        sync_animal_status(application)
    return Response(ApplicationSerializer(application).data)
