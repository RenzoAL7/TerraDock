import { LESSON } from "./lesson/firstNetwork";
import azureWeb from "./architectures/azure-web.tf?raw";
import googleApi from "./architectures/google-api.tf?raw";
import multicloudBackup from "./architectures/multicloud-backup.tf?raw";
import multicloudDatabase from "./architectures/multicloud-database.tf?raw";
import multicloudWeb from "./architectures/multicloud-web.tf?raw";
import serverlessApi from "./architectures/serverless-api.tf?raw";

const network = `# Ejemplo para explorar: no crea infraestructura.
resource "aws_vpc" "main" {
  cidr_block         = "10.0.0.0/16"
  enable_dns_support = true
}

resource "aws_subnet" "app" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.1.0/24"
}

resource "aws_instance" "api" {
  ami           = var.ami_id
  instance_type = "t3.micro"
  subnet_id     = aws_subnet.app.id
  tags          = { Name = "payments-api" }
}

variable "ami_id" {
  description = "AMI de las instancias"
}
`;

const oracle = `# Oracle Cloud (OCI): el mismo diagrama, con sus propios servicios.
resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  display_name   = "red-principal"
  cidr_blocks    = ["10.0.0.0/16"]
}

resource "oci_core_internet_gateway" "main" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = "salida-a-internet"
}

resource "oci_core_route_table" "public" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = "rutas-publicas"

  route_rules {
    destination       = "0.0.0.0/0"
    network_entity_id = oci_core_internet_gateway.main.id
  }
}

resource "oci_core_subnet" "public" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = "subred-publica"
  cidr_block     = "10.0.1.0/24"
  route_table_id = oci_core_route_table.public.id
}

resource "oci_core_network_security_group" "web" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = "trafico-web"
}

resource "oci_core_instance" "web" {
  compartment_id      = var.compartment_id
  availability_domain = var.availability_domain
  display_name        = "servidor-web"
  shape               = "VM.Standard.E5.Flex"

  shape_config {
    ocpus         = 1
    memory_in_gbs = 8
  }

  create_vnic_details {
    subnet_id = oci_core_subnet.public.id
    nsg_ids   = [oci_core_network_security_group.web.id]
  }

  source_details {
    source_type = "image"
    source_id   = var.image_id
  }
}

resource "oci_objectstorage_bucket" "assets" {
  compartment_id = var.compartment_id
  namespace      = var.namespace
  name           = "archivos-web"
  access_type    = "NoPublicAccess"
}

variable "compartment_id" {
  description = "Compartimento donde se crea todo"
}

variable "availability_domain" {
  description = "Dominio de disponibilidad de la máquina"
}

variable "image_id" {
  description = "Imagen con la que arranca la máquina"
}

variable "namespace" {
  description = "Espacio de nombres de Object Storage"
}
`;

// The project the app opens with. The demo has a single file, so its files
// go one after another.
const webApp = Object.values(
  import.meta.glob<string>("../../../examples/web-app/*.tf", {
    eager: true,
    query: "?raw",
    import: "default",
  }),
).join("\n");

export const examples = [
  {
    id: "payments-api",
    name: "Red y aplicación",
    detail: "Una instancia dentro de su subred y su VPC.",
    content: network,
  },
  {
    id: "payments-workers",
    name: "Dos subredes",
    detail: "El mismo ejemplo con una segunda instancia.",
    content:
      network +
      `
resource "aws_subnet" "workers" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.2.0/24"
}

resource "aws_instance" "worker" {
  ami           = var.ami_id
  instance_type = "t3.small"
  subnet_id     = aws_subnet.workers.id
  tags          = { Name = "background-worker" }
}
`,
  },
  {
    id: "oci-network",
    name: "Red en Oracle Cloud",
    detail: "Una máquina en su subred, con salida a internet y un bucket.",
    content: oracle,
  },
  {
    id: "azure-web",
    name: "Web en Azure",
    detail: "Una máquina con dirección pública y PostgreSQL en privado.",
    content: azureWeb,
  },
  {
    id: "google-api",
    name: "API en Google Cloud",
    detail: "Un contenedor en Cloud Run, con PostgreSQL y archivos.",
    content: googleApi,
  },
  {
    id: "web-app",
    name: "Aplicación web",
    detail: "El ejemplo de la app: balanceador, instancias y base de datos.",
    content: webApp,
  },
  {
    id: "serverless-api",
    name: "API sin servidores",
    detail: "Una API, la función que responde y la tabla con los datos.",
    content: serverlessApi,
  },
  {
    id: "multicloud-backup",
    name: "Copia en otra nube",
    detail: "Multicloud: los archivos de AWS se copian a Oracle Cloud.",
    content: multicloudBackup,
  },
  {
    id: "multicloud-web",
    name: "La misma web en dos nubes",
    detail: "Multicloud: si AWS falla, responde Oracle Cloud.",
    content: multicloudWeb,
  },
  {
    id: "multicloud-database",
    name: "Aplicación y datos en nubes distintas",
    detail: "Multicloud: la aplicación en AWS, la base de datos en Oracle.",
    content: multicloudDatabase,
  },
];

/** What the demo can open: the lesson, and the examples. */
export const openable = [LESSON, ...examples];

/**
 * The one an address asks for (/demo/#web-app), so that the landing can
 * link to each one. Without one, or with an unknown one, the first example.
 */
export const exampleIn = (hash: string) =>
  openable.find(({ id }) => hash === `#${id}`) ?? examples[0];
