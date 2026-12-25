import {
  ArrowRight,
  ArrowUpRight,
  Download as DownloadIcon,
  GitBranch,
  Languages,
} from "lucide-react";
import awsIconsLicenseUrl from "../assets/aws/aws-icons-license.txt?url";
import ociIconsLicenseUrl from "../assets/oci/oci-icons-license.txt?url";
import osLogosLicenseUrl from "../assets/os/os-logos-license.txt?url";
import { Architectures } from "./Architectures";
import { Download, repository } from "./Download";
import { EditorExample } from "./EditorExample";
import fontLicensesUrl from "./font-licenses.txt?url";
import { LogoMark } from "./LogoMark";
import { TextContext, texts, useText, type Language } from "./text";
import { ThemeToggle } from "./ThemeToggle";

const documentation = `${repository}#readme`;
const awsEmulator = "https://github.com/aws/aws-emulator";

function Brand() {
  const { header, sections } = useText();
  return (
    <a className="brand" href={`#${sections.home}`} aria-label={header.brand}>
      <span className="brand-mark">
        <LogoMark />
      </span>
      <span>TerraDock</span>
    </a>
  );
}

function Header() {
  const { header, sections, other } = useText();
  return (
    <header className="site-header">
      <div className="page-width header-inner">
        <Brand />
        <nav aria-label={header.navigation}>
          <a href={`#${sections.download}`}>{header.download}</a>
          <a href={`#${sections.how}`}>{header.how}</a>
          <a href={`#${sections.architectures}`}>{header.architectures}</a>
          <a href={`#${sections.features}`}>{header.features}</a>
          <a href={documentation}>
            {header.documentation} <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </nav>
        <div className="header-actions">
          <a
            className="language-link"
            href={other.href}
            hrefLang={other.language}
            lang={other.language}
          >
            <Languages size={16} aria-hidden="true" />
            {other.label}
          </a>
          <ThemeToggle />
          <a className="source-link" href={repository}>
            <GitBranch size={16} aria-hidden="true" />
            <span>
              {header.source}{" "}
              <span className="source-license">{header.license}</span>
            </span>
          </a>
        </div>
      </div>
    </header>
  );
}

const works = ["Terraform", "OpenTofu", "Floci", "AWS Emulator"];

function HowItWorks() {
  const { sections, how } = useText();
  return (
    <section
      className="how-section page-width"
      id={sections.how}
      aria-labelledby="how-title"
      tabIndex={-1}
    >
      <div className="section-heading">
        <h2 id="how-title">{how.title}</h2>
        <p>{how.intro}</p>
      </div>
      <ol className="steps">
        {how.steps.map(({ title, text }) => (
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
  const { deploy } = useText();
  return (
    <section className="deploy-section" aria-labelledby="deploy-title">
      <div className="page-width deploy-inner">
        <div className="deploy-copy">
          <h2 id="deploy-title">{deploy.title}</h2>
          <p>{deploy.intro}</p>
          <p className="deploy-detail">
            {deploy.detail({
              floci: <a href="https://floci.io">Floci</a>,
              emulator: <a href={awsEmulator}>AWS Emulator</a>,
            })}
          </p>
        </div>
        <figure className="deploy-card">
          <pre tabIndex={0} aria-label={deploy.log}>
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
          <figcaption>{deploy.caption}</figcaption>
        </figure>
      </div>
    </section>
  );
}

function Features() {
  const { sections, features } = useText();
  return (
    <section
      className="features-section"
      id={sections.features}
      aria-labelledby="features-title"
      tabIndex={-1}
    >
      <div className="page-width">
        <div className="section-heading">
          <h2 id="features-title">{features.title}</h2>
        </div>
        <div className="feature-columns">
          <div className="feature-group available-features">
            <p className="feature-group-title">{features.currentTitle}</p>
            <ul>
              {features.current.map(({ title, text }) => (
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
              {features.limits} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <div className="feature-group planned-features">
            <p className="feature-group-title">{features.plannedTitle}</p>
            <ul>
              {features.planned.map(({ title, text }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
            <p className="planned-note">{features.plannedNote}</p>
            <a
              className="text-link"
              href={`${repository}/blob/main/docs/roadmap.md`}
            >
              {features.roadmap} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Hero() {
  const { hero, paths, sections } = useText();
  return (
    <section className="page-width" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">{hero.title}</h1>
        <div>
          <p className="hero-description">{hero.description}</p>
          <div className="hero-actions">
            <a className="button button-primary" href={paths.demo}>
              {hero.demo} <ArrowRight size={18} aria-hidden="true" />
            </a>
            <a
              className="button button-secondary"
              href={`#${sections.download}`}
            >
              <DownloadIcon size={18} aria-hidden="true" /> {hero.download}
            </a>
          </div>
          <p className="hero-note">{hero.note}</p>
        </div>
      </div>
      <EditorExample />
      <p className="mobile-scroll-hint">
        {hero.scrollHint} <ArrowRight size={14} aria-hidden="true" />
      </p>
      <div className="works-with">
        <p id="works-title">{hero.works}</p>
        <ul aria-labelledby="works-title">
          {works.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Closing() {
  const { closing, paths } = useText();
  return (
    <section className="closing page-width" aria-labelledby="closing-title">
      <div>
        <h2 id="closing-title">{closing.title}</h2>
        <p>{closing.text}</p>
      </div>
      <div className="hero-actions">
        <a className="button button-primary" href={paths.demo}>
          {closing.demo} <ArrowRight size={18} aria-hidden="true" />
        </a>
        <a className="button button-secondary" href={repository}>
          {closing.source} <ArrowUpRight size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

function Footer() {
  const { header, footer } = useText();
  return (
    <footer className="site-footer">
      <div className="page-width footer-inner">
        <Brand />
        <p>{footer.visits}</p>
        <nav aria-label={footer.links}>
          <a href={repository}>
            GitHub <ArrowUpRight size={13} aria-hidden="true" />
          </a>
          <a href={documentation}>
            {header.documentation} <ArrowUpRight size={13} aria-hidden="true" />
          </a>
          <a href={awsIconsLicenseUrl}>{footer.awsIcons}</a>
          <a href={ociIconsLicenseUrl}>{footer.ociIcons}</a>
          <a href={osLogosLicenseUrl}>{footer.systemLogos}</a>
          <a href={fontLicensesUrl}>{footer.fonts}</a>
        </nav>
      </div>
    </footer>
  );
}

export function LandingPage({ language }: { language: Language }) {
  const text = texts[language];
  return (
    <TextContext value={text}>
      <div className="landing">
        <a className="skip-link" href={`#${text.sections.content}`}>
          {text.skip}
        </a>
        <div id={text.sections.home}>
          <Header />
        </div>
        <main id={text.sections.content} tabIndex={-1}>
          <Hero />
          <HowItWorks />
          <Architectures />
          <LocalDeploy />
          <Download />
          <Features />
          <Closing />
        </main>
        <Footer />
      </div>
    </TextContext>
  );
}
