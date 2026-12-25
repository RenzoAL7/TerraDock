# Dos nubes: la aplicación en AWS y su base de datos en Oracle Cloud, unidas
# por una conexión privada (VPN).
# Ilustrativo: faltan las rutas y las reglas de tráfico de cada red.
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

# --- AWS: la aplicación ---
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
}

resource "aws_subnet" "app" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.1.0/24"
}

resource "aws_instance" "app" {
  ami           = var.ami_id
  instance_type = "t3.small"
  subnet_id     = aws_subnet.app.id
}

resource "aws_vpn_gateway" "main" {
  vpc_id = aws_vpc.main.id
}

# --- La VPN: cada nube necesita la dirección de la otra ---
resource "aws_customer_gateway" "oracle" {
  type       = "ipsec.1"
  bgp_asn    = 31898
  ip_address = var.oracle_vpn_ip
}

resource "aws_vpn_connection" "oracle" {
  type                = "ipsec.1"
  vpn_gateway_id      = aws_vpn_gateway.main.id
  customer_gateway_id = aws_customer_gateway.oracle.id
  static_routes_only  = true
}

# Aquí se cruzan las nubes: Oracle recibe la dirección que da AWS.
resource "oci_core_cpe" "aws" {
  compartment_id = var.compartment_id
  display_name   = "aws"
  ip_address     = aws_vpn_connection.oracle.tunnel1_address
}

resource "oci_core_ipsec" "aws" {
  compartment_id = var.compartment_id
  display_name   = "vpn-aws"
  cpe_id         = oci_core_cpe.aws.id
  drg_id         = oci_core_drg.main.id
  static_routes  = [aws_vpc.main.cidr_block]
}

# --- Oracle Cloud: los datos ---
# Las direcciones de las dos redes no pueden coincidir: 10.0 en AWS, 10.1 aquí.
resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  display_name   = "data"
  cidr_blocks    = ["10.1.0.0/16"]
}

resource "oci_core_subnet" "data" {
  compartment_id             = var.compartment_id
  vcn_id                     = oci_core_vcn.main.id
  display_name               = "data"
  cidr_block                 = "10.1.1.0/24"
  prohibit_public_ip_on_vnic = true
}

resource "oci_core_drg" "main" {
  compartment_id = var.compartment_id
  display_name   = "gateway"
}

resource "oci_core_drg_attachment" "main" {
  drg_id       = oci_core_drg.main.id
  display_name = "data"

  network_details {
    id   = oci_core_vcn.main.id
    type = "VCN"
  }
}

resource "oci_database_autonomous_database" "orders" {
  compartment_id           = var.compartment_id
  display_name             = "orders"
  db_name                  = "orders"
  db_workload              = "OLTP"
  compute_model            = "ECPU"
  compute_count            = 2
  data_storage_size_in_tbs = 1
  admin_password           = var.admin_password
  subnet_id                = oci_core_subnet.data.id
}

variable "ami_id" {
  description = "Imagen de la máquina de AWS"
}

variable "oracle_vpn_ip" {
  description = "Dirección del túnel de Oracle. Se conoce después de crearlo: empieza con una provisional"
}

variable "compartment_id" {
  description = "Compartimento de Oracle Cloud donde se crea todo"
}

variable "admin_password" {
  description = "Contraseña del administrador de la base de datos"
  sensitive   = true
}
