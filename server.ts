import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const app = express();

// Strict stateless operation: no request body logging, no disk persistence, no cookies.
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Prevent caching of any API response in browsers or proxies
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

const policyResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Prägnanter deutscher Titel der Sicherheitsrichtlinie oder des Inhaltsfilters.',
    },
    summary: {
      type: Type.STRING,
      description: 'Kurze fachliche Zusammenfassung (2-3 Sätze) auf Deutsch.',
    },
    scope: {
      type: Type.STRING,
      description: 'Geltungsbereich innerhalb der lokalen Anwendung auf Deutsch.',
    },
    principles: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 bis 5 leitende Sicherheits- oder Filtergrundsätze auf Deutsch.',
    },
    localBoundaries: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 bis 4 konkrete lokale Schutzgrenzen (z. B. kein Netzabfluss, keine Datenspeicherung, lokale Prozessisolation).',
    },
    rules: {
      type: Type.ARRAY,
      description: '6 bis 10 präzise, sofort ausführbare Regeln mit eindeutigen IDs, Kategorien, Schlüsselwörtern und optionalen gültigen JavaScript-RegEx-Mustern.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            description: 'Kurze Regel-ID wie R-01, R-02 oder F-01.',
          },
          name: {
            type: Type.STRING,
            description: 'Klarer deutscher Name der Regel.',
          },
          category: {
            type: Type.STRING,
            description: 'Fachliche Kategorie (z. B. Datenschutz, Systemzugriff, Prompt-Schutz, Inhaltsmoderation, Geheimnisse).',
          },
          description: {
            type: Type.STRING,
            description: 'Präzise Beschreibung was die Regel prüft oder durchsetzt.',
          },
          rationale: {
            type: Type.STRING,
            description: 'Kurze Begründung warum diese Regel für die lokale Anwendung wichtig ist.',
          },
          action: {
            type: Type.STRING,
            description: 'Genau einer der Werte: block, redact, warn, allow.',
          },
          severity: {
            type: Type.STRING,
            description: 'Genau einer der Werte: critical, high, medium, low.',
          },
          matchType: {
            type: Type.STRING,
            description: 'Genau einer der Werte: keywords, regex, policy_directive.',
          },
          keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Liste relevanter Suchbegriffe oder Phrasen (bei matchType keywords oder zusätzlich zu regex).',
          },
          regexPattern: {
            type: Type.STRING,
            description: 'Gültiges JavaScript-RegEx-Muster ohne umschließende Schrägstriche (oder leerer String falls nicht benötigt).',
          },
          caseSensitive: {
            type: Type.BOOLEAN,
            description: 'Ob Groß-/Kleinschreibung berücksichtigt wird.',
          },
          replacementText: {
            type: Type.STRING,
            description: 'Ersetzungstext bei action redact, z. B. [GESCHWÄRZT: DATEN].',
          },
          exceptions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Optionale Ausnahmebegriffe (Allowlist), bei denen die Regel nicht auslösen soll.',
          },
        },
        required: [
          'id',
          'name',
          'category',
          'description',
          'rationale',
          'action',
          'severity',
          'matchType',
          'keywords',
          'regexPattern',
          'caseSensitive',
          'replacementText',
          'exceptions',
        ],
      },
    },
  },
  required: ['title', 'summary', 'scope', 'principles', 'localBoundaries', 'rules'],
};

interface GeneratePayload {
  prompt?: string;
  mode?: 'security_policy' | 'content_filter';
  targetEnvironment?: string;
  enforcement?: 'strict' | 'balanced' | 'audit';
  currentDocument?: unknown;
  refinementInstruction?: string;
}

const VALID_ACTIONS = new Set(['block', 'redact', 'warn', 'allow']);
const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const VALID_MATCH_TYPES = new Set(['keywords', 'regex', 'policy_directive']);

function sanitizePolicyOutput(raw: Record<string, unknown>, mode: 'security_policy' | 'content_filter', targetEnvironment: string, enforcement: 'strict' | 'balanced' | 'audit') {
  const rawRules = Array.isArray(raw.rules) ? raw.rules : [];
  const rules = rawRules.map((item, idx) => {
    const r = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    const action = typeof r.action === 'string' && VALID_ACTIONS.has(r.action) ? r.action : 'warn';
    const severity = typeof r.severity === 'string' && VALID_SEVERITIES.has(r.severity) ? r.severity : 'medium';
    const matchType = typeof r.matchType === 'string' && VALID_MATCH_TYPES.has(r.matchType) ? r.matchType : 'keywords';

    let regexPattern = typeof r.regexPattern === 'string' ? r.regexPattern.trim() : '';
    if (regexPattern) {
      try {
        new RegExp(regexPattern, r.caseSensitive ? 'g' : 'gi');
      } catch {
        regexPattern = '';
      }
    }

    const keywords = Array.isArray(r.keywords)
      ? r.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).map((k) => k.trim())
      : [];

    const exceptions = Array.isArray(r.exceptions)
      ? r.exceptions.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).map((k) => k.trim())
      : [];

    return {
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `${mode === 'content_filter' ? 'F' : 'R'}-${String(idx + 1).padStart(2, '0')}`,
      name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : `Regel ${idx + 1}`,
      category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : 'Allgemein',
      description: typeof r.description === 'string' ? r.description.trim() : '',
      rationale: typeof r.rationale === 'string' ? r.rationale.trim() : '',
      action,
      severity,
      matchType: regexPattern ? (matchType === 'policy_directive' ? 'regex' : matchType) : (keywords.length > 0 ? 'keywords' : matchType),
      keywords,
      regexPattern,
      caseSensitive: Boolean(r.caseSensitive),
      replacementText: typeof r.replacementText === 'string' && r.replacementText.trim() ? r.replacementText.trim() : '[GESCHWÄRZT]',
      exceptions,
      enabled: true,
    };
  });

  return {
    id: `doc-${Date.now().toString(36)}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Lokales Regelwerk',
    mode,
    targetEnvironment,
    enforcement,
    summary: typeof raw.summary === 'string' ? raw.summary.trim() : '',
    scope: typeof raw.scope === 'string' ? raw.scope.trim() : targetEnvironment,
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

app.post('/api/generate', async (req: Request, res: Response) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'Kein API-Schlüssel für die integrierte KI konfiguriert. Hinterlegen Sie GEMINI_API_KEY in den Einstellungen oder wechseln Sie links auf einen lokalen Modell-Endpunkt.',
    });
    return;
  }

  const body = (req.body ?? {}) as GeneratePayload;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const refinementInstruction = typeof body.refinementInstruction === 'string' ? body.refinementInstruction.trim() : '';

  if (!prompt && !refinementInstruction) {
    res.status(400).json({ error: 'Bitte geben Sie eine Beschreibung oder Änderungsanweisung ein.' });
    return;
  }

  const mode = body.mode === 'content_filter' ? 'content_filter' : 'security_policy';
  const targetEnvironment = typeof body.targetEnvironment === 'string' && body.targetEnvironment.trim()
    ? body.targetEnvironment.trim()
    : 'Lokale Desktop-Anwendung';
  const enforcement = body.enforcement === 'strict' || body.enforcement === 'audit' ? body.enforcement : 'balanced';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const modeLabel = mode === 'content_filter' ? 'Inhaltsfilter (Content Filter)' : 'Sicherheitsrichtlinie (Security Policy)';
  const enforcementLabel =
    enforcement === 'strict'
      ? 'Strikt (sofortiges Blockieren oder Schwärzen bei Treffern)'
      : enforcement === 'audit'
        ? 'Audit-Modus (überwiegend Warnen und Prüfen ohne harte Sperren)'
        : 'Ausgewogen (kritische Risiken blockieren/schwärzen, mittlere warnen)';

  const systemInstruction = [
    'Du bist ein präziser Sicherheitsarchitekt für lokale, datensparsame Softwareanwendungen.',
    'Erstelle vollständig maßgeschneiderte, praxisnahe Sicherheitsrichtlinien und ausführbare Inhaltsfilter auf Deutsch.',
    'Die Regeln sind ausschließlich für lokale Anwendungen gedacht, die keine Nutzerdaten dauerhaft speichern.',
    'Liefere konkrete, testbare Regeln: Verwende für Inhaltsfilter und technische Prüfregeln echte Schlüsselwörter und gültige JavaScript-kompatible RegEx-Muster (ohne umschließende /.../-Delimitierungen und ohne Backtracking-Fallen).',
    'Erfinde keine erfundenen Kennzahlen oder Bewertungsscores. Bleibe sachlich, klar und technisch exakt.',
  ].join(' ');

  let userContent = '';
  if (refinementInstruction && body.currentDocument) {
    userContent = [
      `Aufgabe: Überarbeite den folgenden bestehenden Entwurf für einen ${modeLabel}.`,
      `Zielumgebung: ${targetEnvironment}`,
      `Durchsetzungsgrad: ${enforcementLabel}`,
      `Änderungswunsch des Nutzers: ${refinementInstruction}`,
      `Bestehender Entwurf (JSON): ${JSON.stringify(body.currentDocument)}`,
      'Gib den vollständig aktualisierten Entwurf gemäß dem JSON-Schema zurück.',
    ].join('\n\n');
  } else {
    userContent = [
      `Erstelle ein vollständiges Regelwerk vom Typ: ${modeLabel}.`,
      `Zielumgebung: ${targetEnvironment}`,
      `Durchsetzungsgrad: ${enforcementLabel}`,
      `Anforderung des Nutzers: ${prompt}`,
      'Berücksichtige sowohl präventive Richtlinien als auch konkrete, lokal im Filter-Prüfstand testbare Muster (Schlüsselwörter und/oder gültige JavaScript-RegEx-Muster).',
    ].join('\n\n');
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userContent,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: policyResponseSchema,
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Das KI-Modell hat eine leere Antwort zurückgegeben.' });
      return;
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const sanitized = sanitizePolicyOutput(parsed, mode, targetEnvironment, enforcement);
    res.json({ document: sanitized });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter Fehler bei der KI-Generierung.';
    const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : message.includes('403') || message.includes('API_KEY')
        ? 403
        : 500;
    res.status(status).json({
      error: `Generierung fehlgeschlagen: ${message}`,
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Regelwerk server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
