import { Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  EnforcementMode,
  MatchType,
  PolicyDocument,
  PolicyRule,
  RuleAction,
  RuleSeverity,
} from '../types/policy';
import { validateRegexPattern } from '../utils/filterEngine';

interface RuleEditorViewProps {
  document: PolicyDocument | null;
  onUpdateDocument: (next: PolicyDocument) => void;
  onCreateBlankDocument: () => void;
}

const ACTION_LABELS: Record<RuleAction, string> = {
  block: 'Blockieren',
  redact: 'Schwärzen',
  warn: 'Warnen',
  allow: 'Erlauben',
};

const ACTION_COLORS: Record<RuleAction, string> = {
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

function createNewRule(existingRules: PolicyRule[], isFilter: boolean): PolicyRule {
  const prefix = isFilter ? 'F' : 'R';
  const nextNum = existingRules.length + 1;
  return {
    id: `${prefix}-${String(nextNum).padStart(2, '0')}`,
    name: 'Neue benutzerdefinierte Regel',
    category: 'Benutzerdefiniert',
    description: '',
    rationale: '',
    action: 'warn',
    severity: 'medium',
    matchType: 'keywords',
    keywords: [],
    regexPattern: '',
    caseSensitive: false,
    replacementText: '[GESCHWÄRZT]',
    exceptions: [],
    enabled: true,
  };
}

export function RuleEditorView({
  document,
  onUpdateDocument,
  onCreateBlankDocument,
}: RuleEditorViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | RuleAction>('all');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(
    document?.rules[0]?.id ?? null,
  );

  const filteredRules = useMemo(() => {
    if (!document) return [];
    const q = searchQuery.trim().toLowerCase();
    return document.rules.filter((rule) => {
      if (actionFilter !== 'all' && rule.action !== actionFilter) return false;
      if (!q) return true;
      return (
        rule.id.toLowerCase().includes(q) ||
        rule.name.toLowerCase().includes(q) ||
        rule.category.toLowerCase().includes(q) ||
        rule.description.toLowerCase().includes(q) ||
        rule.keywords.some((k) => k.toLowerCase().includes(q)) ||
        rule.regexPattern.toLowerCase().includes(q)
      );
    });
  }, [document, searchQuery, actionFilter]);

  if (!document) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
        <h1 className="text-lg font-semibold text-slate-950">
          Noch kein Regelwerk geladen
        </h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Generieren Sie ein Regelwerk im Generator oder legen Sie manuell ein leeres lokales Regelwerk im Arbeitsspeicher an.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onCreateBlankDocument}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Leeres Regelwerk anlegen</span>
          </button>
        </div>
      </section>
    );
  }

  const selectedRule =
    document.rules.find((r) => r.id === selectedRuleId) ?? document.rules[0] ?? null;

  const updateRule = (ruleId: string, patch: Partial<PolicyRule>) => {
    onUpdateDocument({
      ...document,
      rules: document.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    });
  };

  const handleAddRule = () => {
    const newRule = createNewRule(document.rules, document.mode === 'content_filter');
    onUpdateDocument({
      ...document,
      rules: [...document.rules, newRule],
    });
    setSelectedRuleId(newRule.id);
    setActionFilter('all');
    setSearchQuery('');
  };

  const handleDeleteRule = (ruleId: string) => {
    const remaining = document.rules.filter((r) => r.id !== ruleId);
    onUpdateDocument({ ...document, rules: remaining });
    if (selectedRule?.id === ruleId) {
      setSelectedRuleId(remaining[0]?.id ?? null);
    }
  };

  const regexError = selectedRule
    ? validateRegexPattern(selectedRule.regexPattern, selectedRule.caseSensitive)
    : null;

  return (
    <div className="space-y-6">
      {/* Document metadata quick edit bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6">
            <label htmlFor="doc-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Titel des Regelwerks
            </label>
            <input
              id="doc-title"
              type="text"
              value={document.title}
              onChange={(e) => onUpdateDocument({ ...document, title: e.target.value })}
              className="w-full h-10 px-3 text-sm font-medium bg-white border border-slate-300 rounded-md text-slate-950 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="doc-enforcement" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Durchsetzung
            </label>
            <select
              id="doc-enforcement"
              value={document.enforcement}
              onChange={(e) =>
                onUpdateDocument({
                  ...document,
                  enforcement: e.target.value as EnforcementMode,
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="strict">Strikt</option>
              <option value="balanced">Ausgewogen</option>
              <option value="audit">Audit (nur warnen)</option>
            </select>
          </div>
          <div className="md:col-span-3 flex md:justify-end">
            <button
              type="button"
              onClick={handleAddRule}
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Regel hinzufügen</span>
            </button>
          </div>
        </div>
      </section>

      {/* Split Workspace: Rules Table + Rule Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Searchable Rules Table */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Regeln, Kategorien oder Muster filtern..."
                aria-label="Regeln filtern"
                className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0" role="group" aria-label="Nach Maßnahme filtern">
              {(
                [
                  ['all', 'Alle'],
                  ['block', 'Block'],
                  ['redact', 'Schwärzen'],
                  ['warn', 'Warnen'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setActionFilter(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    actionFilter === val
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredRules.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Keine Regeln für die aktuelle Filterauswahl gefunden.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 pl-4 pr-2 w-10">Aktiv</th>
                    <th className="py-2.5 px-2 w-16">ID</th>
                    <th className="py-2.5 px-2">Name & Kategorie</th>
                    <th className="py-2.5 px-2">Maßnahme</th>
                    <th className="py-2.5 pl-2 pr-4 text-right">Stufe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredRules.map((rule) => {
                    const isSelected = selectedRule?.id === rule.id;
                    return (
                      <tr
                        key={rule.id}
                        onClick={() => setSelectedRuleId(rule.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td
                          className="py-2.5 pl-4 pr-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) =>
                              updateRule(rule.id, { enabled: e.target.checked })
                            }
                            aria-label={`Regel ${rule.name} aktivieren`}
                            className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-2 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                          {rule.id}
                        </td>
                        <td className="py-2.5 px-2">
                          <div
                            className={`font-medium leading-snug ${
                              rule.enabled ? 'text-slate-900' : 'text-slate-400 line-through'
                            }`}
                          >
                            {rule.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {rule.category}
                            {rule.regexPattern ? ' · RegEx' : ''}
                            {rule.keywords.length > 0
                              ? ` · ${rule.keywords.length} Begriffe`
                              : ''}
                          </div>
                        </td>
                        <td className={`py-2.5 px-2 text-xs whitespace-nowrap ${ACTION_COLORS[rule.action]}`}>
                          {ACTION_LABELS[rule.action]}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right text-xs text-slate-600 whitespace-nowrap">
                          {SEVERITY_LABELS[rule.severity]}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Rule Inspector Form */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
          {!selectedRule ? (
            <p className="text-sm text-slate-500">
              Wählen Sie links eine Regel aus, um ihre Kriterien und Muster zu bearbeiten.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="min-w-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {selectedRule.id}
                  </span>
                  <h2 className="text-base font-semibold text-slate-950 truncate">
                    Regel konfigurieren
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(selectedRule.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Entfernen</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rule-id" className="block text-xs font-medium text-slate-700 mb-1">
                    Regel-ID
                  </label>
                  <input
                    id="rule-id"
                    type="text"
                    value={selectedRule.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      updateRule(selectedRule.id, { id: nextId });
                      setSelectedRuleId(nextId);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="rule-cat" className="block text-xs font-medium text-slate-700 mb-1">
                    Kategorie
                  </label>
                  <input
                    id="rule-cat"
                    type="text"
                    value={selectedRule.category}
                    onChange={(e) =>
                      updateRule(selectedRule.id, { category: e.target.value })
                    }
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rule-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Regelname
                </label>
                <input
                  id="rule-name"
                  type="text"
                  value={selectedRule.name}
                  onChange={(e) =>
                    updateRule(selectedRule.id, { name: e.target.value })
                  }
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rule-action" className="block text-xs font-medium text-slate-700 mb-1">
                    Maßnahme
                  </label>
                  <select
                    id="rule-action"
                    value={selectedRule.action}
                    onChange={(e) =>
                      updateRule(selectedRule.id, {
                        action: e.target.value as RuleAction,
                      })
                    }
                    className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="block">Blockieren</option>
                    <option value="redact">Schwärzen</option>
                    <option value="warn">Warnen</option>
                    <option value="allow">Erlauben</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rule-severity" className="block text-xs font-medium text-slate-700 mb-1">
                    Schweregrad
                  </label>
                  <select
                    id="rule-severity"
                    value={selectedRule.severity}
                    onChange={(e) =>
                      updateRule(selectedRule.id, {
                        severity: e.target.value as RuleSeverity,
                      })
                    }
                    className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="critical">Kritisch</option>
                    <option value="high">Hoch</option>
                    <option value="medium">Mittel</option>
                    <option value="low">Niedrig</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rule-matchtype" className="block text-xs font-medium text-slate-700 mb-1">
                    Prüfart
                  </label>
                  <select
                    id="rule-matchtype"
                    value={selectedRule.matchType}
                    onChange={(e) =>
                      updateRule(selectedRule.id, {
                        matchType: e.target.value as MatchType,
                      })
                    }
                    className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="keywords">Schlüsselwörter</option>
                    <option value="regex">RegEx</option>
                    <option value="policy_directive">Richtlinie</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="rule-keywords" className="block text-xs font-medium text-slate-700 mb-1">
                  Schlüsselwörter / Phrasen (kommagetrennt)
                </label>
                <input
                  id="rule-keywords"
                  type="text"
                  value={selectedRule.keywords.join(', ')}
                  onChange={(e) =>
                    updateRule(selectedRule.id, {
                      keywords: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="z. B. rm -rf, passwort, geheim"
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rule-regex" className="block text-xs font-medium text-slate-700 mb-1">
                  JavaScript RegEx-Muster (ohne umschließende /.../)
                </label>
                <input
                  id="rule-regex"
                  type="text"
                  value={selectedRule.regexPattern}
                  onChange={(e) =>
                    updateRule(selectedRule.id, { regexPattern: e.target.value })
                  }
                  placeholder="z. B. \b[A-Z]{2}\d{2}(?:[ ]?\d{4}){3,5}\b"
                  className={`w-full h-9 px-2.5 text-xs font-mono bg-white border rounded-md text-slate-900 focus:outline-none ${
                    regexError
                      ? 'border-red-500 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {regexError && (
                  <p className="mt-1 text-xs text-red-700">{regexError}</p>
                )}
              </div>

              {selectedRule.action === 'redact' && (
                <div>
                  <label htmlFor="rule-replacement" className="block text-xs font-medium text-slate-700 mb-1">
                    Ersetzungstext bei Schwärzung
                  </label>
                  <input
                    id="rule-replacement"
                    type="text"
                    value={selectedRule.replacementText}
                    onChange={(e) =>
                      updateRule(selectedRule.id, { replacementText: e.target.value })
                    }
                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="rule-exceptions" className="block text-xs font-medium text-slate-700 mb-1">
                  Ausnahmen / Allowlist (kommagetrennt)
                </label>
                <input
                  id="rule-exceptions"
                  type="text"
                  value={selectedRule.exceptions.join(', ')}
                  onChange={(e) =>
                    updateRule(selectedRule.id, {
                      exceptions: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="z. B. 127.0.0.1, beispiel@localhost.local"
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="rule-case"
                  type="checkbox"
                  checked={selectedRule.caseSensitive}
                  onChange={(e) =>
                    updateRule(selectedRule.id, { caseSensitive: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                />
                <label htmlFor="rule-case" className="text-xs text-slate-700 cursor-pointer">
                  Groß-/Kleinschreibung beachten
                </label>
              </div>

              <div>
                <label htmlFor="rule-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Beschreibung
                </label>
                <textarea
                  id="rule-desc"
                  rows={2}
                  value={selectedRule.description}
                  onChange={(e) =>
                    updateRule(selectedRule.id, { description: e.target.value })
                  }
                  className="w-full p-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none resize-y"
                />
              </div>

              <div>
                <label htmlFor="rule-rationale" className="block text-xs font-medium text-slate-700 mb-1">
                  Sicherheitsbegründung
                </label>
                <textarea
                  id="rule-rationale"
                  rows={2}
                  value={selectedRule.rationale}
                  onChange={(e) =>
                    updateRule(selectedRule.id, { rationale: e.target.value })
                  }
                  className="w-full p-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none resize-y"
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
