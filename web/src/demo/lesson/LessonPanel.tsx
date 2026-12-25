import { Fragment, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  CircleCheck,
  Download,
  PenLine,
  TriangleAlert,
} from "lucide-react";
import { LESSON, type StepState } from "./firstNetwork";

/** Text with its code between backticks. */
const Rich = ({ children }: { children: string }) =>
  children
    .split("`")
    .map((part, i) =>
      i % 2 ? <code key={i}>{part}</code> : <Fragment key={i}>{part}</Fragment>,
    );

/**
 * The lesson next to the code: what to write in this step and, while it is
 * written, what is already right.
 */
export function LessonPanel({
  steps,
  step,
  onStep,
  errorLine,
  onWrite,
  onDownload,
  onExamples,
}: {
  steps: StepState[];
  /** The one on screen; the end, after the last. */
  step: number;
  onStep: (step: number) => void;
  /** Where the code cannot be read, if it cannot. */
  errorLine?: number;
  onWrite: (code: string) => void;
  onDownload: () => void;
  onExamples: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    title.current?.focus();
  }, [step]);
  // The first one that is not right yet: until there, any can be opened.
  const pending = steps.findIndex((s) => !s.ok);
  const reached = pending < 0 ? steps.length : pending;

  return (
    <aside className="lesson" aria-label={`Lección: ${LESSON.name}`}>
      <header>
        <strong>{LESSON.name}</strong>
        <ol aria-label="Pasos">
          {steps.map(({ title, ok }, i) => (
            <li key={title}>
              <button
                className={ok ? "is-done" : ""}
                aria-label={`Paso ${i + 1}: ${title}${ok ? " (hecho)" : ""}`}
                aria-current={i === step ? "step" : undefined}
                title={title}
                disabled={i > reached}
                onClick={() => onStep(i)}
              >
                {ok ? <Check size={14} /> : i + 1}
              </button>
            </li>
          ))}
        </ol>
      </header>
      {step < steps.length ? (
        <StepView
          key={step}
          heading={title}
          number={step + 1}
          total={steps.length}
          state={steps[step]}
          errorLine={errorLine}
          onWrite={onWrite}
          onBack={step ? () => onStep(step - 1) : undefined}
          onNext={() => onStep(step + 1)}
        />
      ) : (
        <div className="lesson-step">
          <h2 ref={title} tabIndex={-1}>
            Tu red está completa
          </h2>
          <p>
            Has escrito una red con una subred pública y un servidor que sale a
            internet.
          </p>
          <p>
            Para que el servidor reciba visitas le falta un grupo de seguridad:
            mientras no tenga uno propio, AWS bloquea lo que llega de fuera.
          </p>
          <p>
            La demo no ejecuta Terraform. Con la app puedes crear esta misma red
            en una nube simulada en tu equipo, sin cuenta ni facturas.
          </p>
          <div className="lesson-end">
            <a className="button-primary" href="../#descargar">
              <Download size={15} /> Descargar la app
            </a>
            <button className="button-secondary" onClick={onDownload}>
              Guardar mi red (.tf)
            </button>
            <button className="button-secondary" onClick={onExamples}>
              Ver otros ejemplos
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

function StepView({
  heading,
  number,
  total,
  state,
  errorLine,
  onWrite,
  onBack,
  onNext,
}: {
  heading: React.RefObject<HTMLHeadingElement | null>;
  number: number;
  total: number;
  state: StepState;
  errorLine?: number;
  onWrite: (code: string) => void;
  onBack?: () => void;
  onNext: () => void;
}) {
  const { checks, ok, solution, missing } = state;
  // The first block is shown: there is nothing yet to learn its shape from.
  const [open, setOpen] = useState(number === 1);
  const hint = checks.find((check) => !check.ok)?.hint;
  return (
    <>
      <div className="lesson-step">
        <small>
          Paso {number} de {total}
        </small>
        <h2 ref={heading} tabIndex={-1}>
          {state.title}
        </h2>
        <p>
          <Rich>{state.intro}</Rich>
        </p>
        <p className="lesson-task">
          <Rich>{state.task}</Rich>
        </p>
        <ul className="lesson-checks" aria-label="Comprobaciones">
          {checks.map((check) => (
            <li key={check.label} className={check.ok ? "is-ok" : ""}>
              {check.ok ? (
                <CircleCheck size={16} aria-label="Bien:" />
              ) : (
                <Circle size={16} aria-label="Falta:" />
              )}
              <span>
                <Rich>{check.label}</Rich>
              </span>
            </li>
          ))}
        </ul>
        <div role="status">
          {errorLine !== undefined ? (
            <p className="lesson-hint">
              <TriangleAlert size={15} />
              <span>
                Hay algo sin terminar cerca de la línea {errorLine}. Si ya
                acabaste de escribir, revisa las llaves y las comillas.
              </span>
            </p>
          ) : ok ? (
            <p className="lesson-done">
              <Rich>{state.done}</Rich>
            </p>
          ) : (
            hint && (
              <p className="lesson-hint">
                <span>
                  <Rich>{hint}</Rich>
                </span>
              </p>
            )
          )}
        </div>
        <details
          open={open}
          onToggle={(event) => setOpen(event.currentTarget.open)}
        >
          <summary>{number === 1 ? "El bloque" : "Ver la solución"}</summary>
          <pre>
            <code>{solution}</code>
          </pre>
          {missing && (
            <button
              className="button-secondary"
              disabled={errorLine !== undefined}
              onClick={() => onWrite(missing)}
            >
              <PenLine size={14} /> Escribirlo por mí
            </button>
          )}
        </details>
        {state.note && (
          <p className="lesson-note">
            <Rich>{state.note}</Rich>
          </p>
        )}
      </div>
      <footer>
        {onBack && (
          <button className="button-secondary" onClick={onBack}>
            <ArrowLeft size={15} /> Anterior
          </button>
        )}
        <button className="button-primary" disabled={!ok} onClick={onNext}>
          {number === total ? "Terminar" : "Siguiente"} <ArrowRight size={15} />
        </button>
      </footer>
    </>
  );
}
