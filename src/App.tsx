import { Download, Menu, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ExportView } from './components/ExportView';
import { GeneratorView } from './components/GeneratorView';
import { RuleEditorView } from './components/RuleEditorView';
import { SandboxView } from './components/SandboxView';
import { Sidebar } from './components/Sidebar';
import { createStarterDocument, SAMPLE_SANDBOX_TEXTS } from './data/presets';
import type {
  AiBackendConfig,
  EnforcementMode,
  PolicyDocument,
  PolicyMode,
  WorkspaceView,
} from './types/policy';
import { generatePolicyDocument } from './utils/aiClient';

const VIEW_LABELS: Record<WorkspaceView, string> = {
  generator: 'Generator',
  editor: 'Regel-Editor',
  sandbox: 'Filter-Prüfstand',
  export: 'Export & Code',
};

export default function App() {
  // Strictly ephemeral RAM state: zero localStorage, zero sessionStorage, zero cookies.
  const [activeView, setActiveView] = useState<WorkspaceView>('generator');
  const [document, setDocument] = useState<PolicyDocument | null>(() =>
    createStarterDocument(),
  );
  const [testInput, setTestInput] = useState<string>(SAMPLE_SANDBOX_TEXTS[0].text);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [backend, setBackend] = useState<AiBackendConfig>({
    mode: 'integrated',
    endpointUrl: 'http://localhost:11434',
    modelName: 'llama3.2',
    protocol: 'ollama',
  });

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((current) => (current === msg ? null : current));
    }, 3200);
  }, []);

  const handleGenerate = async (params: {
    prompt: string;
    mode: PolicyMode;
    targetEnvironment: string;
    enforcement: EnforcementMode;
  }) => {
    setIsGenerating(true);
    setError(null);
    try {
      const nextDoc = await generatePolicyDocument(params, backend);
      setDocument(nextDoc);
      showNotice(
        `Regelwerk „${nextDoc.title}“ mit ${nextDoc.rules.length} Regeln im Arbeitsspeicher erzeugt.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unbekannter Fehler bei der Generierung.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRefine = async (instruction: string) => {
    if (!document) return;
    setIsGenerating(true);
    setError(null);
    try {
      const nextDoc = await generatePolicyDocument(
        {
          prompt: '',
          mode: document.mode,
          targetEnvironment: document.targetEnvironment,
          enforcement: document.enforcement,
          currentDocument: document,
          refinementInstruction: instruction,
        },
        backend,
      );
      setDocument(nextDoc);
      showNotice(`Regelwerk aktualisiert (${nextDoc.rules.length} Regeln im RAM).`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Überarbeitung konnte nicht durchgeführt werden.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleWipeSession = () => {
    setDocument(null);
    setTestInput('');
    setError(null);
    setConfirmWipe(false);
    showNotice('Alle Sitzungsdaten wurden vollständig aus dem Arbeitsspeicher entfernt.');
  };

  const handleCreateBlankDocument = () => {
    setDocument({
      id: `manual-${Date.now().toString(36)}`,
      title: 'Eigenes lokales Regelwerk',
      mode: 'content_filter',
      targetEnvironment: 'Lokale Anwendung',
      enforcement: 'balanced',
      summary: 'Manuell im Arbeitsspeicher erstelltes lokales Regelwerk ohne Datenspeicherung.',
      scope: 'Lokale Verarbeitung',
      principles: ['Keine dauerhafte Speicherung von Eingaben oder Ausgaben.'],
      localBoundaries: ['Rein lokale Ausführung innerhalb der aktiven Sitzung.'],
      rules: [],
      generatedAt: new Date().toISOString(),
    });
    showNotice('Leeres Regelwerk im Arbeitsspeicher angelegt.');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        document={document}
        backend={backend}
        onChangeBackend={setBackend}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1-2 single-line actions on right */}
        <header className="h-14 sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Navigation öffnen"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Brotkrümelpfad" className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-slate-500 whitespace-nowrap shrink-0">
                Regelwerk
              </span>
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-950 truncate">
                {VIEW_LABELS[activeView]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {confirmWipe ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleWipeSession}
                  className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                >
                  RAM jetzt leeren
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Abbrechen
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(true)}
                  disabled={!document && !testInput}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sitzung leeren</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('export')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exportieren</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-6 lg:py-8">
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="mb-6 px-4 py-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md flex items-center justify-between gap-4"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Schließen
              </button>
            </div>
          )}

          {activeView === 'generator' && (
            <GeneratorView
              document={document}
              isGenerating={isGenerating}
              error={error}
              onGenerate={handleGenerate}
              onRefine={handleRefine}
              onNavigate={setActiveView}
              onLoadStarter={() => {
                setDocument(createStarterDocument());
                showNotice('Beispiel-Regelwerk in den Arbeitsspeicher geladen.');
              }}
            />
          )}

          {activeView === 'editor' && (
            <RuleEditorView
              document={document}
              onUpdateDocument={setDocument}
              onCreateBlankDocument={handleCreateBlankDocument}
            />
          )}

          {activeView === 'sandbox' && (
            <SandboxView
              document={document}
              testInput={testInput}
              onChangeTestInput={setTestInput}
              onNavigateGenerator={() => setActiveView('generator')}
              onNotify={showNotice}
            />
          )}

          {activeView === 'export' && (
            <ExportView
              document={document}
              onNavigateGenerator={() => setActiveView('generator')}
              onNotify={showNotice}
            />
          )}
        </main>
      </div>
    </div>
  );
}
