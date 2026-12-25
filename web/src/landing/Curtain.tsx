import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MoveHorizontal } from "lucide-react";
import { iconImages } from "../lib/iconImages";
import { Hcl } from "./Hcl";
import { useText } from "./text";

/** A block of the project: what it says and how it is drawn. */
interface Block {
  code: string;
  icon: string;
  name: string;
  /** The service, always beside its icon, and the value that matters. */
  service: string;
  value?: string;
}
interface Project {
  cloud: string;
  network: Block;
  subnet: Block;
  server: Block;
  /** Outside the network. The first one points at a part of it. */
  linked: Block & { to: "network" | "server" };
  alone: Block;
}

/** The same small project in each cloud. A comment stands for what is left out. */
export const projects: Project[] = [
  {
    cloud: "AWS",
    network: {
      code: `resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
}`,
      icon: "Arch_Amazon-Virtual-Private-Cloud_64",
      name: "main",
      service: "VPC",
      value: "10.0.0.0/16",
    },
    subnet: {
      code: `resource "aws_subnet" "web" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.1.0/24"
}`,
      icon: "Private-subnet_32",
      name: "web",
      service: "Subnet",
      value: "10.0.1.0/24",
    },
    server: {
      code: `resource "aws_instance" "web" {
  ami           = var.ami_id
  instance_type = "t3.micro"
  subnet_id     = aws_subnet.web.id
}`,
      icon: "Arch_Amazon-EC2_64",
      name: "web",
      service: "Amazon EC2",
      value: "t3.micro",
    },
    linked: {
      to: "server",
      code: `resource "aws_eip" "web" {
  instance = aws_instance.web.id
}`,
      icon: "Res_Amazon-EC2_Elastic-IP-Address_48",
      name: "web",
      service: "Elastic IP",
    },
    alone: {
      code: `resource "aws_s3_bucket" "files" {
  bucket_prefix = "files-"
}`,
      icon: "Arch_Amazon-Simple-Storage-Service_64",
      name: "files",
      service: "Amazon S3",
    },
  },
  {
    cloud: "Azure",
    network: {
      code: `resource "azurerm_virtual_network" "main" {
  address_space = ["10.0.0.0/16"]
  # …
}`,
      icon: "10061-icon-service-Virtual-Networks",
      name: "main",
      service: "Virtual Network",
      value: "10.0.0.0/16",
    },
    subnet: {
      code: `resource "azurerm_subnet" "web" {
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.0.1.0/24"]
  # …
}`,
      icon: "02742-icon-service-Subnet",
      name: "web",
      service: "Subnet",
      value: "10.0.1.0/24",
    },
    server: {
      code: `resource "azurerm_linux_virtual_machine" "web" {
  size                  = "Standard_B2ats_v2"
  network_interface_ids = [azurerm_network_interface.web.id]
  # …
}`,
      icon: "10021-icon-service-Virtual-Machine",
      name: "web",
      service: "Virtual Machine",
      value: "B2ats_v2",
    },
    linked: {
      to: "server",
      code: `resource "azurerm_monitor_metric_alert" "cpu" {
  scopes = [azurerm_linux_virtual_machine.web.id]
  # …
}`,
      icon: "00001-icon-service-Monitor",
      name: "cpu",
      service: "Azure Monitor",
    },
    alone: {
      code: `resource "azurerm_storage_account" "files" {
  account_tier = "Standard"
  # …
}`,
      icon: "10086-icon-service-Storage-Accounts",
      name: "files",
      service: "Storage Account",
    },
  },
  {
    cloud: "Google Cloud",
    network: {
      code: `resource "google_compute_network" "main" {
  name                    = "main"
  auto_create_subnetworks = false
}`,
      icon: "virtual_private_cloud",
      name: "main",
      service: "VPC Network",
    },
    subnet: {
      code: `resource "google_compute_subnetwork" "web" {
  network       = google_compute_network.main.id
  ip_cidr_range = "10.0.1.0/24"
  # …
}`,
      icon: "cloud_network",
      name: "web",
      service: "Subnet",
      value: "10.0.1.0/24",
    },
    server: {
      code: `resource "google_compute_instance" "web" {
  machine_type = "e2-micro"
  network_interface {
    subnetwork = google_compute_subnetwork.web.id
  }
  # …
}`,
      icon: "ComputeEngine-512-color-rgb",
      name: "web",
      service: "Compute Engine",
      value: "e2-micro",
    },
    linked: {
      to: "network",
      code: `resource "google_compute_firewall" "https" {
  network = google_compute_network.main.id
  # …
}`,
      icon: "cloud_firewall_rules",
      name: "https",
      service: "Firewall Rule",
    },
    alone: {
      code: `resource "google_storage_bucket" "files" {
  location = "US"
  # …
}`,
      icon: "Cloud_Storage-512-color",
      name: "files",
      service: "Cloud Storage",
    },
  },
  {
    cloud: "Oracle Cloud",
    network: {
      code: `resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  cidr_blocks    = ["10.0.0.0/16"]
}`,
      icon: "OCI_VCN",
      name: "main",
      service: "VCN",
      value: "10.0.0.0/16",
    },
    subnet: {
      code: `resource "oci_core_subnet" "web" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  cidr_block     = "10.0.1.0/24"
}`,
      icon: "OCI_Route-Table-and-Security-List",
      name: "web",
      service: "Subnet",
      value: "10.0.1.0/24",
    },
    server: {
      code: `resource "oci_core_instance" "web" {
  shape = "VM.Standard.A1.Flex"
  create_vnic_details {
    subnet_id = oci_core_subnet.web.id
  }
  # …
}`,
      icon: "OCI_Virtual-Machine",
      name: "web",
      service: "OCI Compute",
      value: "A1.Flex",
    },
    linked: {
      to: "network",
      code: `resource "oci_core_internet_gateway" "web" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
}`,
      icon: "OCI_Internet-Gateway",
      name: "web",
      service: "Internet Gateway",
    },
    alone: {
      code: `resource "oci_objectstorage_bucket" "files" {
  name = "files"
  # …
}`,
      icon: "OCI_Buckets",
      name: "files",
      service: "Object Storage",
    },
  },
];

/** Where the curtain stops: as far as the pieces inside can still be read. */
function restOf(stage: HTMLElement) {
  const { left, width } = stage.getBoundingClientRect();
  const server = stage.querySelector(".layer-diagram .block-server")!;
  const room = width < 700 ? 184 : 224;
  const edge = server.getBoundingClientRect().right - left;
  return Math.round(((edge - room) / width) * 100);
}

const fileOf = ({ network, subnet, server, linked, alone }: Project) =>
  [network, subnet, server, linked, alone]
    .map((block) => block.code)
    .join("\n\n")
    .split("\n");

/** The longest file: the space all of them take. */
const LINES = Math.max(...projects.map((project) => fileOf(project).length));

/** The whole project as a file, one block after another. */
function File({ project }: { project: Project }) {
  return (
    <pre className="layer layer-code">
      <code>
        {fileOf(project).map((line, index) => (
          <span className="code-line" key={index}>
            <Hcl code={line} />
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}

const Piece = ({ block: { icon, name, service, value } }: { block: Block }) => (
  <div className="block-piece">
    {/* A new image for each icon: the old one must not wait on screen. */}
    <div className="block-icon">
      <img key={icon} src={iconImages[icon]} alt="" />
    </div>
    <p>
      <strong>{name}</strong>
      <span>{service}</span>
      {value && <small>{value}</small>}
    </p>
  </div>
);

/** The same project as a diagram: what goes inside what, and what it joins. */
function Diagram({ project }: { project: Project }) {
  const { network, subnet, server, linked, alone } = project;
  return (
    <div className="layer layer-diagram">
      <div className="block block-network">
        <Piece block={network} />
        <div className="block block-subnet">
          <Piece block={subnet} />
          <div className="block block-server">
            <Piece block={server} />
          </div>
        </div>
      </div>
      <div className="block block-alone">
        <Piece block={alone} />
      </div>
      <div className={`block block-linked to-${linked.to}`}>
        <Piece block={linked} />
      </div>
    </div>
  );
}

/**
 * A project twice in the same place: its file, and its diagram where the
 * curtain has passed. It opens by itself once, and then it follows
 * the hand or the keyboard.
 */
export function Curtain() {
  const { curtain } = useText();
  const [project, setProject] = useState(projects[0]);
  const [cut, setCut] = useState(100);
  const [dragging, setDragging] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setCut(restOf(stage.current!)), 450);
    return () => clearTimeout(timer);
  }, []);

  return (
    <figure
      className="curtain"
      aria-label={curtain.region}
      data-dragging={dragging || undefined}
      style={{ "--cut": cut } as CSSProperties}
    >
      <div className="curtain-bar">
        <div role="group" aria-label={curtain.clouds}>
          {projects.map((option) => (
            <button
              key={option.cloud}
              type="button"
              aria-pressed={option === project}
              onClick={() => setProject(option)}
            >
              {option.cloud.replace(" Cloud", "")}
              {option.cloud.endsWith(" Cloud") && (
                <span className="cloud-word"> Cloud</span>
              )}
            </button>
          ))}
        </div>
        <div className="curtain-ends">
          <button
            type="button"
            aria-pressed={cut === 100}
            onClick={() => setCut(100)}
          >
            {curtain.code}
          </button>
          <button
            type="button"
            aria-pressed={cut === 0}
            onClick={() => setCut(0)}
          >
            {curtain.diagram}
          </button>
        </div>
      </div>
      <div
        className="curtain-stage"
        ref={stage}
        style={{ "--lines": LINES } as CSSProperties}
      >
        <Diagram project={project} />
        <File project={project} />
        <input
          type="range"
          min={0}
          max={100}
          value={cut}
          aria-label={curtain.handle}
          aria-valuetext={curtain.position(cut)}
          onChange={(event) => setCut(event.target.valueAsNumber)}
          onPointerDown={() => setDragging(true)}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        />
        <div className="curtain-line" aria-hidden="true">
          <MoveHorizontal size={18} />
        </div>
      </div>
    </figure>
  );
}
