import {
  FileCode2,
  FlaskConical,
  ListChecks,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { AiBackendConfig, PolicyDocument, WorkspaceView } from '../types/policy';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  document: PolicyDocument | null;
  backend: AiBackendConfig;
  onChangeBackend: (next: AiBackendConfig) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof SlidersHorizontal;
}> = [
  { id: 'generator', label: 'Generator', icon: SlidersHorizontal },
  { id: 'editor', label: 'Regel-Editor', icon: ListChecks },
  { id: 'sandbox', label: 'Filter-Prüfstand', icon: FlaskConical },
  { id: 'export', label: 'Export & Code', icon: FileCode2 },
];

export function Sidebar({
  activeView,
  onSelectView,
  document,
  backend,
  onChangeBackend,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const activeRuleCount = document ? document.rules.filter((r) => r.enabled).length : 0;
  const totalRuleCount = document ? document.rules.length : 0;

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand Zone: clean single wordmark, no badges or subtitles */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200 shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Regelwerk
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Navigation schließen"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Arbeitsbereiche" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'editor' && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {activeRuleCount}/{totalRuleCount}
                </span>
              )}
            </button>
          );
        })}

        {/* Active Session Summary (unboxed clean metadata) */}
        <div className="pt-6 mt-6 border-t border-slate-200 px-3 space-y-2.5">
          <p className="text-xs font-semibold text-slate-900">Flüchtige Sitzung</p>
          <dl className="space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center justify-between gap-2">
              <dt>Speicherung</dt>
              <dd className="font-medium text-slate-900">Nur RAM</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Aktive Regeln</dt>
              <dd className="font-mono tabular-nums text-slate-900">
                {activeRuleCount} von {totalRuleCount}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Durchsetzung</dt>
              <dd className="text-slate-900">
                {!document
                  ? 'Keine'
                  : document.enforcement === 'strict'
                    ? 'Strikt'
                    : document.enforcement === 'audit'
                      ? 'Audit'
                      : 'Ausgewogen'}
              </dd>
            </div>
          </dl>
        </div>

        {/* AI Backend Switcher */}
        <div className="pt-6 mt-6 border-t border-slate-200 px-3 space-y-3">
          <p className="text-xs font-semibold text-slate-900">KI-Verbindung</p>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="KI-Verbindung wählen">
            <button
              type="button"
              onClick={() => onChangeBackend({ ...backend, mode: 'integrated' })}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
                backend.mode === 'integrated'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Zustandslos
            </button>
            <button
              type="button"
              onClick={() => onChangeBackend({ ...backend, mode: 'local_endpoint' })}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
                backend.mode === 'local_endpoint'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lokal (URL)
            </button>
          </div>

          {backend.mode === 'integrated' ? (
            <p className="text-xs leading-relaxed text-slate-500">
              Anfragen werden ohne Protokollierung und ohne Datenspeicherung verarbeitet.
            </p>
          ) : (
            <div className="space-y-2.5 pt-1">
              <div>
                <label htmlFor="local-protocol" className="block text-xs text-slate-600 mb-1">
                  Schnittstelle
                </label>
                <select
                  id="local-protocol"
                  value={backend.protocol}
                  onChange={(e) =>
                    onChangeBackend({
                      ...backend,
                      protocol: e.target.value as 'ollama' | 'openai_compat',
                      endpointUrl:
                        e.target.value === 'ollama'
                          ? 'http://localhost:11434'
                          : 'http://localhost:1234/v1',
                    })
                  }
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="ollama">Ollama (/api/chat)</option>
                  <option value="openai_compat">OpenAI-kompatibel (LM Studio)</option>
                </select>
              </div>
              <div>
                <label htmlFor="local-url" className="block text-xs text-slate-600 mb-1">
                  Lokale Adresse
                </label>
                <input
                  id="local-url"
                  type="url"
                  value={backend.endpointUrl}
                  onChange={(e) =>
                    onChangeBackend({ ...backend, endpointUrl: e.target.value })
                  }
                  placeholder="http://localhost:11434"
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="local-model" className="block text-xs text-slate-600 mb-1">
                  Modellname
                </label>
                <input
                  id="local-model"
                  type="text"
                  value={backend.modelName}
                  onChange={(e) =>
                    onChangeBackend({ ...backend, modelName: e.target.value })
                  }
                  placeholder="llama3.2"
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Quiet privacy footer */}
      <div className="px-5 py-3.5 border-t border-slate-200 text-xs text-slate-500 shrink-0">
        Kein LocalStorage · Keine Cookies · Daten verfallen beim Schließen
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
