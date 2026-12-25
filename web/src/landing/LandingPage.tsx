import { ArrowUpRight, GitBranch, Languages } from "lucide-react";
import awsIconsLicenseUrl from "../assets/aws/aws-icons-license.txt?url";
import azureIconsLicenseUrl from "../assets/azure/azure-icons-license.txt?url";
import googleIconsLicenseUrl from "../assets/google/google-cloud-icons-license.txt?url";
import ociIconsLicenseUrl from "../assets/oci/oci-icons-license.txt?url";
import osLogosLicenseUrl from "../assets/os/os-logos-license.txt?url";
import { Architectures } from "./Architectures";
import { Download, repository } from "./Download";
import { Features } from "./Features";
import fontLicensesUrl from "./font-licenses.txt?url";
import { Hero } from "./Hero";
import { LogoMark } from "./LogoMark";
import { TextContext, texts, useText, type Language } from "./text";
import { ThemeToggle } from "./ThemeToggle";

const documentation = `${repository}#readme`;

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
          <a href={`#${sections.features}`}>{header.features}</a>
          <a href={`#${sections.architectures}`}>{header.architectures}</a>
          <a href={`#${sections.download}`}>{header.download}</a>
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
            <GitBranch size={16} aria-hidden="true" /> GitHub
          </a>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  const { header, footer } = useText();
  return (
    <footer className="site-footer">
      <div className="page-width footer-inner">
        <div>
          <Brand />
          <p>{footer.visits}</p>
        </div>
        <nav aria-label={footer.project}>
          <p>{footer.project}</p>
          <a href={repository}>GitHub</a>
          <a href={documentation}>{header.documentation}</a>
          <a href={`${repository}/blob/main/docs/limitations.md`}>
            {footer.limits}
          </a>
          <a href={`${repository}/blob/main/docs/roadmap.md`}>
            {footer.roadmap}
          </a>
        </nav>
        <nav aria-label={footer.licenses}>
          <p>{footer.licenses}</p>
          <a href={awsIconsLicenseUrl}>{footer.awsIcons}</a>
          <a href={azureIconsLicenseUrl}>{footer.azureIcons}</a>
          <a href={googleIconsLicenseUrl}>{footer.googleIcons}</a>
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
          <Features />
          <Architectures />
          <Download />
        </main>
        <Footer />
      </div>
    </TextContext>
  );
}
