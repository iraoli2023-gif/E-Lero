import { AlertTriangle, CheckCircle2, Copy, Eraser, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SAMPLE_SANDBOX_TEXTS } from '../data/presets';
import type { PolicyDocument, RuleAction, RuleSeverity } from '../types/policy';
import { evaluateLocally } from '../utils/filterEngine';

interface SandboxViewProps {
  document: PolicyDocument | null;
  testInput: string;
  onChangeTestInput: (next: string) => void;
  onNavigateGenerator: () => void;
  onNotify: (message: string) => void;
}

const DECISION_META: Record<
  RuleAction,
  {
    label: string;
    description: string;
    textClass: string;
    surfaceClass: string;
    Icon: typeof ShieldCheck;
  }
> = {
  allow: {
    label: 'Zulässig',
    description: 'Keine aktiven Filter- oder Sicherheitsregeln wurden ausgelöst.',
    textClass: 'text-emerald-800',
    surfaceClass: 'bg-emerald-50 border-emerald-200',
    Icon: CheckCircle2,
  },
  warn: {
    label: 'Warnung',
    description: 'Prüfhinweise wurden erkannt. Verarbeitung kann mit Warnung fortgesetzt werden.',
    textClass: 'text-amber-800',
    surfaceClass: 'bg-amber-50 border-amber-200',
    Icon: AlertTriangle,
  },
  redact: {
    label: 'Geschwärzt',
    description: 'Sensible Textabschnitte wurden lokal durch Schutz-Platzhalter ersetzt.',
    textClass: 'text-amber-900',
    surfaceClass: 'bg-amber-50 border-amber-200',
    Icon: ShieldAlert,
  },
  block: {
    label: 'Blockiert',
    description: 'Kritische Regelverletzung erkannt. Eingabe oder Ausgabe wird lokal gesperrt.',
    textClass: 'text-red-800',
    surfaceClass: 'bg-red-50 border-red-200',
    Icon: ShieldAlert,
  },
};

const ACTION_LABELS: Record<RuleAction, string> = {
  block: 'Blockieren',
  redact: 'Schwärzen',
  warn: 'Warnen',
  allow: 'Erlauben',
};

const ACTION_TEXT_COLORS: Record<RuleAction, string> = {
  block: 'text-red-700 font-medium',
  redact: 'text-amber-700 font-medium',
  warn: 'text-slate-700 font-medium',
  allow: 'text-emerald-700 font-medium',
};

const SEVERITY_LABELS: Record<RuleSeverity, string> = {
  critical: 'Kritisch',
  high: 'Hoch',
  medium: 'Mittel',
  low: 'Niedrig',
};

export function SandboxView({
  document,
  testInput,
  onChangeTestInput,
  onNavigateGenerator,
  onNotify,
}: SandboxViewProps) {
  const [previewTab, setPreviewTab] = useState<'highlighted' | 'sanitized'>('highlighted');

  const result = useMemo(
    () => evaluateLocally(testInput, document),
    [testInput, document],
  );

  const highlightedSegments = useMemo(() => {
    if (!testInput || result.matches.length === 0) {
      return [{ text: testInput, action: null as RuleAction | null, ruleId: '' }];
    }

    const segments: Array<{ text: string; action: RuleAction | null; ruleId: string }> = [];
    let cursor = 0;

    for (const m of result.matches) {
      if (m.startIndex < cursor) continue;
      if (m.startIndex > cursor) {
        segments.push({
          text: testInput.slice(cursor, m.startIndex),
          action: null,
          ruleId: '',
        });
      }
      segments.push({
        text: testInput.slice(m.startIndex, m.endIndex),
        action: m.action,
        ruleId: m.ruleId,
      });
      cursor = m.endIndex;
    }

    if (cursor < testInput.length) {
      segments.push({
        text: testInput.slice(cursor),
        action: null,
        ruleId: '',
      });
    }

    return segments;
  }, [testInput, result.matches]);

  if (!document) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
        <h1 className="text-lg font-semibold text-slate-950">
          Kein Regelwerk für die Prüfung vorhanden
        </h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Erstellen Sie zuerst eine Sicherheitsrichtlinie oder einen Inhaltsfilter im Generator, um Eingaben lokal im Browser zu testen.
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

  const decisionMeta = DECISION_META[result.decision];
  const DecisionIcon = decisionMeta.Icon;

  const handleCopySanitized = async () => {
    try {
      await navigator.clipboard.writeText(result.outputText);
      onNotify('Bereinigter Text wurde in die Zwischenablage kopiert.');
    } catch {
      onNotify('Kopieren fehlgeschlagen — bitte manuell markieren.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Decision Summary Strip */}
      <section
        className={`border rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${decisionMeta.surfaceClass}`}
      >
        <div className="flex items-start gap-3">
          <DecisionIcon
            className={`h-5 w-5 mt-0.5 shrink-0 ${decisionMeta.textClass}`}
            aria-hidden="true"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={`text-base font-semibold ${decisionMeta.textClass}`}>
                Entscheidung: {decisionMeta.label}
              </h1>
              <span className="text-xs text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-700">
                100 % lokale Browser-Prüfung ohne Netzwerkaufruf
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-700">{decisionMeta.description}</p>
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-700 shrink-0">
          <div>
            <dt className="text-slate-500">Geprüfte Regeln</dt>
            <dd className="font-mono text-sm font-semibold tabular-nums text-slate-950">
              {result.evaluatedRuleCount}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Ausgelöst</dt>
            <dd className="font-mono text-sm font-semibold tabular-nums text-slate-950">
              {result.triggeredRuleCount}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Treffer gesamt</dt>
            <dd className="font-mono text-sm font-semibold tabular-nums text-slate-950">
              {result.matches.length}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Laufzeit</dt>
            <dd className="font-mono text-sm font-semibold tabular-nums text-slate-950">
              {result.executionMs.toFixed(2)} ms
            </dd>
          </div>
        </dl>
      </section>

      {result.regexErrors.length > 0 && (
        <div
          role="alert"
          className="p-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg space-y-1"
        >
          <p className="font-semibold">Ungültige RegEx-Muster übersprungen:</p>
          {result.regexErrors.map((err) => (
            <p key={err.ruleId} className="text-xs font-mono">
              {err.ruleId} ({err.ruleName}): {err.error}
            </p>
          ))}
        </div>
      )}

      {/* Split Input & Live Evaluation Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Test Input */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <label htmlFor="sandbox-input" className="text-sm font-semibold text-slate-950">
              Testeingabe (verbleibt im RAM)
            </label>
            <button
              type="button"
              onClick={() => onChangeTestInput('')}
              disabled={!testInput}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Eingabe leeren</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-xs">
            <span className="text-slate-500">Testfälle:</span>
            {SAMPLE_SANDBOX_TEXTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => onChangeTestInput(sample.text)}
                className="text-blue-700 hover:text-blue-900 hover:underline transition-colors whitespace-nowrap"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <textarea
            id="sandbox-input"
            rows={9}
            value={testInput}
            onChange={(e) => onChangeTestInput(e.target.value)}
            placeholder="Fügen Sie hier beliebigen Text, Prompts, Protokollauszüge oder Befehle ein, um das aktive Regelwerk sofort lokal zu testen..."
            className="flex-1 w-full p-3.5 text-sm leading-relaxed font-mono bg-slate-50/70 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none resize-y"
          />
        </section>

        {/* Right: Highlighted / Redacted Output */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="tablist" aria-label="Ausgabeansicht">
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'highlighted'}
                onClick={() => setPreviewTab('highlighted')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  previewTab === 'highlighted'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Markierte Treffer
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'sanitized'}
                onClick={() => setPreviewTab('sanitized')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  previewTab === 'sanitized'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Bereinigte Ausgabe
              </button>
            </div>

            {previewTab === 'sanitized' && (
              <button
                type="button"
                onClick={handleCopySanitized}
                disabled={!testInput}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ausgabe kopieren</span>
              </button>
            )}
          </div>

          <div className="mt-3 flex-1 p-4 bg-slate-50 border border-slate-200 rounded-md font-mono text-sm leading-relaxed text-slate-900 whitespace-pre-wrap break-words min-h-[220px]">
            {!testInput ? (
              <span className="text-slate-400 font-sans">
                Geben Sie links einen Text ein, um Treffer und Schwärzungen in Echtzeit zu prüfen.
              </span>
            ) : previewTab === 'sanitized' ? (
              result.decision === 'block' ? (
                <div className="space-y-3">
                  <p className="font-sans text-xs font-semibold text-red-700">
                    Hinweis: Eine Blockier-Regel hat ausgelöst — im Produktivbetrieb würde diese Eingabe vollständig verworfen.
                  </p>
                  <div className="text-slate-700">{result.outputText}</div>
                </div>
              ) : (
                result.outputText
              )
            ) : (
              highlightedSegments.map((seg, i) => {
                if (!seg.action) {
                  return <span key={i}>{seg.text}</span>;
                }
                const highlightClass =
                  seg.action === 'block'
                    ? 'bg-red-100 text-red-950 underline decoration-red-500 decoration-2 underline-offset-2'
                    : seg.action === 'redact'
                      ? 'bg-amber-100 text-amber-950 underline decoration-amber-500 decoration-2 underline-offset-2'
                      : 'bg-slate-200 text-slate-950 underline decoration-slate-500 underline-offset-2';
                return (
                  <mark
                    key={i}
                    title={`Ausgelöst durch Regel ${seg.ruleId}`}
                    className={`rounded-xs px-0.5 ${highlightClass}`}
                  >
                    {seg.text}
                  </mark>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Detailed Match Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-950">
            Trefferprotokoll (flüchtig)
          </h2>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {result.matches.length} Treffer
          </span>
        </div>

        {result.matches.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Keine Regelverstöße oder Filtertreffer im aktuellen Testtext erkannt.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pl-6 pr-3 w-20">Regel</th>
                  <th className="py-2.5 px-3">Bezeichnung</th>
                  <th className="py-2.5 px-3">Erkannter Abschnitt</th>
                  <th className="py-2.5 px-3">Maßnahme</th>
                  <th className="py-2.5 px-3">Stufe</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {result.matches.map((match, idx) => (
                  <tr key={`${match.ruleId}-${match.startIndex}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-6 pr-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {match.ruleId}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{match.ruleName}</div>
                      <div className="text-xs text-slate-500">
                        {match.category} · {match.reason}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-900 max-w-xs truncate">
                      {match.matchedText}
                    </td>
                    <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${ACTION_TEXT_COLORS[match.action]}`}>
                      {ACTION_LABELS[match.action]}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {SEVERITY_LABELS[match.severity]}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {match.startIndex}–{match.endIndex}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
