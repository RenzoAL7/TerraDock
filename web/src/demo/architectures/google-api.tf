# Una API en Google Cloud. Google administra los servidores: tú pones la imagen.
provider "google" {
  project = var.project_id
  region  = "us-central1"
}

resource "google_cloud_run_v2_service" "api" {
  name                = "api-tienda"
  location            = "us-central1"
  deletion_protection = false

  template {
    service_account = google_service_account.api.email

    containers {
      image = var.api_image

      env {
        name  = "BUCKET"
        value = google_storage_bucket.images.name
      }

      # La contraseña llega desde Secret Manager, no desde el código.
      env {
        name = "DB_PASSWORD"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.db_password.secret_id
            version = "latest"
          }
        }
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.db.connection_name]
      }
    }
  }

  depends_on = [
    google_secret_manager_secret_version.db_password,
    google_secret_manager_secret_iam_member.api,
  ]
}

# Cualquiera puede llamar a la API.
resource "google_cloud_run_v2_service_iam_member" "public" {
  name     = google_cloud_run_v2_service.api.name
  location = google_cloud_run_v2_service.api.location
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# La identidad de la API, con los permisos justos.
resource "google_service_account" "api" {
  account_id   = "api-tienda"
  display_name = "API de la tienda"
}

resource "google_project_iam_member" "api_database" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = google_service_account.api.member
}

resource "google_secret_manager_secret_iam_member" "api" {
  secret_id = google_secret_manager_secret.db_password.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.api.member
}

resource "google_storage_bucket_iam_member" "api" {
  bucket = google_storage_bucket.images.name
  role   = "roles/storage.objectUser"
  member = google_service_account.api.member
}

# La base de datos: sin redes autorizadas, solo se entra con ese permiso.
resource "google_sql_database_instance" "db" {
  name                = "tienda"
  region              = "us-central1"
  database_version    = "POSTGRES_17"
  deletion_protection = false

  settings {
    edition = "ENTERPRISE"
    tier    = "db-f1-micro"
  }
}

resource "google_sql_user" "api" {
  name     = "api"
  instance = google_sql_database_instance.db.name
  password = var.db_password
}

resource "google_secret_manager_secret" "db_password" {
  secret_id = "tienda-db-password"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "db_password" {
  secret      = google_secret_manager_secret.db_password.id
  secret_data = var.db_password
}

# Las imágenes de los productos, sin acceso público.
resource "google_storage_bucket" "images" {
  name                        = var.bucket_name
  location                    = "US"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
}

variable "project_id" {
  description = "Identificador de tu proyecto de Google Cloud"
}

variable "api_image" {
  description = "Imagen del contenedor con tu API"
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "bucket_name" {
  description = "Nombre del bucket: no puede repetirse en todo Google Cloud"
}

variable "db_password" {
  description = "Contraseña de la base de datos"
  sensitive   = true
}
