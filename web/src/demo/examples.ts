const network = `# Ejemplo para explorar: no crea infraestructura.
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  enable_dns_support = true
}

resource "aws_subnet" "app" {
  vpc_id = aws_vpc.main.id
  cidr_block = "10.0.1.0/24"
}

resource "aws_instance" "api" {
  ami = var.ami_id
  instance_type = "t3.micro"
  subnet_id = aws_subnet.app.id
  tags = { Name = "payments-api" }
}

variable "ami_id" {
  description = "AMI de las instancias"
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
  vpc_id = aws_vpc.main.id
  cidr_block = "10.0.2.0/24"
}

resource "aws_instance" "worker" {
  ami = var.ami_id
  instance_type = "t3.small"
  subnet_id = aws_subnet.workers.id
  tags = { Name = "background-worker" }
}
`,
  },
  {
    id: "web-app",
    name: "Aplicación web",
    detail: "El ejemplo de la app: balanceador, instancias y base de datos.",
    content: webApp,
  },
];
