import { useId, useState, type ReactNode } from "react";
import { ChevronDown, CircleCheck, TriangleAlert } from "lucide-react";
import { iconImages } from "../lib/iconImages";
import { Hcl } from "./Hcl";
import { useText } from "./text";

/** From the documentation of AWS, as the editor suggests them. */
const sizes = [
  ["t3.nano", "2 vCPU · 0.5 GiB"],
  ["t3.micro", "2 vCPU · 1 GiB"],
  ["t3.small", "2 vCPU · 2 GiB"],
  ["t3.medium", "2 vCPU · 4 GiB"],
  ["t3.large", "2 vCPU · 8 GiB"],
];

/** Some of the types that «Crear recurso» offers, a cloud in each row. */
const palette = [
  ["Arch_Amazon-Virtual-Private-Cloud_64", "VPC"],
  ["Arch_Amazon-EC2_64", "EC2"],
  ["Arch_Amazon-Simple-Storage-Service_64", "S3"],
  ["Arch_AWS-Lambda_64", "Lambda"],
  ["10061-icon-service-Virtual-Networks", "Virtual Network"],
  ["10021-icon-service-Virtual-Machine", "Virtual Machine"],
  ["10086-icon-service-Storage-Accounts", "Storage Account"],
  ["10245-icon-service-Key-Vaults", "Key Vault"],
  ["virtual_private_cloud", "VPC Network"],
  ["ComputeEngine-512-color-rgb", "Compute Engine"],
  ["Cloud_Storage-512-color", "Cloud Storage"],
  ["CloudRun-512-color-rgb", "Cloud Run"],
  ["OCI_VCN", "VCN"],
  ["OCI_Virtual-Machine", "Compute"],
  ["OCI_Buckets", "Object Storage"],
  ["OCI_Flexible-Load-Balancer", "Load Balancer"],
];

function Card({
  name,
  title,
  text,
  sample,
  works,
  children,
}: {
  name: string;
  title: string;
  text: ReactNode;
  /** What the picture shows, for who cannot see it. */
  sample?: string;
  /** The piece can be used, and not only looked at. */
  works?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={`feature feature-${name}`}>
      <div className="feature-copy">
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      <div
        className="feature-picture"
        {...(sample
          ? { role: works ? "group" : "img", "aria-label": sample }
          : { "aria-hidden": true })}
      >
        {children}
      </div>
    </li>
  );
}

/** What the code of the sample said before the change. */
const BEFORE = "t3.micro";

function Edit() {
  const id = useId();
  const [size, setSize] = useState("t3.small");
  const line = (value: string) => `instance_type = "${value}"`;
  return (
    <>
      <div className="mini mini-properties">
        <p className="mini-heading">
          <img src={iconImages["Arch_Amazon-EC2_64"]} alt="" /> api
        </p>
        <div className="mini-select">
          <label className="mini-label" htmlFor={id}>
            instance_type
          </label>
          <select
            id={id}
            className="mini-field"
            value={size}
            onChange={(event) => setSize(event.target.value)}
          >
            {sizes.map(([name]) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
        <p className="mini-label">subnet_id</p>
        <p className="mini-field mini-field-fixed">aws_subnet.app.id</p>
      </div>
      <div className="mini mini-diff" aria-live="polite">
        <p>
          <Hcl code={'  resource "aws_instance" "api" {'} />
        </p>
        {size === BEFORE ? (
          <p>{`    ${line(size)}`}</p>
        ) : (
          <>
            <p className="diff-out">{`-   ${line(BEFORE)}`}</p>
            <p className="diff-in">{`+   ${line(size)}`}</p>
          </>
        )}
        <p>{"    subnet_id     = aws_subnet.app.id"}</p>
        <p>{"  }"}</p>
      </div>
    </>
  );
}

function Suggest() {
  const [size, setSize] = useState<string>();
  return (
    <div className="mini mini-suggest">
      <p>
        <Hcl code={`instance_type = "${size ? `${size}"` : "t3."}`} />
        <span className="caret" />
      </p>
      <ul>
        {sizes.map(([name, detail]) => (
          <li key={name}>
            <button
              type="button"
              aria-pressed={name === size}
              onClick={() => setSize(name)}
            >
              <span>{name}</span>
              <small>{detail}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Practices() {
  const { practices } = useText().features;
  return (
    <div className="mini mini-practices">
      <p>{practices.todo}</p>
      <ul>
        {practices.todos.map(({ text, area }) => (
          <li key={text}>
            <TriangleAlert className="practice-todo" size={17} /> {text}
            <small>{area}</small>
          </li>
        ))}
      </ul>
      <p>{practices.done}</p>
      <ul>
        {practices.dones.map((text) => (
          <li key={text}>
            <CircleCheck className="practice-done" size={17} /> {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Features() {
  const { sections, features } = useText();
  const { edit, suggest, explain, emulator, practices, create } = features;
  return (
    <section
      className="page-section page-width"
      id={sections.features}
      aria-labelledby="features-title"
      tabIndex={-1}
    >
      <h2 id="features-title">{features.title}</h2>
      <ul className="features">
        <Card name="edit" {...edit} works>
          <Edit />
        </Card>
        <Card name="suggest" {...suggest} works>
          <Suggest />
        </Card>
        <Card name="explain" title={explain.title} text={explain.text}>
          <div className="mini mini-explain">
            <p className="mini-heading">
              <img src={iconImages["Private-subnet_32"]} alt="" /> aws_subnet
            </p>
            <p>{explain.sample}</p>
          </div>
        </Card>
        <Card
          name="emulator"
          title={emulator.title}
          text={emulator.text({
            floci: <a href="https://floci.io">Floci</a>,
            emulator: (
              <a href="https://github.com/aws/aws-emulator">AWS Emulator</a>
            ),
          })}
          sample={emulator.sample}
        >
          <div className="mini terminal">
            <p className="terminal-command">terraform plan</p>
            <p>Plan: 15 to add, 0 to change, 0 to destroy.</p>
            <p className="terminal-command">terraform apply terradock.tfplan</p>
            <p>aws_vpc.main: Creation complete</p>
            <p>aws_lb.web: Creation complete</p>
            <p className="terminal-ok">Apply complete! Resources: 15 added.</p>
          </div>
        </Card>
        <Card name="practices" title={practices.title} text={practices.text}>
          <Practices />
        </Card>
        <Card name="create" {...create}>
          <div className="palette">
            {palette.map(([icon, name]) => (
              <span className="icon-tile" key={icon}>
                <img src={iconImages[icon]} alt="" />
                {name}
              </span>
            ))}
          </div>
        </Card>
      </ul>
    </section>
  );
}
