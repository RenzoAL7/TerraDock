import { ArrowRight, Download as DownloadIcon } from "lucide-react";
import { Curtain } from "./Curtain";
import { useText } from "./text";

export function Hero() {
  const { hero, paths, sections } = useText();
  return (
    <section className="hero page-width" aria-labelledby="hero-title">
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
      <Curtain />
    </section>
  );
}
