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
