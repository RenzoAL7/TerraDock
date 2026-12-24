import {
  ArrowRight,
  ArrowUpRight,
  Download as DownloadIcon,
  GitBranch,
} from "lucide-react";
import awsIconsLicenseUrl from "../assets/aws/aws-icons-license.txt?url";
import { Download, repository } from "./Download";
import { EditorExample } from "./EditorExample";
import fontLicensesUrl from "./font-licenses.txt?url";
import { LogoMark } from "./LogoMark";
import { ThemeToggle } from "./ThemeToggle";

const documentation = `${repository}#readme`;
const awsEmulator = "https://github.com/aws/aws-emulator";

function Brand() {
  return (
    <a className="brand" href="#inicio" aria-label="TerraDock, inicio">
      <span className="brand-mark">
        <LogoMark />
      </span>
      <span>TerraDock</span>
    </a>
  );
}

function Header() {
  return (
    <header className="site-header">
      <div className="page-width header-inner">
        <Brand />
        <nav aria-label="Navegación principal">
          <a href="#descargar">Descargar</a>
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#funciones">Funciones</a>
          <a href={documentation}>
            Documentación <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </nav>
        <div className="header-actions">
          <ThemeToggle />
          <a className="source-link" href={repository}>
            <GitBranch size={16} aria-hidden="true" />
            <span>
              Código abierto{" "}
              <span className="source-license">Licencia MIT</span>
            </span>
          </a>
        </div>
      </div>
    </header>
  );
}

const works = ["Terraform", "OpenTofu", "Floci", "AWS Emulator"];

const steps = [
  {
    title: "Abre un ejemplo o tu carpeta",
    text: "TerraDock trae proyectos de ejemplo para empezar. También abre cualquier carpeta con archivos .tf.",
  },
  {
    title: "Mira qué describe el código",
    text: "Cada recurso aparece en el diagrama, dentro de su red y unido a los que usa. Haz clic en uno y verás su bloque de código.",
  },
  {
    title: "Cámbialo y observa",
    text: "Edita el código o las propiedades. El diagrama se actualiza mientras escribes, en ambos sentidos.",
  },
];

function HowItWorks() {
  return (
    <section
      className="how-section page-width"
      id="como-funciona"
      aria-labelledby="how-title"
      tabIndex={-1}
    >
      <div className="section-heading">
        <h2 id="how-title">Cómo funciona</h2>
        <p>
          Leer Terraform cuesta cuando no ves lo que crea. TerraDock pone el
          código y su arquitectura uno al lado del otro.
        </p>
      </div>
      <ol className="steps">
        {steps.map(({ title, text }) => (
          <li className="step" key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LocalDeploy() {
  return (
    <section className="deploy-section" aria-labelledby="deploy-title">
      <div className="page-width deploy-inner">
        <div className="deploy-copy">
          <h2 id="deploy-title">Practica plan, apply y destroy sin AWS</h2>
          <p>
            Recorre el ciclo completo de Terraform en un AWS simulado en tu
            equipo. Sin cuenta, sin tarjeta y sin factura.
          </p>
          <p className="deploy-detail">
            Elige <a href="https://floci.io">Floci</a>, de código abierto, o{" "}
            <a href={awsEmulator}>AWS Emulator</a>, el oficial de AWS
            (experimental). TerraDock trabaja sobre una copia privada de tus
            archivos y descarta tus credenciales reales. Necesitas Docker.
          </p>
        </div>
        <figure className="deploy-card">
          <pre
            tabIndex={0}
            aria-label="Salida de ejemplo: un plan con 15 recursos para crear y su apply completado"
          >
            <code>
              <span className="log-command">$ terraform plan</span>
              {"\n"}Plan: 15 to add, 0 to change, 0 to destroy.{"\n\n"}
              <span className="log-command">
                $ terraform apply terradock.tfplan
              </span>
              {"\n"}aws_vpc.main: Creation complete
              {"\n"}aws_lb.web: Creation complete{"\n"}
              <span className="log-ok">
                Apply complete! Resources: 15 added.
              </span>
            </code>
          </pre>
          <figcaption>Salida de ejemplo de la pestaña Emulador.</figcaption>
        </figure>
      </div>
    </section>
  );
}

const currentFeatures = [
  {
    title: "Código y diagrama conectados",
    text: "Recursos, variables y outputs de tu proyecto, con las referencias que los unen.",
  },
  {
    title: "Sincronización en tiempo real",
    text: "Lo que escribes en el código, en el inspector o en otro editor llega al diagrama al momento.",
  },
  {
    title: "Crear recursos desde el diagrama",
    text: "Elige un tipo de AWS y TerraDock escribe el bloque con sus atributos obligatorios.",
  },
  {
    title: "Errores y guardado",
    text: "Avisos de sintaxis, guardado automático solo de HCL válido y borradores que se recuperan si cierras la pestaña.",
  },
  {
    title: "Despliegue local con Floci o AWS Emulator",
    text: "Plan, apply y destroy contra un AWS simulado en tu equipo, sin tocar tu cuenta real.",
  },
  {
    title: "Todo en tu equipo",
    text: "Sin cuentas ni servicio alojado. Tus archivos no salen de tu máquina.",
  },
];

const plannedFeatures = [
  {
    title: "Módulos locales",
    text: "Entrar en los módulos de tu proyecto y ver sus recursos.",
  },
  {
    title: "Importar planes",
    text: "Abrir el plan de un proyecto real y revisar sus cambios en el diagrama.",
  },
  {
    title: "Gestión de archivos",
    text: "Crear, renombrar y eliminar archivos .tf desde la interfaz.",
  },
];

function Features() {
  return (
    <section
      className="features-section"
      id="funciones"
      aria-labelledby="features-title"
      tabIndex={-1}
    >
      <div className="page-width">
        <div className="section-heading">
          <h2 id="features-title">Qué hace hoy y qué falta</h2>
        </div>
        <div className="feature-columns">
          <div className="feature-group available-features">
            <p className="feature-group-title">Disponible en la app local</p>
            <ul>
              {currentFeatures.map(({ title, text }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
            <a
              className="text-link"
              href={`${repository}/blob/main/docs/limitations.md`}
            >
              Consultar alcance y límites{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <div className="feature-group planned-features">
            <p className="feature-group-title">En el roadmap</p>
            <ul>
              {plannedFeatures.map(({ title, text }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
            <p className="planned-note">
              Funciones previstas para la app local; todavía no están
              disponibles.
            </p>
            <a
              className="text-link"
              href={`${repository}/blob/main/docs/roadmap.md`}
            >
              Ver roadmap <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <div className="landing">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <div id="inicio">
        <Header />
      </div>
      <main id="contenido" tabIndex={-1}>
        <section className="page-width" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">Entiende tu código Terraform</h1>
            <div>
              <p className="hero-description">
                Escribe el código y mira al momento la arquitectura que
                describe. Para quien empieza con Terraform y la nube.
              </p>
              <div className="hero-actions">
                <a className="button button-primary" href="./demo/">
                  Probar demo <ArrowRight size={18} aria-hidden="true" />
                </a>
                <a className="button button-secondary" href="#descargar">
                  <DownloadIcon size={18} aria-hidden="true" /> Descargar
                </a>
              </div>
              <p className="hero-note">
                La demo funciona en tu navegador, sin cuenta ni credenciales.
              </p>
            </div>
          </div>
          <EditorExample />
          <p className="mobile-scroll-hint">
            Desliza la muestra para ver el diagrama{" "}
            <ArrowRight size={14} aria-hidden="true" />
          </p>
          <div className="works-with">
            <p id="works-title">Funciona con</p>
            <ul aria-labelledby="works-title">
              {works.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        </section>

        <HowItWorks />
        <LocalDeploy />
        <Download />
        <Features />

        <section className="closing page-width" aria-labelledby="closing-title">
          <div>
            <h2 id="closing-title">Empieza con un ejemplo</h2>
            <p>Gratis y de código abierto, con licencia MIT.</p>
          </div>
          <div className="hero-actions">
            <a className="button button-primary" href="./demo/">
              Abrir la demo <ArrowRight size={18} aria-hidden="true" />
            </a>
            <a className="button button-secondary" href={repository}>
              Ver en GitHub <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="page-width footer-inner">
          <Brand />
          <p>Contamos las visitas con Cloudflare, sin cookies.</p>
          <nav aria-label="Enlaces del proyecto">
            <a href={repository}>
              GitHub <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href={documentation}>
              Documentación <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href={awsIconsLicenseUrl}>Iconos de AWS</a>
            <a href={fontLicensesUrl}>Licencias de fuentes</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
