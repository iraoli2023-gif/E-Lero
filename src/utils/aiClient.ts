import type {
  AiBackendConfig,
  EnforcementMode,
  PolicyDocument,
  PolicyMode,
  PolicyRule,
  RuleAction,
  RuleSeverity,
} from '../types/policy';

interface GenerateRequest {
  prompt: string;
  mode: PolicyMode;
  targetEnvironment: string;
  enforcement: EnforcementMode;
  currentDocument?: PolicyDocument | null;
  refinementInstruction?: string;
}

const VALID_ACTIONS: RuleAction[] = ['block', 'redact', 'warn', 'allow'];
const VALID_SEVERITIES: RuleSeverity[] = ['critical', 'high', 'medium', 'low'];

function normalizeLocalResponse(
  raw: Record<string, unknown>,
  req: GenerateRequest,
): PolicyDocument {
  const rawRules = Array.isArray(raw.rules) ? raw.rules : [];
  const rules: PolicyRule[] = rawRules.map((item, idx) => {
    const r = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    const action = VALID_ACTIONS.includes(r.action as RuleAction) ? (r.action as RuleAction) : 'warn';
    const severity = VALID_SEVERITIES.includes(r.severity as RuleSeverity)
      ? (r.severity as RuleSeverity)
      : 'medium';
    const regexPattern = typeof r.regexPattern === 'string' ? r.regexPattern.trim() : '';
    const keywords = Array.isArray(r.keywords)
      ? r.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
      : [];
    const exceptions = Array.isArray(r.exceptions)
      ? r.exceptions.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
      : [];

    return {
      id:
        typeof r.id === 'string' && r.id.trim()
          ? r.id.trim()
          : `${req.mode === 'content_filter' ? 'F' : 'R'}-${String(idx + 1).padStart(2, '0')}`,
      name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : `Regel ${idx + 1}`,
      category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : 'Allgemein',
      description: typeof r.description === 'string' ? r.description.trim() : '',
      rationale: typeof r.rationale === 'string' ? r.rationale.trim() : '',
      action,
      severity,
      matchType: regexPattern ? 'regex' : keywords.length > 0 ? 'keywords' : 'policy_directive',
      keywords,
      regexPattern,
      caseSensitive: Boolean(r.caseSensitive),
      replacementText:
        typeof r.replacementText === 'string' && r.replacementText.trim()
          ? r.replacementText.trim()
          : '[GESCHWÄRZT]',
      exceptions,
      enabled: true,
    };
  });

  return {
    id: `doc-${Date.now().toString(36)}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Lokales Regelwerk',
    mode: req.mode,
    targetEnvironment: req.targetEnvironment,
    enforcement: req.enforcement,
    summary: typeof raw.summary === 'string' ? raw.summary.trim() : '',
    scope: typeof raw.scope === 'string' ? raw.scope.trim() : req.targetEnvironment,
    principles: Array.isArray(raw.principles)
      ? raw.principles.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      : [],
    localBoundaries: Array.isArray(raw.localBoundaries)
      ? raw.localBoundaries.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
      : [],
    rules,
    generatedAt: new Date().toISOString(),
  };
}

function extractJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Antwort des lokalen Modells enthielt kein gültiges JSON-Objekt.');
  }
  return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
}

async function generateViaLocalEndpoint(
  req: GenerateRequest,
  backend: AiBackendConfig,
): Promise<PolicyDocument> {
  const base = backend.endpointUrl.replace(/\/+$/, '');
  const systemPrompt =
    'Du bist ein Sicherheitsarchitekt für lokale Anwendungen ohne Datenspeicherung. Antworte ausschließlich mit einem gültigen JSON-Objekt auf Deutsch mit den Feldern: title, summary, scope, principles (string[]), localBoundaries (string[]), rules (Array aus {id, name, category, description, rationale, action: "block"|"redact"|"warn"|"allow", severity: "critical"|"high"|"medium"|"low", matchType: "keywords"|"regex"|"policy_directive", keywords: string[], regexPattern: string, caseSensitive: boolean, replacementText: string, exceptions: string[]}).';

  const userPrompt = req.refinementInstruction && req.currentDocument
    ? `Überarbeite den Entwurf (${req.mode}, Ziel: ${req.targetEnvironment}, Modus: ${req.enforcement}). Änderungswunsch: ${req.refinementInstruction}\n\nEntwurf:\n${JSON.stringify(req.currentDocument)}`
    : `Erstelle ein vollständiges Regelwerk (${req.mode === 'content_filter' ? 'Inhaltsfilter' : 'Sicherheitsrichtlinie'}) für Zielumgebung "${req.targetEnvironment}" mit Durchsetzung "${req.enforcement}". Anforderung: ${req.prompt}`;

  let content = '';
  if (backend.protocol === 'ollama') {
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: backend.modelName,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Lokaler Ollama-Endpunkt antwortete mit Status ${res.status}.`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    content = data.message?.content ?? '';
  } else {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: backend.modelName,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Lokaler Endpunkt antwortete mit Status ${res.status}.`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    content = data.choices?.[0]?.message?.content ?? '';
  }

  const parsed = extractJsonObject(content);
  return normalizeLocalResponse(parsed, req);
}

export async function generatePolicyDocument(
  req: GenerateRequest,
  backend: AiBackendConfig,
): Promise<PolicyDocument> {
  if (backend.mode === 'local_endpoint') {
    return generateViaLocalEndpoint(req, backend);
  }

  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    document?: PolicyDocument;
    error?: string;
  };

  if (!response.ok || !payload.document) {
    throw new Error(
      payload.error || `Anfrage fehlgeschlagen (Status ${response.status}).`,
    );
  }

  return payload.document;
}
