import { useState } from "react";
import { ArrowUpRight, Download as DownloadIcon } from "lucide-react";
import { SystemLogo, type System } from "./SystemLogo";
import { useText } from "./text";

export const repository = "https://github.com/RenzoAL7/TerraDock";
const latest = `${repository}/releases/latest`;

type Platform = {
  id: System;
  name: string;
  files: { label: string; file: string }[];
};

const platforms: Platform[] = [
  {
    id: "mac",
    name: "macOS",
    files: [
      {
        label: "Apple Silicon",
        file: "terradock_darwin_arm64.tar.gz",
      },
      {
        label: "Intel",
        file: "terradock_darwin_amd64.tar.gz",
      },
    ],
  },
  {
    id: "windows",
    name: "Windows",
    files: [
      {
        label: "x64",
        file: "terradock_windows_amd64.zip",
      },
      {
        label: "ARM",
        file: "terradock_windows_arm64.zip",
      },
    ],
  },
  {
    id: "linux",
    name: "Linux",
    files: [
      {
        label: "x64",
        file: "terradock_linux_amd64.tar.gz",
      },
      {
        label: "ARM64",
        file: "terradock_linux_arm64.tar.gz",
      },
    ],
  },
];

function detectPlatform(): Platform["id"] | null {
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/Windows/i.test(agent)) return "windows";
  if (/Mac OS X|Macintosh/i.test(agent) && !/iPhone|iPad/i.test(agent))
    return "mac";
  if (/Linux/i.test(agent) && !/Android/i.test(agent)) return "linux";
  return null;
}

export function Download() {
  const { sections, download: text } = useText();
  const [current] = useState(detectPlatform);
  return (
    <section
      className="page-section page-width"
      id={sections.download}
      aria-labelledby="download-title"
      tabIndex={-1}
    >
      <div className="section-heading">
        <h2 id="download-title">{text.title}</h2>
        <p>{text.intro}</p>
      </div>
      <div className="platforms">
        {platforms.map(({ id, name, files }) => (
          <article
            className={`platform${id === current ? " platform-current" : ""}`}
            key={id}
            aria-labelledby={`platform-${id}`}
          >
            <div className="platform-heading">
              <SystemLogo system={id} />
              <h3 id={`platform-${id}`}>{name}</h3>
              {id === current && (
                <span className="platform-badge">{text.current}</span>
              )}
            </div>
            <ul>
              {files.map(({ label, file }, index) => (
                <li key={file}>
                  <a
                    className="download-link"
                    href={`${latest}/download/${file}`}
                    aria-label={text.link(`${name} ${label}`)}
                  >
                    <DownloadIcon size={16} aria-hidden="true" />
                    <span>
                      <strong>{label}</strong>
                      <small>{text.platforms[id].details[index]}</small>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="platform-hint">{text.platforms[id].hint}</p>
          </article>
        ))}
      </div>

      <div className="after-download">
        <div>
          <h3>{text.afterTitle}</h3>
          <ol>
            {text.after.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
          <p className="first-run">{text.firstRun}</p>
        </div>
        <div className="mini terminal" role="img" aria-label={text.sample}>
          <p className="terminal-command">cd proyectos</p>
          <p className="terminal-command">~/Downloads/terradock</p>
          <p>
            Abre <span className="terminal-ok">http://127.0.0.1:7331</span> en
            el navegador. Pulsa Ctrl+C para detenerlo.
          </p>
        </div>
      </div>
      <a className="text-link" href={latest}>
        {text.all} <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </section>
  );
}
