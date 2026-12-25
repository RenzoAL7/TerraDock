import { useEffect, useRef, useState } from "react";
import {
  CircleStop,
  ClipboardList,
  Play,
  Power,
  RefreshCw,
  Rocket,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Dialog } from "../../components/Dialog";
import type {
  DeployAction,
  EmulatorId,
  FlociJob,
  FlociStatus,
  FlociVariable,
  Resource,
} from "../../lib/types";
import { markStyle } from "../architecture/diagramIcons";

const actionLabel: Record<FlociJob["action"], string> = {
  start: "Iniciar emulador",
  plan: "Plan",
  apply: "Aplicar",
  destroy: "Destruir",
  refresh: "Leer estado",
};
const stateLabel: Record<FlociJob["state"], string> = {
  running: "En curso",
  succeeded: "Completado",
  failed: "Con errores",
  canceled: "Cancelado",
};

/** Most disruptive first: what deserves a look before applying. */
const planOrder: DeployAction[] = ["delete", "replace", "update", "create"];

/** What is left to do, or what to do next. */
function nextStep(
  name: string,
  status: FlociStatus | null,
  running: boolean,
  missing: string[],
): string {
  if (!status) return "Comprobando el emulador y Terraform…";
  if (running) return "Hay una operación en curso.";
  if (status.blocked) return "Este proyecto no se puede desplegar en local.";
  if (!status.terraform)
    return status.isolated
      ? "Instala Docker y vuelve a esta pestaña."
      : "Instala Terraform u OpenTofu y vuelve a esta pestaña.";
  if (!status.reachable)
    return status.canStart
      ? `Inicia ${name} para poder generar un plan.`
      : `${name} no responde. Ponlo en marcha para poder generar un plan.`;
  if (missing.length)
    return `Falta un valor para ${missing.join(", ")}. Escríbelo arriba.`;
  if (!status.plan) return "Genera un plan para ver qué cambiaría.";
  if (status.plan.stale)
    return "Los archivos cambiaron desde el último plan: genera otro.";
  return Object.values(status.plan.counts).some(Boolean)
    ? "Revisa los cambios. Aplicar ejecuta exactamente este plan."
    : "El emulador ya coincide con tus archivos.";
}

interface Props {
  status: FlociStatus | null;
  available: boolean;
  error: string;
  running: boolean;
  hasUnsaved: boolean;
  /** .tf.json files of the project: the local copy leaves them out. */
  jsonFiles: string[];
  resourceCount: number;
  resources: Resource[];
  /** Shows a resource of the plan on the diagram. */
  onSelect: (id: string) => void;
  onRun: (
    action: FlociJob["action"],
    variables?: Record<string, string>,
  ) => void;
  onCancel: () => void;
  onSelectEmulator: (emulator: EmulatorId) => void;
}

export function DeployPanel({
  status,
  available,
  error,
  running,
  hasUnsaved,
  jsonFiles,
  resourceCount,
  resources,
  onSelect,
  onRun,
  onCancel,
  onSelectEmulator,
}: Props) {
  const [confirmDestroy, setConfirmDestroy] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const logRef = useRef<HTMLPreElement>(null);
  const job = status?.job;
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [job?.log.length]);

  if (!available)
    return (
      <div className="page-content">
        <div className="empty-state">
          <Rocket size={35} />
          <h2>Despliegue local no disponible</h2>
          <p>Este servidor se inició sin el ejecutor de despliegue local.</p>
        </div>
      </div>
    );

  const emulators = status?.emulators ?? [];
  const current = emulators.find((e) => e.id === status?.emulator);
  const name = current?.name ?? "Emulador";
  const plan = status?.plan;
  const ready = !!status?.reachable && !!status.terraform && !status.blocked;
  const counts = plan?.counts ?? {};
  const freshPlan = !!plan && !plan.stale;
  const changes = Object.entries(plan?.changes ?? {}).sort(
    ([a, x], [b, y]) =>
      planOrder.indexOf(x) - planOrder.indexOf(y) || a.localeCompare(b),
  );
  const shown = new Set(resources.map((r) => r.id));
  const variables = status?.variables ?? [];
  // What the person writes wins, even when they empty the field.
  const valueOf = (v: FlociVariable) =>
    values[v.name] ?? (v.required && !v.provided ? v.suggestion : "") ?? "";
  const missing = variables.filter(
    (v) => v.required && !v.provided && !valueOf(v).trim(),
  );
  const entered = Object.fromEntries(
    variables.map((v) => [v.name, valueOf(v)]).filter(([, v]) => v.trim()),
  );
  // One row for each cloud of the project; a single one is just the emulator.
  const checks =
    status && status.clouds.length > 0
      ? status.clouds.map((cloud) => ({
          ...cloud,
          name:
            status.clouds.length > 1 || cloud.id !== "aws"
              ? `${name} · ${cloud.name}`
              : name,
        }))
      : [
          {
            id: "emulator",
            name,
            endpoint: status?.endpoint ?? "",
            reachable: !!status?.reachable,
          },
        ];
  const firstDown = checks.find((check) => !check.reachable);
  return (
    <div className="page-content">
      <div className="page-inner">
        <header className="page-header">
          <h2>Despliegue local</h2>
          <p>
            Prueba tu Terraform contra AWS, Azure, Google Cloud y Oracle Cloud
            simulados en tu equipo. Se ejecuta sobre una copia privada de los
            archivos guardados: tu carpeta y tus cuentas reales no se tocan.
          </p>
        </header>
        {emulators.length > 1 && (
          <div
            className="deploy-emulators"
            role="radiogroup"
            aria-label="Emulador local"
          >
            {emulators.map((e) => (
              <button
                key={e.id}
                role="radio"
                aria-checked={e.id === status?.emulator}
                className={e.id === status?.emulator ? "active" : ""}
                disabled={running}
                title={
                  running ? "Espera a que termine la operación" : e.endpoint
                }
                onClick={() =>
                  e.id !== status?.emulator && onSelectEmulator(e.id)
                }
              >
                {e.name}
                {e.experimental && <small>experimental</small>}
              </button>
            ))}
          </div>
        )}
        <section className="deploy-status">
          {checks.map((check) => (
            <div
              key={check.id}
              className={`deploy-check ${check.reachable ? "ok" : ""}`}
            >
              <i />
              <div>
                <strong>{check.name}</strong>
                <span>
                  {status
                    ? check.reachable
                      ? `Conectado · ${check.endpoint}`
                      : `Sin respuesta en ${check.endpoint}`
                    : "Comprobando…"}
                </span>
              </div>
              {status?.canStart && !status.blocked && check === firstDown && (
                <button
                  className="button-primary"
                  disabled={running}
                  onClick={() => onRun("start")}
                >
                  <Power size={14} /> Iniciar {name}
                </button>
              )}
            </div>
          ))}
          <div className={`deploy-check ${status?.terraform ? "ok" : ""}`}>
            <i />
            <div>
              <strong>Terraform</strong>
              <span>
                {status?.isolated
                  ? status.terraform
                    ? `v${status.terraformVersion} · en un contenedor sin internet`
                    : "No se encontró Docker en el PATH"
                  : status?.terraform
                    ? `v${status.terraformVersion || "?"} · ${status.terraform}`
                    : "No se encontró terraform ni tofu en el PATH"}
              </span>
            </div>
          </div>
          <div
            className={`deploy-check ${status?.deployed.length ? "ok" : "idle"}`}
          >
            <i />
            <div>
              <strong>Estado en {name}</strong>
              <span>
                {status?.deployed.length ?? 0} de {resourceCount} recursos
                desplegados
              </span>
            </div>
          </div>
        </section>

        {status?.emulator === "floci" && (
          <p className="field-note" data-testid="emulator-note">
            {status.isolated ? (
              <>
                Azure, Google Cloud y Oracle Cloud se simulan en Docker, sin
                arrancar máquinas ni bases de datos reales. La primera vez
                descarga sus imágenes. Cada recurso de Azure, y cada máquina o
                red de Google Cloud, tarda unos 10 segundos; un Key Vault, 2
                minutos.
              </>
            ) : (
              <>
                Floci no emula todos los servicios ni tipos de AWS (por ejemplo,
                solo algunos tipos de instancia).
              </>
            )}{" "}
            Si un apply falla a mitad, «Destruir» elimina lo que se creó.
          </p>
        )}
        {status?.emulator === "aws" && (
          <p className="field-note deploy-warning" data-testid="emulator-note">
            <TriangleAlert size={13} />
            <span>
              AWS Emulator es el emulador oficial de AWS y está en desarrollo
              activo. Se ejecuta en Docker; la primera vez construye su imagen
              (descarga ~200 MB). Guarda los recursos solo en memoria: al
              reiniciarlo se pierden y TerraDock descarta el estado anterior.
              Por ahora rechaza <code>aws_instance</code> sin{" "}
              <code>availability_zone</code> y <code>aws_db_instance</code> sin{" "}
              <code>engine_version</code>. Si un apply falla a mitad, «Destruir»
              elimina lo que se creó.
            </span>
          </p>
        )}
        {status?.blocked && (
          <p
            className="field-note deploy-warning"
            role="alert"
            data-testid="deploy-blocked"
          >
            <TriangleAlert size={13} /> {status.blocked}.
          </p>
        )}
        {hasUnsaved && (
          <p className="field-note deploy-warning">
            <TriangleAlert size={13} /> Hay borradores sin guardar. El plan usa
            la última versión guardada.
          </p>
        )}
        {jsonFiles.length > 0 && (
          <p className="field-note deploy-warning" data-testid="floci-json">
            <TriangleAlert size={13} /> El despliegue local omite{" "}
            {jsonFiles.length === 1 ? "el archivo" : "los archivos"}{" "}
            {jsonFiles.join(", ")}: el plan solo usa los archivos .tf.
          </p>
        )}
        {error && (
          <p className="field-note deploy-warning" role="alert">
            <TriangleAlert size={13} /> {error}
          </p>
        )}

        {variables.length > 0 && (
          <section className="deploy-variables">
            <h3>Variables</h3>
            <p className="field-note">
              Se leen de <code>terraform.tfvars</code> y{" "}
              <code>*.auto.tfvars</code>. Los valores que escribas aquí solo se
              usan en el emulador y no se guardan en tu carpeta.
            </p>
            {variables.map((v) => (
              <label
                key={v.name}
                className={`deploy-variable ${missing.includes(v) ? "missing" : ""}`}
              >
                <span>
                  <code>{v.name}</code>
                  {v.description && <small>{v.description}</small>}
                  {v.suggestion && valueOf(v) === v.suggestion && (
                    <small>Valor propio del emulador</small>
                  )}
                </span>
                <input
                  aria-label={`Variable ${v.name}`}
                  value={valueOf(v)}
                  placeholder={
                    v.provided
                      ? "Definida"
                      : v.required
                        ? "Obligatoria"
                        : "Usa el valor por defecto"
                  }
                  spellCheck={false}
                  onChange={(e) =>
                    setValues((current) => ({
                      ...current,
                      [v.name]: e.target.value,
                    }))
                  }
                />
              </label>
            ))}
          </section>
        )}

        <section className="deploy-run">
          <p id="deploy-next">
            {nextStep(
              name,
              status,
              running,
              missing.map((v) => v.name),
            )}
          </p>
          <div className="deploy-actions">
            <button
              className={freshPlan ? "button-secondary" : "button-primary"}
              disabled={!ready || running || missing.length > 0}
              aria-describedby="deploy-next"
              onClick={() => onRun("plan", entered)}
            >
              <ClipboardList size={15} /> Generar plan
            </button>
            <button
              className={freshPlan ? "button-primary" : "button-secondary"}
              disabled={!ready || running || !freshPlan}
              aria-describedby="deploy-next"
              onClick={() => onRun("apply")}
            >
              <Play size={15} /> Aplicar plan
            </button>
            <button
              className="button-secondary"
              disabled={!ready || running}
              onClick={() => onRun("refresh")}
            >
              <RefreshCw size={15} /> Leer estado
            </button>
            {running && (
              <button className="button-secondary" onClick={onCancel}>
                <CircleStop size={15} /> Cancelar
              </button>
            )}
            <button
              className="button-secondary danger"
              disabled={!ready || running || !status?.deployed.length}
              title={
                status?.deployed.length ? "" : "No hay recursos desplegados"
              }
              onClick={() => setConfirmDestroy(true)}
            >
              <Trash2 size={15} /> Destruir
            </button>
          </div>
          {plan && (
            <div className={`plan ${plan.stale ? "stale" : ""}`}>
              <div className="plan-summary">
                <span className="mark-create">+{counts.create ?? 0} crear</span>
                <span className="mark-update">
                  ~{counts.update ?? 0} actualizar
                </span>
                <span className="mark-replace">
                  ±{counts.replace ?? 0} reemplazar
                </span>
                <span className="mark-delete">
                  −{counts.delete ?? 0} eliminar
                </span>
                {plan.stale && (
                  <strong>Plan desactualizado: los archivos cambiaron.</strong>
                )}
              </div>
              {changes.length > 0 && (
                <ul className="plan-changes" aria-label="Cambios del plan">
                  {changes.map(([id, action]) => (
                    <li key={id}>
                      <span className={`deploy-mark mark-${action}`}>
                        {markStyle[action].label}
                      </span>
                      {shown.has(id) ? (
                        <button
                          title="Ver en el diagrama"
                          onClick={() => onSelect(id)}
                        >
                          <code>{id}</code>
                        </button>
                      ) : (
                        <code>{id}</code>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {job && (
          <section className={`deploy-job ${job.state}`}>
            <header>
              <strong>{actionLabel[job.action]}</strong>
              <span>{stateLabel[job.state]}</span>
              {job.error && <em>{job.error}</em>}
            </header>
            <pre ref={logRef} data-testid="deploy-log">
              {job.log.join("\n") || "Preparando…"}
            </pre>
          </section>
        )}

        {confirmDestroy && (
          <Dialog
            title={`Destruir recursos en ${name}`}
            onClose={() => setConfirmDestroy(false)}
          >
            <p className="dialog-intro">
              Se eliminarán del emulador los {status?.deployed.length} recursos
              de este proyecto. No afecta a tus archivos ni a tus cuentas
              reales.
            </p>
            <div className="dialog-footer">
              <button
                className="button-secondary"
                onClick={() => setConfirmDestroy(false)}
              >
                Cancelar
              </button>
              <button
                className="button-danger"
                onClick={() => {
                  setConfirmDestroy(false);
                  onRun("destroy");
                }}
              >
                Destruir en {name}
              </button>
            </div>
          </Dialog>
        )}
      </div>
    </div>
  );
}
