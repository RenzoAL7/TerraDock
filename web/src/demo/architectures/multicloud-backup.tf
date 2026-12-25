# Dos nubes: cada archivo que llega a AWS se copia a Oracle Cloud.
# Para funcionar, la función necesita además su código y una clave de Oracle.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws" }
    oci = { source = "oracle/oci" }
  }
}

# Un proveedor por nube: Terraform habla con las dos desde el mismo código.
provider "aws" {
  region = "us-east-1"
}

provider "oci" {
  region = "us-phoenix-1"
}

# --- AWS: los archivos originales ---
resource "aws_s3_bucket" "documents" {
  bucket_prefix = "documents-"
}

resource "aws_s3_bucket_notification" "documents" {
  bucket = aws_s3_bucket.documents.id

  lambda_function {
    lambda_function_arn = aws_lambda_function.copy.arn
    events              = ["s3:ObjectCreated:*"]
  }

  depends_on = [aws_lambda_permission.bucket]
}

resource "aws_lambda_function" "copy" {
  function_name = "copy-to-oracle"
  role          = aws_iam_role.copy.arn
  runtime       = "python3.13"
  handler       = "index.handler"
  filename      = "copy.zip"

  # Aquí se cruzan las nubes: la función de AWS recibe el bucket de Oracle.
  environment {
    variables = { TARGET_BUCKET = oci_objectstorage_bucket.copies.name }
  }
}

resource "aws_lambda_permission" "bucket" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.copy.function_name
  principal     = "s3.amazonaws.com"
  source_arn    = aws_s3_bucket.documents.arn
}

resource "aws_iam_role" "copy" {
  name = "copy-function"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "copy" {
  name = "read-documents"
  role = aws_iam_role.copy.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "s3:GetObject"
      Resource = "${aws_s3_bucket.documents.arn}/*"
    }]
  })
}

# --- Oracle Cloud: las copias ---
resource "oci_objectstorage_bucket" "copies" {
  compartment_id = var.compartment_id
  namespace      = var.namespace
  name           = "document-copies"
  access_type    = "NoPublicAccess"
  versioning     = "Enabled"
}

variable "compartment_id" {
  description = "Compartimento de Oracle Cloud donde se crea el bucket"
}

variable "namespace" {
  description = "Espacio de nombres de Object Storage"
}
