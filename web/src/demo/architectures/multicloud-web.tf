# Dos nubes: la misma web en AWS y en Oracle Cloud. Si AWS falla, el DNS
# lleva a los visitantes a la otra.
# Ilustrativo: faltan las reglas de tráfico y los destinos de cada balanceador.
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
  region = "us-ashburn-1"
}

# --- DNS: a qué nube va cada visitante ---
resource "aws_route53_health_check" "primary" {
  type              = "HTTPS"
  fqdn              = aws_lb.web.dns_name
  port              = 443
  resource_path     = "/"
  request_interval  = 30
  failure_threshold = 3
}

resource "aws_route53_record" "primary" {
  zone_id         = var.zone_id
  name            = var.domain
  type            = "A"
  set_identifier  = "aws"
  health_check_id = aws_route53_health_check.primary.id

  failover_routing_policy {
    type = "PRIMARY"
  }

  alias {
    name                   = aws_lb.web.dns_name
    zone_id                = aws_lb.web.zone_id
    evaluate_target_health = true
  }
}

# Aquí se cruzan las nubes: un registro de AWS apunta a una IP de Oracle.
resource "aws_route53_record" "secondary" {
  zone_id        = var.zone_id
  name           = var.domain
  type           = "A"
  ttl            = 60
  set_identifier = "oracle"
  records        = [oci_load_balancer_load_balancer.web.ip_address_details[0].ip_address]

  failover_routing_policy {
    type = "SECONDARY"
  }
}

# --- AWS: la web principal ---
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
}

resource "aws_subnet" "public_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.1.0/24"
  availability_zone = "us-east-1a"
}

resource "aws_subnet" "public_b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.2.0/24"
  availability_zone = "us-east-1b"
}

resource "aws_lb" "web" {
  name               = "web"
  load_balancer_type = "application"
  subnets            = [aws_subnet.public_a.id, aws_subnet.public_b.id]
}

resource "aws_instance" "web" {
  ami           = var.ami_id
  instance_type = "t3.small"
  subnet_id     = aws_subnet.public_a.id
}

# --- Oracle Cloud: la web de reserva ---
resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  display_name   = "web"
  cidr_blocks    = ["10.1.0.0/16"]
}

resource "oci_core_internet_gateway" "main" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
}

resource "oci_core_subnet" "public" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = "public"
  cidr_block     = "10.1.1.0/24"
}

resource "oci_load_balancer_load_balancer" "web" {
  compartment_id = var.compartment_id
  display_name   = "web"
  shape          = "flexible"
  subnet_ids     = [oci_core_subnet.public.id]

  shape_details {
    minimum_bandwidth_in_mbps = 10
    maximum_bandwidth_in_mbps = 100
  }
}

resource "oci_core_instance" "web" {
  compartment_id      = var.compartment_id
  availability_domain = var.availability_domain
  display_name        = "web"
  shape               = "VM.Standard.E5.Flex"

  shape_config {
    ocpus         = 1
    memory_in_gbs = 8
  }

  create_vnic_details {
    subnet_id = oci_core_subnet.public.id
  }

  source_details {
    source_type = "image"
    source_id   = var.image_id
  }
}

variable "domain" {
  description = "El dominio de la web"
}

variable "zone_id" {
  description = "La zona de Route 53 de ese dominio"
}

variable "ami_id" {
  description = "Imagen de la máquina de AWS"
}

variable "compartment_id" {
  description = "Compartimento de Oracle Cloud donde se crea todo"
}

variable "availability_domain" {
  description = "Dominio de disponibilidad de la máquina de Oracle"
}

variable "image_id" {
  description = "Imagen de la máquina de Oracle"
}
