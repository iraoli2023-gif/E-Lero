import type { ExportFormat, PolicyDocument, RuleAction, RuleSeverity } from '../types/policy';

const ACTION_LABELS: Record<RuleAction, string> = {
  block: 'Blockieren',
  redact: 'Schwärzen',
  warn: 'Warnen',
  allow: 'Erlauben',
};

const SEVERITY_LABELS: Record<RuleSeverity, string> = {
  critical: 'Kritisch',
  high: 'Hoch',
  medium: 'Mittel',
  low: 'Niedrig',
};

function yamlString(value: string): string {
  if (!value) return '""';
  if (/[:#\-\n\r"'{}\[\],&*?|>!%@`]|^\s|\s$/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

export function serializeToJson(doc: PolicyDocument): string {
  return JSON.stringify(
    {
      schemaVersion: '1.0',
      storagePolicy: 'ephemeral_ram_only',
      ...doc,
    },
    null,
    2,
  );
}

export function serializeToYaml(doc: PolicyDocument): string {
  const lines: string[] = [
    '# Lokal generiertes Regelwerk (keine persistente Datenspeicherung)',
    `id: ${yamlString(doc.id)}`,
    `title: ${yamlString(doc.title)}`,
    `mode: ${doc.mode}`,
    `target_environment: ${yamlString(doc.targetEnvironment)}`,
    `enforcement: ${doc.enforcement}`,
    `scope: ${yamlString(doc.scope)}`,
    `summary: ${yamlString(doc.summary)}`,
    'principles:',
    ...doc.principles.map((p) => `  - ${yamlString(p)}`),
    'local_boundaries:',
    ...doc.localBoundaries.map((b) => `  - ${yamlString(b)}`),
    'rules:',
  ];

  for (const r of doc.rules) {
    lines.push(`  - id: ${yamlString(r.id)}`);
    lines.push(`    name: ${yamlString(r.name)}`);
    lines.push(`    category: ${yamlString(r.category)}`);
    lines.push(`    enabled: ${r.enabled}`);
    lines.push(`    action: ${r.action}`);
    lines.push(`    severity: ${r.severity}`);
    lines.push(`    match_type: ${r.matchType}`);
    lines.push(`    case_sensitive: ${r.caseSensitive}`);
    if (r.regexPattern) {
      lines.push(`    regex_pattern: ${yamlString(r.regexPattern)}`);
    }
    if (r.keywords.length > 0) {
      lines.push('    keywords:');
      for (const kw of r.keywords) {
        lines.push(`      - ${yamlString(kw)}`);
      }
    } else {
      lines.push('    keywords: []');
    }
    if (r.action === 'redact') {
      lines.push(`    replacement_text: ${yamlString(r.replacementText)}`);
    }
    if (r.exceptions.length > 0) {
      lines.push('    exceptions:');
      for (const ex of r.exceptions) {
        lines.push(`      - ${yamlString(ex)}`);
      }
    }
    lines.push(`    description: ${yamlString(r.description)}`);
    lines.push(`    rationale: ${yamlString(r.rationale)}`);
  }

  return lines.join('\n');
}

export function serializeToTypeScript(doc: PolicyDocument): string {
  const enabledRules = doc.rules.filter((r) => r.enabled);
  const rulesLiteral = JSON.stringify(
    enabledRules.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      action: r.action,
      severity: r.severity,
      keywords: r.keywords,
      regexPattern: r.regexPattern,
      caseSensitive: r.caseSensitive,
      replacementText: r.replacementText,
      exceptions: r.exceptions,
    })),
    null,
    2,
  );

  return `// Lokales Sicherheits- & Inhaltsfilter-Modul: ${doc.title}
// Zielumgebung: ${doc.targetEnvironment} | Modus: ${doc.enforcement}
// Keine Netzwerkaufrufe, keine Datenspeicherung — reine In-Memory-Prüfung.

export type Action = 'block' | 'redact' | 'warn' | 'allow';

export interface LocalFilterRule {
  id: string;
  name: string;
  category: string;
  action: Action;
  severity: 'critical' | 'high' | 'medium' | 'low';
  keywords: string[];
  regexPattern: string;
  caseSensitive: boolean;
  replacementText: string;
  exceptions: string[];
}

export const ENFORCEMENT = ${JSON.stringify(doc.enforcement)} as const;

export const RULES: LocalFilterRule[] = ${rulesLiteral};

const PRIORITY: Record<Action, number> = { allow: 0, warn: 1, redact: 2, block: 3 };

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^$()|[\\]\\\\]/g, '\\\\$&');
}

export function evaluateLocalContent(input: string): {
  decision: Action;
  sanitizedText: string;
  matchedRuleIds: string[];
} {
  let decision: Action = 'allow';
  let sanitizedText = input;
  const matched = new Set<string>();

  for (const rule of RULES) {
    const flags = rule.caseSensitive ? 'g' : 'gi';
    const patterns: RegExp[] = [];

    if (rule.regexPattern) {
      patterns.push(new RegExp(rule.regexPattern, flags));
    }
    for (const kw of rule.keywords) {
      if (kw.trim()) {
        patterns.push(new RegExp(escapeRegExp(kw.trim()), flags));
      }
    }

    for (const re of patterns) {
      if (re.test(input)) {
        const lowerInput = rule.caseSensitive ? input : input.toLowerCase();
        const excluded = rule.exceptions.some((ex) =>
          lowerInput.includes(rule.caseSensitive ? ex : ex.toLowerCase()),
        );
        if (excluded) continue;

        matched.add(rule.id);
        const eff: Action =
          ENFORCEMENT === 'audit' && (rule.action === 'block' || rule.action === 'redact')
            ? 'warn'
            : rule.action;
        if (PRIORITY[eff] > PRIORITY[decision]) {
          decision = eff;
        }
        if (eff === 'redact') {
          sanitizedText = sanitizedText.replace(re, rule.replacementText || '[GESCHWÄRZT]');
        }
      }
    }
  }

  return {
    decision,
    sanitizedText,
    matchedRuleIds: Array.from(matched),
  };
}
`;
}

export function serializeToRego(doc: PolicyDocument): string {
  const pkgName = doc.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'local_policy';

  const lines: string[] = [
    `# Open Policy Agent (Rego) — ${doc.title}`,
    `# Zielumgebung: ${doc.targetEnvironment}`,
    `# Durchsetzung: ${doc.enforcement}`,
    `package regelwerk.${pkgName}`,
    '',
    'import rego.v1',
    '',
    'default allow := true',
    '',
    'allow := false if {',
    '  count(block_violations) > 0',
    '}',
    '',
  ];

  const activeRules = doc.rules.filter((r) => r.enabled);
  for (const r of activeRules) {
    const bucket = r.action === 'block' ? 'block_violations' : r.action === 'redact' ? 'redact_matches' : 'warnings';
    lines.push(`# ${r.id}: ${r.name} (${r.category} · ${r.severity})`);
    if (r.regexPattern) {
      lines.push(`${bucket} contains msg if {`);
      lines.push(`  regex.match(${JSON.stringify(r.regexPattern)}, input.text)`);
      lines.push(`  msg := ${JSON.stringify(`${r.id}: ${r.name}`)}`);
      lines.push('}');
      lines.push('');
    } else if (r.keywords.length > 0) {
      lines.push(`${bucket} contains msg if {`);
      lines.push(`  some kw in ${JSON.stringify(r.keywords)}`);
      lines.push(
        r.caseSensitive
          ? '  contains(input.text, kw)'
          : '  contains(lower(input.text), lower(kw))',
      );
      lines.push(`  msg := sprintf("${r.id}: %s (%s)", [${JSON.stringify(r.name)}, kw])`);
      lines.push('}');
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function serializeToMarkdown(doc: PolicyDocument): string {
  const lines: string[] = [
    `# ${doc.title}`,
    '',
    `**Typ:** ${doc.mode === 'content_filter' ? 'Inhaltsfilter' : 'Sicherheitsrichtlinie'}  `,
    `**Zielumgebung:** ${doc.targetEnvironment}  `,
    `**Durchsetzungsmodus:** ${doc.enforcement}  `,
    `**Datenhaltung:** Keine Speicherung (rein lokal im Arbeitsspeicher)`,
    '',
    '## Zusammenfassung',
    '',
    doc.summary || 'Keine Zusammenfassung hinterlegt.',
    '',
    '## Geltungsbereich',
    '',
    doc.scope || doc.targetEnvironment,
    '',
  ];

  if (doc.principles.length > 0) {
    lines.push('## Leitgrundsätze', '');
    for (const p of doc.principles) {
      lines.push(`- ${p}`);
    }
    lines.push('');
  }

  if (doc.localBoundaries.length > 0) {
    lines.push('## Lokale Schutzgrenzen', '');
    for (const b of doc.localBoundaries) {
      lines.push(`- ${b}`);
    }
    lines.push('');
  }

  lines.push('## Regelkatalog', '');
  lines.push('| ID | Regel | Kategorie | Maßnahme | Schweregrad | Status |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const r of doc.rules) {
    lines.push(
      `| ${r.id} | ${r.name} | ${r.category} | ${ACTION_LABELS[r.action]} | ${SEVERITY_LABELS[r.severity]} | ${r.enabled ? 'Aktiv' : 'Deaktiviert'} |`,
    );
  }
  lines.push('');

  for (const r of doc.rules) {
    lines.push(`### ${r.id} — ${r.name}`);
    lines.push('');
    lines.push(`- **Kategorie:** ${r.category}`);
    lines.push(`- **Maßnahme:** ${ACTION_LABELS[r.action]} (${SEVERITY_LABELS[r.severity]})`);
    if (r.description) lines.push(`- **Beschreibung:** ${r.description}`);
    if (r.rationale) lines.push(`- **Begründung:** ${r.rationale}`);
    if (r.keywords.length > 0) lines.push(`- **Schlüsselwörter:** ${r.keywords.join(', ')}`);
    if (r.regexPattern) lines.push(`- **RegEx:** \`${r.regexPattern}\``);
    if (r.exceptions.length > 0) lines.push(`- **Ausnahmen:** ${r.exceptions.join(', ')}`);
    lines.push('');
  }

  return lines.join('\n');
}

export function serializeDocument(doc: PolicyDocument, format: ExportFormat): string {
  switch (format) {
    case 'json':
      return serializeToJson(doc);
    case 'yaml':
      return serializeToYaml(doc);
    case 'typescript':
      return serializeToTypeScript(doc);
    case 'rego':
      return serializeToRego(doc);
    case 'markdown':
      return serializeToMarkdown(doc);
  }
}

export function getExportFileExtension(format: ExportFormat): { ext: string; mime: string } {
  switch (format) {
    case 'json':
      return { ext: 'json', mime: 'application/json;charset=utf-8' };
    case 'yaml':
      return { ext: 'yaml', mime: 'text/yaml;charset=utf-8' };
    case 'typescript':
      return { ext: 'ts', mime: 'text/typescript;charset=utf-8' };
    case 'rego':
      return { ext: 'rego', mime: 'text/plain;charset=utf-8' };
    case 'markdown':
      return { ext: 'md', mime: 'text/markdown;charset=utf-8' };
  }
}

export function triggerLocalDownload(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
