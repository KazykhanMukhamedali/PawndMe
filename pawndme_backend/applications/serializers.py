from rest_framework import serializers
from .models import Application


class ApplicationInputSerializer(serializers.ModelSerializer):
    class Meta:
        model = Application
        fields = ['full_name', 'phone', 'email', 'message']


class ApplicationSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    animal = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = ['id', 'animal', 'full_name', 'phone', 'email', 'message', 'created_at', 'status', 'status_label']

    def get_animal(self, application):
        return {'id': application.animal.id, 'name': application.animal.name}


class MyApplicationSerializer(serializers.ModelSerializer):
    """An adopter's own application, with enough pet info to show it as a card."""
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    animal = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = ['id', 'animal', 'created_at', 'status', 'status_label']

    def get_animal(self, application):
        animal = application.animal
        photos = animal.photos.all()  # uses the prefetch from the view
        photo = photos[0] if photos else None
        return {
            'id': animal.id,
            'name': animal.name,
            'breed': animal.breed,
            'type': animal.type,
            'location': animal.location,
            'shelter': animal.shelter.name,
            'photo': self.context['request'].build_absolute_uri(photo.image.url) if photo else None,
        }
