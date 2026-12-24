import {
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  CircleX,
  TriangleAlert,
} from "lucide-react";
import type { Diagnostic, Finding, Practice, Resource } from "../../lib/types";
import { groupPractices, practiceTexts } from "./practices";

/** Places listed for one practice before summing up the rest. */
const MAX_TARGETS = 6;

export function AnalysisPanel({
  resources,
  diagnostics,
  findings,
  practices,
  onCode,
  onSelect,
}: {
  resources: Resource[];
  diagnostics: Diagnostic[];
  findings: Finding[];
  practices: Practice[];
  onCode: (file: string, line: number) => void;
  onSelect: (id: string) => void;
}) {
  const { ok, improve, unknown, checked } = groupPractices(practices);
  // A finding that a practice explains is shown once, in the practice.
  const explained = new Set(improve.map((p) => p.id));
  const urgent = new Set(findings.map((f) => f.practice));
  const alone = findings.filter(
    (f) => !f.practice || !explained.has(f.practice),
  );
  const empty = !practices.length && !diagnostics.length && !alone.length;
  const names = new Map(resources.map((r) => [r.id, r.label]));
  const code = (file: string, line: number) => (
    <button className="text-link" onClick={() => onCode(file, line)}>
      {file}:{line}
      <ArrowUpRight size={14} />
    </button>
  );

  const practiceItem = (practice: Practice) => {
    const text = practiceTexts[practice.id];
    const pending = practice.status === "unknown";
    return (
      <details className="practice" key={practice.id}>
        <summary>
          <ChevronRight size={16} aria-hidden="true" />
          <span className="practice-title">
            {pending ? text.done : text.todo}
          </span>
          {urgent.has(practice.id) && (
            <span className="practice-urgent">Empieza por aquí</span>
          )}
          <span className="practice-area">{text.area}</span>
        </summary>
        <div className="practice-body">
          {pending && (
            <p>
              Depende de un valor que no está escrito tal cual en el código, así
              que TerraDock no puede saberlo. Compruébalo tú.
            </p>
          )}
          <p>{text.why}</p>
          <p>{text.how}</p>
          {text.code && <pre tabIndex={0}>{text.code}</pre>}
          {practice.targets.length > 0 && (
            <ul className="practice-targets" aria-label="Dónde">
              {practice.targets.slice(0, MAX_TARGETS).map((t, index) => (
                <li key={`${t.file}:${t.line}:${index}`}>
                  {t.resourceId && names.has(t.resourceId) && (
                    <button
                      className="text-link"
                      title="Ver en el diagrama"
                      onClick={() => onSelect(t.resourceId!)}
                    >
                      {names.get(t.resourceId)}
                    </button>
                  )}
                  {code(t.file, t.line)}
                </li>
              ))}
              {practice.targets.length > MAX_TARGETS && (
                <li>y {practice.targets.length - MAX_TARGETS} más</li>
              )}
            </ul>
          )}
          <a
            className="text-link"
            href={text.source.url}
            target="_blank"
            rel="noreferrer"
          >
            {text.source.label}
            <ArrowUpRight size={14} />
          </a>
        </div>
      </details>
    );
  };

  return (
    <div className="page-content">
      <div className="page-inner">
        <header className="page-header">
          <h2>Análisis</h2>
          <p>
            Compara tu código con buenas prácticas de AWS y Terraform. Mira solo
            lo que está escrito: no revisa lo desplegado ni reemplaza una
            auditoría de seguridad.
          </p>
        </header>

        {diagnostics.map((d, i) => (
          <article
            className={`finding ${d.severity}`}
            key={`${d.file}:${d.line}:${i}`}
          >
            {d.severity === "error" ? (
              <CircleX size={20} />
            ) : (
              <TriangleAlert size={20} />
            )}
            <div>
              <span className="finding-kind">
                {d.severity === "error"
                  ? "ERROR DE HCL"
                  : "ALCANCE DEL ANÁLISIS"}
              </span>
              <h3>{d.message}</h3>
              {code(d.file, d.line)}
            </div>
          </article>
        ))}
        {alone.map((f) => (
          <article className="finding warning" key={f.id}>
            <TriangleAlert size={20} />
            <div>
              <span className="finding-kind">
                {f.severity === "warning"
                  ? "REVISAR CONFIGURACIÓN"
                  : "INFORMACIÓN"}
              </span>
              <h3>{f.title}</h3>
              <p>{f.detail}</p>
              <div className="finding-links">
                {code(f.file, f.line)}
                {names.has(f.resourceId) && (
                  <button
                    className="text-link"
                    onClick={() => onSelect(f.resourceId)}
                  >
                    Ver en el diagrama
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}

        {checked > 0 && (
          <section className="practice-score" aria-label="Resultado">
            <p>
              Cumples <strong>{ok.length}</strong> de {checked}{" "}
              {checked === 1 ? "buena práctica" : "buenas prácticas"}
            </p>
            <div className="practice-bar" aria-hidden="true">
              {[...ok, ...improve].map((p) => (
                <span key={p.id} className={p.status} />
              ))}
            </div>
            {improve.length > 0 && (
              <p className="practice-note">
                Algunas cuestan dinero o no hacen falta mientras practicas.
              </p>
            )}
          </section>
        )}
        {improve.length > 0 && (
          <section className="practice-group">
            <h3>Para mejorar</h3>
            {improve.map(practiceItem)}
          </section>
        )}
        {unknown.length > 0 && (
          <section className="practice-group">
            <h3>
              <CircleHelp size={16} aria-hidden="true" /> No se pudo comprobar
            </h3>
            {unknown.map(practiceItem)}
          </section>
        )}
        {ok.length > 0 && (
          <section className="practice-group">
            <h3>Ya lo cumples</h3>
            <ul className="practice-done">
              {ok.map((p) => (
                <li key={p.id}>
                  <Check size={16} aria-hidden="true" />
                  {practiceTexts[p.id].done}
                </li>
              ))}
            </ul>
          </section>
        )}
        {empty && (
          <div className="empty-state">
            <Check size={28} />
            <h2>Nada que revisar todavía</h2>
            <p>
              Cuando añadas servidores, bases de datos, buckets o redes, aquí
              verás qué puedes mejorar.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
