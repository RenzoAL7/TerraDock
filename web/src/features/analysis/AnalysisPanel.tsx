import { ArrowUpRight, Check, CircleX, TriangleAlert } from "lucide-react";
import type {
  Diagnostic,
  Finding,
  Resource,
  ResourceEdge,
} from "../../lib/types";

export function AnalysisPanel({
  resources,
  edges,
  diagnostics,
  findings,
  onCode,
  onSelect,
}: {
  resources: Resource[];
  edges: ResourceEdge[];
  diagnostics: Diagnostic[];
  findings: Finding[];
  onCode: (file: string, line: number) => void;
  onSelect: (id: string) => void;
}) {
  const errors = diagnostics.filter((d) => d.severity === "error").length;
  const issues = diagnostics.length + findings.length;
  return (
    <div className="page-content">
      <div className="page-inner">
        <header className="page-header">
          <h2>Análisis</h2>
          <p>
            Revisa sintaxis, referencias directas, CIDR de subredes y reglas SSH
            literales. No verifica lo desplegado ni reemplaza una auditoría de
            seguridad.
          </p>
        </header>
        <dl className="analysis-summary">
          <div>
            <dt>Recursos</dt>
            <dd>{resources.length}</dd>
          </div>
          <div>
            <dt>Referencias</dt>
            <dd>{edges.length}</dd>
          </div>
          <div className={errors ? "is-error" : ""}>
            <dt>Errores de sintaxis</dt>
            <dd>{errors}</dd>
          </div>
          <div className={findings.length ? "is-warning" : ""}>
            <dt>Hallazgos</dt>
            <dd>{findings.length}</dd>
          </div>
        </dl>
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
              <button
                className="text-link"
                onClick={() => onCode(d.file, d.line)}
              >
                {d.file}:{d.line}
                <ArrowUpRight size={14} />
              </button>
            </div>
          </article>
        ))}
        {findings.map((f) => (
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
                <button
                  className="text-link"
                  onClick={() => onCode(f.file, f.line)}
                >
                  {f.file}:{f.line}
                  <ArrowUpRight size={14} />
                </button>
                {resources.some((r) => r.id === f.resourceId) && (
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
        {!issues && (
          <div className="empty-state">
            <Check size={28} />
            <h2>Sin hallazgos</h2>
            <p>La configuración pasó todas las comprobaciones disponibles.</p>
          </div>
        )}
      </div>
    </div>
  );
}
