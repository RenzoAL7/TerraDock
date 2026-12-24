import { ArrowRight, FileCode2, Network } from "lucide-react";
import instanceIcon from "../assets/aws/Arch_Amazon-EC2_64.svg";
import vpcIcon from "../assets/aws/Arch_Amazon-Virtual-Private-Cloud_64.svg";
import subnetIcon from "../assets/aws/Private-subnet_32.svg";

const exampleCode = [
  "# payments-api / main.tf",
  "",
  'resource "aws_vpc" "main" {',
  '  cidr_block = "10.0.0.0/16"',
  "}",
  "",
  'resource "aws_subnet" "app" {',
  "  vpc_id = aws_vpc.main.id",
  '  cidr_block = "10.0.1.0/24"',
  "}",
  "",
  'resource "aws_instance" "api" {',
  "  ami = var.ami_id",
  '  instance_type = "t3.micro"',
  "  subnet_id = aws_subnet.app.id",
  "}",
];

function CodeSample() {
  return (
    <div className="example-code">
      <div className="example-panel-heading">
        <span>
          <FileCode2 size={14} /> main.tf
        </span>
      </div>
      <pre aria-label="Fragmento ilustrativo de Terraform: VPC, subnet e instancia EC2">
        <code>
          {exampleCode.map((line, index) => (
            <span
              className={`code-line${index >= 11 ? " code-highlight" : ""}`}
              key={index}
            >
              <span className="line-number" aria-hidden="true">
                {index + 1}
              </span>
              <span>
                {line.startsWith("#") ? (
                  <span className="syntax-comment">{line}</span>
                ) : (
                  line.split(/("[^"]*"|\bresource\b)/g).map((part, token) => (
                    <span
                      className={
                        part.startsWith('"')
                          ? "syntax-string"
                          : part === "resource"
                            ? "syntax-keyword"
                            : undefined
                      }
                      key={token}
                    >
                      {part}
                    </span>
                  ))
                )}
                {"\n"}
              </span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

function ArchitectureSample() {
  return (
    <div
      className="example-architecture"
      role="img"
      aria-label="Arquitectura de ejemplo: la VPC main contiene la subnet app, que contiene la instancia EC2 api de tipo t3.micro. Son recursos declarados, no un despliegue verificado."
    >
      <div className="example-panel-heading">
        <span>
          <Network size={14} /> Arquitectura
        </span>
      </div>
      <div className="architecture-canvas">
        <div className="vpc-boundary">
          <div className="resource-heading">
            <img src={vpcIcon} alt="" width={22} height={22} />
            <span>
              VPC <strong>main</strong>
            </span>
            <span>10.0.0.0/16</span>
          </div>
          <div className="subnet-boundary">
            <div className="resource-heading">
              <img src={subnetIcon} alt="" width={20} height={20} />
              <span>
                Subnet <strong>app</strong>
              </span>
              <span>10.0.1.0/24</span>
            </div>
            <div className="instance-node">
              <img src={instanceIcon} alt="" width={32} height={32} />
              <div>
                <strong>api</strong>
                <span>EC2 instance, t3.micro</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EditorExample() {
  return (
    <figure
      className="editor-example"
      id="ejemplo"
      tabIndex={-1}
      aria-labelledby="example-caption"
    >
      <div className="example-topbar">
        <span className="example-project">payments-api</span>
        <span className="example-badge">Ejemplo estático</span>
      </div>
      <div
        className="example-scroll"
        role="region"
        aria-label="Muestra del editor: código a la izquierda y arquitectura a la derecha"
        tabIndex={0}
      >
        <div className="example-split">
          <CodeSample />
          <ArchitectureSample />
        </div>
      </div>
      <figcaption id="example-caption">
        <span>No edita archivos ni representa infraestructura desplegada.</span>
        <a className="text-link" href="./demo/">
          Abrir demo interactiva <ArrowRight size={16} aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}
