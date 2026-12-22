import { ArrowRight, Loader2, RefreshCw, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { PROMPT_TEMPLATES, TARGET_ENVIRONMENTS } from '../data/presets';
import type {
  EnforcementMode,
  PolicyDocument,
  PolicyMode,
  RuleAction,
  RuleSeverity,
} from '../types/policy';

interface GeneratorViewProps {
  document: PolicyDocument | null;
  isGenerating: boolean;
  error: string | null;
  onGenerate: (params: {
    prompt: string;
    mode: PolicyMode;
    targetEnvironment: string;
    enforcement: EnforcementMode;
  }) => Promise<void>;
  onRefine: (instruction: string) => Promise<void>;
  onNavigate: (view: 'editor' | 'sandbox' | 'export') => void;
  onLoadStarter: () => void;
}

const ACTION_TEXT: Record<RuleAction, { label: string; cls: string }> = {
  block: { label: 'Blockieren', cls: 'text-red-700 font-medium' },
  redact: { label: 'Schwärzen', cls: 'text-amber-700 font-medium' },
  warn: { label: 'Warnen', cls: 'text-slate-700 font-medium' },
  allow: { label: 'Erlauben', cls: 'text-emerald-700 font-medium' },
};

const SEVERITY_TEXT: Record<RuleSeverity, string> = {
  critical: 'Kritisch',
  high: 'Hoch',
  medium: 'Mittel',
  low: 'Niedrig',
};

export function GeneratorView({
  document,
  isGenerating,
  error,
  onGenerate,
  onRefine,
  onNavigate,
  onLoadStarter,
}: GeneratorViewProps) {
  const [mode, setMode] = useState<PolicyMode>(document?.mode ?? 'content_filter');
  const [targetEnvironment, setTargetEnvironment] = useState<string>(
    document?.targetEnvironment ?? TARGET_ENVIRONMENTS[0],
  );
  const [customEnvironment, setCustomEnvironment] = useState<string>('');
  const [enforcement, setEnforcement] = useState<EnforcementMode>(
    document?.enforcement ?? 'strict',
  );
  const [prompt, setPrompt] = useState<string>(PROMPT_TEMPLATES[0].prompt);
  const [refinementText, setRefinementText] = useState<string>('');

  const resolvedEnv =
    targetEnvironment === '__custom__'
      ? customEnvironment.trim() || 'Eigene lokale Anwendung'
      : targetEnvironment;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    await onGenerate({
      prompt: prompt.trim(),
      mode,
      targetEnvironment: resolvedEnv,
      enforcement,
    });
  };

  const handleRefineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refinementText.trim() || !document || isGenerating) return;
    await onRefine(refinementText.trim());
    setRefinementText('');
  };

  const applyTemplate = (tpl: (typeof PROMPT_TEMPLATES)[number]) => {
    setMode(tpl.mode);
    setTargetEnvironment(tpl.targetEnvironment);
    setEnforcement(tpl.enforcement);
    setPrompt(tpl.prompt);
  };

  return (
    <div className="space-y-8">
      {/* Main creation surface */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-5 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-semibold text-slate-950 tracking-tight">
              Sicherheitsrichtlinien & Inhaltsfilter frei generieren
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Beschreiben Sie Ihre lokale Anwendung, Schutzziele oder gewünschten Filterregeln in freier Sprache. Alle Ergebnisse bleiben ausschließlich im Arbeitsspeicher.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Row 1: Type, Enforcement, Target Environment */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Dokumenttyp
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="Dokumenttyp">
                <button
                  type="button"
                  onClick={() => setMode('content_filter')}
                  className={`px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    mode === 'content_filter'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Inhaltsfilter
                </button>
                <button
                  type="button"
                  onClick={() => setMode('security_policy')}
                  className={`px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    mode === 'security_policy'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Sicherheitsrichtlinie
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Durchsetzungsmodus
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="Durchsetzungsmodus">
                {(
                  [
                    ['strict', 'Strikt'],
                    ['balanced', 'Ausgewogen'],
                    ['audit', 'Audit'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setEnforcement(val)}
                    className={`px-2.5 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      enforcement === val
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="target-env"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                Lokale Zielumgebung
              </label>
              <select
                id="target-env"
                value={targetEnvironment}
                onChange={(e) => setTargetEnvironment(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {TARGET_ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
                <option value="__custom__">Eigene Zielumgebung angeben</option>
              </select>
            </div>
          </div>

          {targetEnvironment === '__custom__' && (
            <div>
              <label
                htmlFor="custom-env"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Bezeichnung der lokalen Zielumgebung
              </label>
              <input
                id="custom-env"
                type="text"
                value={customEnvironment}
                onChange={(e) => setCustomEnvironment(e.target.value)}
                placeholder="z. B. Lokaler Markdown-Editor mit Python-Plugins"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          {/* Free prompt input */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label htmlFor="policy-prompt" className="text-xs font-semibold text-slate-700">
                Freie Anforderung & Schutzziele
              </label>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="text-slate-500">Vorlagen:</span>
                {PROMPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="text-blue-700 hover:text-blue-900 hover:underline transition-colors whitespace-nowrap"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              id="policy-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Beschreiben Sie frei, welche Inhalte gefiltert, geschwärzt, blockiert oder erlaubt werden sollen — oder welche lokalen Sicherheitsgrenzen gelten..."
              className="w-full p-3.5 text-sm leading-relaxed bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none resize-y"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <p className="text-xs text-slate-500">
              Erzeugt sofort testbare Regeln mit Schlüsselwörtern, RegEx-Mustern und Ausnahmen.
            </p>
            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[40px] text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Wird generiert</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                  <span>Regelwerk generieren</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Loading skeleton state */}
      {isGenerating && (
        <section
          aria-label="Generierung läuft"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 animate-pulse"
        >
          <div className="h-6 w-2/5 bg-slate-200 rounded" />
          <div className="h-4 w-4/5 bg-slate-100 rounded" />
          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <div className="h-10 w-full bg-slate-100 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded" />
          </div>
        </section>
      )}

      {/* Empty state when session was wiped */}
      {!isGenerating && !document && (
        <section className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Kein aktives Regelwerk im Arbeitsspeicher
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Generieren Sie oben ein neues Regelwerk über Ihre eigene Beschreibung oder laden Sie das Beispiel-Regelwerk zum sofortigen Ausprobieren.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onLoadStarter}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Beispiel-Regelwerk in RAM laden
            </button>
          </div>
        </section>
      )}

      {/* Active Document Overview + Free Refinement */}
      {!isGenerating && document && (
        <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {/* Header & Meta */}
          <div className="p-6 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    {document.mode === 'content_filter'
                      ? 'Inhaltsfilter'
                      : 'Sicherheitsrichtlinie'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{document.targetEnvironment}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Durchsetzung:{' '}
                    {document.enforcement === 'strict'
                      ? 'Strikt'
                      : document.enforcement === 'audit'
                        ? 'Audit'
                        : 'Ausgewogen'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {document.rules.filter((r) => r.enabled).length} aktive Regeln
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-slate-950">
                  {document.title}
                </h2>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('editor')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Regeln bearbeiten</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('sandbox')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Im Prüfstand testen</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {document.summary && (
              <p className="text-sm leading-relaxed text-slate-700 max-w-3xl">
                {document.summary}
              </p>
            )}
          </div>

          {/* Principles & Local Boundaries */}
          {(document.principles.length > 0 || document.localBoundaries.length > 0) && (
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-3">
                  Leitgrundsätze
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {document.principles.map((item, index) => (
                    <li key={index} className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs tabular-nums text-slate-400 shrink-0">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-3">
                  Lokale Schutzgrenzen
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {document.localBoundaries.map((item, index) => (
                    <li key={index} className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs tabular-nums text-slate-400 shrink-0">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Compact Rules Preview Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pl-6 pr-3 w-20">ID</th>
                  <th className="py-2.5 px-3">Regel</th>
                  <th className="py-2.5 px-3">Kategorie</th>
                  <th className="py-2.5 px-3">Maßnahme</th>
                  <th className="py-2.5 px-3">Schweregrad</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Muster</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {document.rules.map((rule) => (
                  <tr
                    key={rule.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      rule.enabled ? '' : 'opacity-50'
                    }`}
                  >
                    <td className="py-2.5 pl-6 pr-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {rule.id}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {rule.name}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {rule.category}
                    </td>
                    <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${ACTION_TEXT[rule.action].cls}`}>
                      {ACTION_TEXT[rule.action].label}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {SEVERITY_TEXT[rule.severity]}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {rule.regexPattern
                        ? 'RegEx'
                        : rule.keywords.length > 0
                          ? `${rule.keywords.length} Begriffe`
                          : 'Richtlinie'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Iterative AI Refinement Bar */}
          <form onSubmit={handleRefineSubmit} className="p-6 bg-slate-50/60">
            <label
              htmlFor="refine-input"
              className="block text-xs font-semibold text-slate-800 mb-2"
            >
              Bestehendes Regelwerk per KI weiter anpassen
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="refine-input"
                type="text"
                value={refinementText}
                onChange={(e) => setRefinementText(e.target.value)}
                placeholder="z. B. Ergänze eine Regel gegen deutsche Steuer-IDs oder lockere Warnungen für Testdaten..."
                className="flex-1 h-10 px-3.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isGenerating || !refinementText.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Überarbeiten</span>
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
