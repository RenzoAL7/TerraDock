import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { LESSON } from "../demo/lesson/firstNetwork";
import { ArchitectureDiagram } from "./ArchitectureDiagram";
import {
  diagrams,
  multicloud,
  singleCloud,
  type ArchitectureId,
} from "./diagrams";
import { useText } from "./text";

const PANEL = "architecture-panel";
const cloudsOf = (id: ArchitectureId) =>
  diagrams[id].groups
    .flatMap((group) => (group.kind === "cloud" ? [group.name] : []))
    .join(" + ");

/** Some usual architectures, drawn. Each one opens in the demo with its code. */
export function Architectures() {
  const { sections, paths, architectures: text } = useText();
  const [current, setCurrent] = useState<ArchitectureId>(singleCloud[0]);
  const { name, summary, use, mind } = text.items[current];
  const choices = (ids: readonly ArchitectureId[], label: string) => (
    <ul aria-labelledby={label}>
      {ids.map((id) => (
        <li key={id}>
          <button
            type="button"
            aria-pressed={id === current}
            aria-controls={PANEL}
            onClick={() => setCurrent(id)}
          >
            {text.items[id].name}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <section
      className="page-section page-width"
      id={sections.architectures}
      aria-labelledby="architectures-title"
      tabIndex={-1}
    >
      <div className="section-heading">
        <h2 id="architectures-title">{text.title}</h2>
        <p>{text.intro}</p>
        <p className="lesson-link">
          {text.lesson.question}{" "}
          <a href={`${paths.demo}#${LESSON.id}`}>{text.lesson.link}</a>
        </p>
      </div>
      <div className="architectures">
        <div className="architecture-choices">
          <div>
            <h3 id="single-cloud">{text.single}</h3>
            {choices(singleCloud, "single-cloud")}
          </div>
          <div>
            <h3 id="multicloud">{text.multi}</h3>
            {choices(multicloud, "multicloud")}
          </div>
        </div>
        <article
          className="architecture-panel"
          id={PANEL}
          aria-labelledby="architecture-name"
        >
          <div className="architecture-heading">
            <h3 id="architecture-name">{name}</h3>
            <span>{cloudsOf(current)}</span>
          </div>
          <div
            className="diagram-scroll canvas"
            role="region"
            aria-label={text.region}
            tabIndex={0}
          >
            <ArchitectureDiagram id={current} />
          </div>
          <p className="mobile-scroll-hint">
            {text.scrollHint} <ArrowRight size={14} aria-hidden="true" />
          </p>
          <div className="architecture-text">
            <p>{summary}</p>
            <dl>
              <div>
                <dt>{text.use}</dt>
                <dd>{use}</dd>
              </div>
              <div>
                <dt>{text.mind}</dt>
                <dd>{mind}</dd>
              </div>
            </dl>
            <a
              className="button button-secondary"
              href={`${paths.demo}#${current}`}
            >
              {text.open} <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>
      <p className="architectures-note">{text.note}</p>
    </section>
  );
}
