from django.urls import path
from . import views

urlpatterns = [
    path("", views.index, name="index"),
    path("api/translate/", views.api_translate, name="api_translate"),
]
