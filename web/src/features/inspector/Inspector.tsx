import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, FileCode2, X } from "lucide-react";
import type { Project, Property, Resource } from "../../lib/types";
import { ResourceIcon } from "../architecture/ArchitectureCanvas";
import { hidesValue, SENSITIVE_TEXT } from "../../lib/sensitive";
import { shortType } from "../architecture/graph";
import { BlockExplanation } from "./BlockExplanation";

/** Text typed in a field; it is applied to the code draft as you type. */
export interface PropertyDraft {
  projectId: string;
  text: string;
}
export function propertyKey(resource: Resource, property: Property) {
  return `${resource.id}:${property.name}`;
}
export function propertyInputValue(property: Property): string {
  return property.value === undefined
    ? property.expression
    : String(property.value);
}
export function parsePropertyInput(
  property: Property,
  text: string,
): string | number | boolean {
  if (typeof property.value === "boolean") return text === "true";
  if (typeof property.value === "number") {
    const n = Number(text);
    if (!text.trim() || !Number.isFinite(n))
      throw new Error("Introduce un número válido.");
    return n;
  }
  return text;
}

interface Props {
  resource: Resource;
  project: Pick<Project, "id">;
  /** Resources as currently shown (saved files + drafts). */
  resources: Resource[];
  valid: boolean;
  drafts: Record<string, PropertyDraft>;
  onDraft: (key: string, draft: PropertyDraft | null) => void;
  /** Apply a value to the code draft; resolves to an error message or "". */
  onApply: (
    resource: Resource,
    property: Property,
    text: string,
  ) => Promise<string>;
  onCode: (file: string, line: number) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}

// Short pause so fast typing in a field does not send one edit per key.
const APPLY_DELAY = 90;

export function Inspector({
  resource,
  project,
  resources,
  valid,
  drafts,
  onDraft,
  onApply,
  onCode,
  onSelect,
  onClose,
}: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, number>>({});
  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach((t) => clearTimeout(t));
  }, []);
  const schedule = (property: Property, key: string, text: string) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = window.setTimeout(() => {
      void onApply(resource, property, text).then((message) =>
        setErrors((current) => {
          const next = { ...current };
          if (message) next[key] = message;
          else delete next[key];
          return next;
        }),
      );
    }, APPLY_DELAY);
  };
  const editable = resource.properties.filter((p) => p.editable);
  const readOnly = resource.properties.filter((p) => !p.editable);
  const [copied, setCopied] = useState("");
  const copyAddress = () =>
    void navigator.clipboard.writeText(resource.id).then(
      () => {
        setCopied(resource.id);
        window.setTimeout(() => setCopied(""), 1_500);
      },
      () => setCopied(""),
    );
  return (
    <aside className="inspector" aria-label="Inspector de propiedades">
      <div className="inspector-identity">
        <span className={`large-resource-icon cat-${resource.category}`}>
          <ResourceIcon resource={resource} size={22} />
        </span>
        <div>
          <h2>{resource.label || resource.name}</h2>
          <span>{shortType(resource.type)}</span>
        </div>
        <button
          className="icon-button"
          aria-label="Cerrar inspector"
          title="Cerrar inspector"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div className="resource-address">
        <button
          title="Copiar la dirección de Terraform"
          aria-label={`Copiar dirección ${resource.id}`}
          onClick={copyAddress}
        >
          <code>{resource.id}</code>
          {copied === resource.id ? <Check size={14} /> : <Copy size={14} />}
        </button>
        <button
          title="Abrir en el código"
          onClick={() => onCode(resource.file, resource.line)}
        >
          <FileCode2 size={14} />
          <code>
            {resource.file}:{resource.line}
          </code>
          <ArrowUpRight size={14} />
        </button>
        <span role="status" className="visually-hidden">
          {copied ? "Dirección copiada" : ""}
        </span>
      </div>
      <div className="inspector-scroll">
        {/* Keyed, so the detail starts closed for each block. */}
        <BlockExplanation key={resource.id} resource={resource} />
        <section className="property-section">
          {!valid && (
            <p className="field-note">
              Corrige los errores de sintaxis para editar propiedades. El
              diagrama muestra la última versión válida.
            </p>
          )}
          {editable.map((property) => {
            const key = propertyKey(resource, property),
              draft = drafts[key];
            const value = draft?.text ?? propertyInputValue(property);
            const error = errors[key];
            const update = (text: string) => {
              onDraft(key, { text, projectId: project.id });
              schedule(property, key, text);
            };
            return (
              <div
                className={`property-field ${draft ? "field-dirty" : ""} ${error ? "field-error" : ""}`}
                key={key}
              >
                <label htmlFor={key}>{property.name}</label>
                {typeof property.value === "boolean" ? (
                  <select
                    id={key}
                    disabled={!valid}
                    value={value}
                    onChange={(e) => update(e.target.value)}
                  >
                    <option value="true">true</option>
                    <option value="false">false</option>
                  </select>
                ) : (
                  <input
                    id={key}
                    value={value}
                    disabled={!valid}
                    onChange={(e) => update(e.target.value)}
                    spellCheck={false}
                    inputMode={
                      typeof property.value === "number" ? "decimal" : "text"
                    }
                  />
                )}
                {error && <p className="field-error-text">{error}</p>}
              </div>
            );
          })}
          {!resource.properties.length && (
            <p className="field-note">Este bloque no declara propiedades.</p>
          )}
          {readOnly.length > 0 && (
            <>
              <h3>Se editan en el código</h3>
              {readOnly.map((property, index) => {
                const text = hidesValue(resource, property)
                  ? SENSITIVE_TEXT
                  : property.expression;
                return (
                  <button
                    className="code-property"
                    key={`${property.name}-${index}`}
                    // Why it is not a field, and the value in full.
                    title={[text, property.readOnlyReason]
                      .filter(Boolean)
                      .join("\n\n")}
                    onClick={() => onCode(resource.file, property.line)}
                  >
                    <span>{property.name}</span>
                    <code>{text}</code>
                  </button>
                );
              })}
            </>
          )}
        </section>
        {resource.dependsOn.length > 0 && (
          <section className="property-section">
            <h3>Conectado con</h3>
            {resource.dependsOn.map((id) => (
              <button
                className="reference-item"
                key={id}
                onClick={() => onSelect(id)}
                disabled={!resources.some((r) => r.id === id)}
              >
                <code>{id}</code>
                <ArrowUpRight size={12} />
              </button>
            ))}
          </section>
        )}
      </div>
    </aside>
  );
}
