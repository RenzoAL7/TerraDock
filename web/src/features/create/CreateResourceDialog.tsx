import { useId, useState, type ReactNode } from "react";
import { Dialog } from "../../components/Dialog";
import type { NewAttribute, NewResource, Resource } from "../../lib/types";
import { ResourceIcon } from "../architecture/ArchitectureCanvas";
import {
  buildResource,
  candidates,
  providerOf,
  referenceExpression,
  referencesOf,
  suggestName,
  templatesOf,
  validFileName,
  validName,
  type Provider,
  type ResourceTemplate,
} from "./templates";

const NEW_FILE = "\u0000nuevo";

export interface CreateTarget {
  /** Files of the project that can receive a resource (.tf only). */
  path: string;
  /** Why the file cannot receive it now (a draft in conflict…). */
  blocked?: string;
}

function defaultReferences(
  template: ResourceTemplate,
  resources: Resource[],
  preferred: string,
) {
  const chosen: Record<string, string> = {};
  for (const reference of referencesOf(template)) {
    const options = candidates(resources, reference.type);
    const target =
      options.find((r) => r.id === preferred) ??
      // Any network will do as a start; a variable, only if it says so.
      (reference.type === "variable"
        ? options.find((r) =>
            r.name.includes(reference.named ?? reference.name),
          )
        : reference.required
          ? options[0]
          : undefined);
    if (target) chosen[reference.key] = referenceExpression(target, reference);
  }
  return chosen;
}

/** A labelled control; the error is announced as its description. */
function Field({
  label,
  error = "",
  children,
}: {
  label: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="create-field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        "aria-invalid": !!error,
        "aria-describedby": error ? `${id}-error` : undefined,
      })}
      {error && (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}

const listed = (names: string[]) =>
  new Intl.ListFormat("es", { type: "conjunction" }).format(names);

function shown(value: string | number | boolean) {
  return typeof value === "string" ? JSON.stringify(value) : String(value);
}

function lines(attributes: NewAttribute[], indent: string) {
  return attributes
    .map(
      (a) =>
        `${indent}${a.name} = ${"expression" in a ? a.expression.replaceAll("\n", `\n${indent}`) : shown(a.value)}\n`,
    )
    .join("");
}
/** The block as it will be written, before Terraform's formatting. */
function preview({ type, name, attributes, blocks = [] }: NewResource) {
  const nested = blocks.map(
    (block) => `\n  ${block.type} {\n${lines(block.attributes, "    ")}  }\n`,
  );
  return `resource "${type}" "${name}" {\n${lines(attributes, "  ")}${nested.join("")}}`;
}

export function CreateResourceDialog({
  resources,
  files,
  defaultFile,
  singleFile = false,
  preferred,
  busy,
  error,
  onCreate,
  onClose,
}: {
  resources: Resource[];
  files: CreateTarget[];
  defaultFile: string;
  /** There is no other file to choose, nor a disk to save to (the demo). */
  singleFile?: boolean;
  /** Selected declaration, offered first for reference arguments. */
  preferred: string;
  busy: boolean;
  error: string;
  onCreate: (request: {
    resource: NewResource;
    path: string;
    newFile: boolean;
  }) => void;
  onClose: () => void;
}) {
  const [provider, setProvider] = useState(() => providerOf(resources));
  const [template, setTemplate] = useState(templatesOf[provider][0]);
  const [name, setName] = useState(() => suggestName(template, resources));
  const [references, setReferences] = useState(() =>
    defaultReferences(template, resources, preferred),
  );
  const usable = files.filter((f) => !f.blocked);
  const [file, setFile] = useState(() =>
    usable.some((f) => f.path === defaultFile)
      ? defaultFile
      : (usable[0]?.path ?? NEW_FILE),
  );
  const [newFile, setNewFile] = useState("");
  const choose = (next: ResourceTemplate) => {
    setTemplate(next);
    setName(suggestName(next, resources));
    setReferences(defaultReferences(next, resources, preferred));
    setNewFile("");
  };
  const chooseProvider = (next: Provider) => {
    if (next === provider) return;
    setProvider(next);
    choose(templatesOf[next][0]);
  };
  const creatingFile = file === NEW_FILE;
  const fileName = newFile || `${name || "recurso"}.tf`;
  const duplicate = resources.some(
    (r) =>
      r.block === "resource" && r.type === template.type && r.name === name,
  );
  const nameProblem = !name
    ? "Escribe un nombre."
    : !validName(name)
      ? "Usa letras, dígitos, _ o -, empezando por una letra o _ (máximo 64)."
      : duplicate
        ? `Ya existe ${template.type}.${name}.`
        : "";
  const fileProblem = !creatingFile
    ? ""
    : !validFileName(fileName)
      ? "El archivo nuevo debe terminar en .tf, sin carpetas ni espacios."
      : files.some((f) => f.path === fileName)
        ? "Ese archivo ya existe: elígelo en la lista."
        : "";
  const resource = buildResource(template, name, references);
  const missing = referencesOf(template).filter(
    ({ key, required }) => required && !references[key],
  );
  const notices = [
    ...template.attributes.map((attr) =>
      "notice" in attr && attr.notice ? attr.notice(name) : "",
    ),
    template.notice ?? "",
  ].filter(Boolean);
  return (
    <Dialog title="Crear recurso" onClose={onClose} wide>
      <form
        className="create-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (nameProblem || fileProblem || busy) return;
          onCreate({
            resource,
            path: creatingFile ? fileName : file,
            newFile: creatingFile,
          });
        }}
      >
        <div className="create-provider" role="group" aria-label="Proveedor">
          {(Object.keys(templatesOf) as Provider[]).map((p) => (
            <button
              type="button"
              key={p}
              aria-pressed={p === provider}
              className={p === provider ? "active" : ""}
              onClick={() => chooseProvider(p)}
            >
              {p === "OCI" ? "Oracle Cloud (OCI)" : p}
            </button>
          ))}
        </div>
        <fieldset className="create-palette">
          <legend>Tipo de recurso</legend>
          {templatesOf[provider].map((t) => (
            <button
              type="button"
              key={t.type}
              aria-pressed={t.type === template.type}
              className={t.type === template.type ? "active" : ""}
              onClick={() => choose(t)}
            >
              <span className={`resource-icon cat-${t.category}`}>
                <ResourceIcon resource={t} size={16} />
              </span>
              <span>
                <strong>{t.label}</strong>
                <small>{t.description}</small>
              </span>
            </button>
          ))}
        </fieldset>
        <div className="create-fields">
          <Field label="Nombre" error={nameProblem}>
            {(props) => (
              <input
                {...props}
                value={name}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          {!singleFile && (
            <Field label="Archivo">
              {(props) => (
                <select
                  {...props}
                  value={file}
                  onChange={(e) => setFile(e.target.value)}
                >
                  {files.map((f) => (
                    <option key={f.path} value={f.path} disabled={!!f.blocked}>
                      {f.blocked ? `${f.path} (${f.blocked})` : f.path}
                    </option>
                  ))}
                  <option value={NEW_FILE}>Archivo nuevo…</option>
                </select>
              )}
            </Field>
          )}
          {creatingFile && (
            <Field label="Nombre del archivo nuevo" error={fileProblem}>
              {(props) => (
                <input
                  {...props}
                  value={fileName}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setNewFile(e.target.value)}
                />
              )}
            </Field>
          )}
          {referencesOf(template).map((reference) => {
            const options = candidates(resources, reference.type);
            return (
              <Field
                key={reference.key}
                label={`${reference.label} (${reference.name})`}
              >
                {(props) => (
                  <select
                    {...props}
                    value={references[reference.key] ?? ""}
                    onChange={(e) =>
                      setReferences((current) => ({
                        ...current,
                        [reference.key]: e.target.value,
                      }))
                    }
                  >
                    <option value="">Sin asignar</option>
                    {options.map((r) => (
                      <option
                        key={r.id}
                        value={referenceExpression(r, reference)}
                      >
                        {referenceExpression(r, reference)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            );
          })}
        </div>
        {missing.length > 0 && (
          <p className="create-note" role="status">
            {provider} exige {listed(missing.map(({ name }) => name))}. Sin
            asignar, el bloque se crea sin {missing.length > 1 ? "ellos" : "él"}
            : complétalo en el código antes de desplegar.
          </p>
        )}
        {notices.map((notice) => (
          <p className="create-note" role="status" key={notice}>
            {notice}
          </p>
        ))}
        <div className="create-preview">
          <span>
            {creatingFile
              ? `Se escribirá en el archivo nuevo ${fileName} al crear el recurso.`
              : `Se añadirá al final de ${file}, sin tocar el resto.${singleFile ? "" : " Se guarda como cualquier otro cambio."}`}
          </span>
          <pre>{preview(resource)}</pre>
        </div>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-footer">
          <button type="button" className="button-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className="button-primary"
            disabled={busy || !!nameProblem || !!fileProblem}
          >
            Crear recurso
          </button>
        </div>
      </form>
    </Dialog>
  );
}
