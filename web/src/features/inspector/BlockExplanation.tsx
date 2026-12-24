import { Fragment, type ReactNode } from "react";
import type { Resource } from "../../lib/types";
import {
  DEPENDENCIES_URL,
  explanationOf,
  propertyNotes,
  type PropertyNote,
} from "../../lib/explanations";

/**
 * What the chosen block is, in plain words, with its properties and
 * connections behind "Saber más". Nothing at all for a type without a text.
 */
export function BlockExplanation({ resource }: { resource: Resource }) {
  const explanation = explanationOf(resource);
  if (!explanation) return null;
  const { declared, others } = propertyNotes(resource, explanation);
  const connected = declared.some((note) => note.references.length > 0);
  return (
    <section className="block-explanation" aria-label="Qué es este bloque">
      <p>{explanation.summary}</p>
      <details>
        <summary>Saber más</summary>
        {declared.length > 0 && <Notes notes={declared} />}
        {connected && (
          <p>
            Un bloque queda conectado con los que nombra en su código, y
            Terraform prepara antes esos bloques.{" "}
            <Doc href={DEPENDENCIES_URL}>Cómo funciona (en inglés)</Doc>
          </p>
        )}
        {others.length > 0 && (
          <>
            <h3>También puede llevar</h3>
            <Notes notes={others} />
          </>
        )}
        <p>
          Documentación oficial:{" "}
          {explanation.docs.map((doc, index) => (
            <Fragment key={doc.href}>
              {index > 0 && " · "}
              <Doc href={doc.href}>{doc.label}</Doc>
            </Fragment>
          ))}
        </p>
      </details>
    </section>
  );
}

function Notes({ notes }: { notes: PropertyNote[] }) {
  return (
    <dl>
      {notes.map(({ name, text, references }) => (
        <Fragment key={name}>
          <dt>{name}</dt>
          <dd>
            {text}
            {references.length > 0 && (
              <>
                {text && " "}Conecta con{" "}
                {references.map((id, index) => (
                  <Fragment key={id}>
                    {index > 0 && ", "}
                    <code>{id}</code>
                  </Fragment>
                ))}
                .
              </>
            )}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** In another tab: leaving this one would close the work in progress. */
function Doc({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}
