import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExportFormat, PolicyDocument } from '../types/policy';
import {
  getExportFileExtension,
  serializeDocument,
  triggerLocalDownload,
} from '../utils/exporters';

interface ExportViewProps {
  document: PolicyDocument | null;
  onNavigateGenerator: () => void;
  onNotify: (message: string) => void;
}

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  label: string;
  description: string;
}> = [
  {
    id: 'typescript',
    label: 'TypeScript-Modul',
    description: 'Eigenständige lokale Prüf-Funktion ohne Abhängigkeiten zum direkten Einbinden.',
  },
  {
    id: 'json',
    label: 'JSON',
    description: 'Strukturierte Konfigurationsdatei für lokale Dienste, Desktop-Apps oder CLI-Tools.',
  },
  {
    id: 'yaml',
    label: 'YAML',
    description: 'Deklaratives Regelformat für Konfigurationsdateien und lokale Gateways.',
  },
  {
    id: 'rego',
    label: 'OPA Rego',
    description: 'Open Policy Agent Richtlinie für lokale Policy-Engines.',
  },
  {
    id: 'markdown',
    label: 'Markdown',
    description: 'Lesbare Sicherheitsrichtlinie zur internen Dokumentation.',
  },
];

export function ExportView({
  document,
  onNavigateGenerator,
  onNotify,
}: ExportViewProps) {
  const [format, setFormat] = useState<ExportFormat>('typescript');
  const [copied, setCopied] = useState(false);

  const output = useMemo(() => {
    if (!document) return '';
    return serializeDocument(document, format);
  }, [document, format]);

  const lines = useMemo(() => output.split('\n'), [output]);

  if (!document) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
        <h1 className="text-lg font-semibold text-slate-950">
          Kein Regelwerk zum Exportieren
        </h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Erstellen Sie zuerst eine Sicherheitsrichtlinie oder einen Inhaltsfilter, um das Ergebnis lokal herunterzuladen oder zu kopieren.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onNavigateGenerator}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            Zum Generator
          </button>
        </div>
      </section>
    );
  }

  const activeFormatMeta = FORMAT_OPTIONS.find((f) => f.id === format)!;
  const { ext, mime } = getExportFileExtension(format);
  const safeSlug =
    document.title
      .toLowerCase()
      .replace(/[^a-z0-9äöüß]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'regelwerk';
  const filename = `${safeSlug}.${ext}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      onNotify(`${activeFormatMeta.label} in die Zwischenablage kopiert.`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Kopieren in die Zwischenablage nicht möglich.');
    }
  };

  const handleDownload = () => {
    triggerLocalDownload(output, filename, mime);
    onNotify(`Datei „${filename}“ lokal exportiert (keine App-Speicherung).`);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-lg font-semibold text-slate-950">
              Export & lokale Einbindung
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Exportieren Sie das aktuelle Regelwerk direkt aus dem Arbeitsspeicher als Datei oder kopieren Sie den Code für Ihre lokale Anwendung.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>Kopiert</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Kopieren</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Herunterladen</span>
            </button>
          </div>
        </div>

        {/* Format tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md"
            role="tablist"
            aria-label="Exportformat wählen"
          >
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={format === opt.id}
                onClick={() => setFormat(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  format === opt.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span>{filename}</span>
            <span aria-hidden="true">·</span>
            <span>{lines.length} Zeilen</span>
            <span aria-hidden="true">·</span>
            <span>{new Blob([output]).size} Bytes</span>
          </div>
        </div>

        <p className="text-xs text-slate-600">{activeFormatMeta.description}</p>

        {/* Code Preview with Line Numbers */}
        <div className="border border-slate-200 rounded-md bg-slate-950 text-slate-100 overflow-x-auto max-h-[560px] overflow-y-auto">
          <pre className="p-4 text-xs leading-6 font-mono">
            <code>
              {lines.map((line, index) => (
                <div key={index} className="table-row">
                  <span className="table-cell pr-4 text-right select-none text-slate-500 tabular-nums w-10">
                    {index + 1}
                  </span>
                  <span className="table-cell whitespace-pre">{line || ' '}</span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      </section>
    </div>
  );
}
