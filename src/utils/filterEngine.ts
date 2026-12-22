import type {
  FilterEvaluationResult,
  PolicyDocument,
  PolicyRule,
  RuleAction,
  RuleMatch,
} from '../types/policy';

const ACTION_PRIORITY: Record<RuleAction, number> = {
  allow: 0,
  warn: 1,
  redact: 2,
  block: 3,
};

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isCoveredByException(
  fullText: string,
  matchStart: number,
  matchEnd: number,
  exceptions: string[],
  caseSensitive: boolean,
): boolean {
  if (!exceptions.length) return false;
  const hay = caseSensitive ? fullText : fullText.toLowerCase();
  const matchedSlice = hay.slice(matchStart, matchEnd);

  for (const rawEx of exceptions) {
    const ex = (caseSensitive ? rawEx : rawEx.toLowerCase()).trim();
    if (!ex) continue;
    if (matchedSlice === ex || matchedSlice.includes(ex)) {
      return true;
    }
    // Check if the match sits inside a longer exception phrase around the match
    const windowStart = Math.max(0, matchStart - ex.length);
    const windowEnd = Math.min(hay.length, matchEnd + ex.length);
    const windowSlice = hay.slice(windowStart, windowEnd);
    const idx = windowSlice.indexOf(ex);
    if (idx !== -1) {
      const exStart = windowStart + idx;
      const exEnd = exStart + ex.length;
      if (matchStart >= exStart && matchEnd <= exEnd) {
        return true;
      }
    }
  }
  return false;
}

export function evaluateLocally(
  inputText: string,
  doc: PolicyDocument | null,
): FilterEvaluationResult {
  const startTime = performance.now();

  if (!doc || !inputText) {
    return {
      decision: 'allow',
      matches: [],
      outputText: inputText,
      evaluatedRuleCount: doc ? doc.rules.filter((r) => r.enabled).length : 0,
      triggeredRuleCount: 0,
      executionMs: Number((performance.now() - startTime).toFixed(2)),
      regexErrors: [],
    };
  }

  const activeRules = doc.rules.filter((r) => r.enabled);
  const matches: RuleMatch[] = [];
  const regexErrors: Array<{ ruleId: string; ruleName: string; error: string }> = [];
  const triggeredRuleIds = new Set<string>();

  for (const rule of activeRules) {
    const flags = rule.caseSensitive ? 'g' : 'gi';
    const ruleMatches: RuleMatch[] = [];

    // 1. Evaluate RegEx pattern if present
    if (rule.regexPattern.trim()) {
      try {
        const re = new RegExp(rule.regexPattern.trim(), flags);
        let m: RegExpExecArray | null;
        let guard = 0;
        while ((m = re.exec(inputText)) !== null && guard < 200) {
          guard++;
          if (m[0].length === 0) {
            re.lastIndex++;
            continue;
          }
          const start = m.index;
          const end = m.index + m[0].length;
          if (!isCoveredByException(inputText, start, end, rule.exceptions, rule.caseSensitive)) {
            ruleMatches.push({
              ruleId: rule.id,
              ruleName: rule.name,
              category: rule.category,
              action: rule.action,
              severity: rule.severity,
              matchedText: m[0],
              startIndex: start,
              endIndex: end,
              reason: `RegEx-Muster: ${rule.regexPattern}`,
            });
          }
        }
      } catch (err) {
        regexErrors.push({
          ruleId: rule.id,
          ruleName: rule.name,
          error: err instanceof Error ? err.message : 'Ungültiger regulärer Ausdruck',
        });
      }
    }

    // 2. Evaluate keyword phrases if present
    if (rule.keywords.length > 0) {
      for (const kw of rule.keywords) {
        const cleaned = kw.trim();
        if (!cleaned) continue;
        const escaped = escapeRegExp(cleaned);
        // Use word boundaries only when keyword starts/ends with word char
        const prefix = /^\w/.test(cleaned) ? '\\b' : '';
        const suffix = /\w$/.test(cleaned) ? '\\b' : '';
        const re = new RegExp(`${prefix}${escaped}${suffix}`, flags);
        let m: RegExpExecArray | null;
        let guard = 0;
        while ((m = re.exec(inputText)) !== null && guard < 200) {
          guard++;
          if (m[0].length === 0) {
            re.lastIndex++;
            continue;
          }
          const start = m.index;
          const end = m.index + m[0].length;
          const alreadyDuplicate = ruleMatches.some(
            (existing) => existing.startIndex === start && existing.endIndex === end,
          );
          if (
            !alreadyDuplicate &&
            !isCoveredByException(inputText, start, end, rule.exceptions, rule.caseSensitive)
          ) {
            ruleMatches.push({
              ruleId: rule.id,
              ruleName: rule.name,
              category: rule.category,
              action: rule.action,
              severity: rule.severity,
              matchedText: m[0],
              startIndex: start,
              endIndex: end,
              reason: `Schlüsselwort: „${cleaned}“`,
            });
          }
        }
      }
    }

    if (ruleMatches.length > 0) {
      triggeredRuleIds.add(rule.id);
      matches.push(...ruleMatches);
    }
  }

  // Sort matches chronologically by position
  matches.sort((a, b) => a.startIndex - b.startIndex || b.endIndex - a.endIndex);

  // Determine overall decision based on enforcement mode
  let decision: RuleAction = 'allow';
  for (const m of matches) {
    let effectiveAction = m.action;
    if (doc.enforcement === 'audit' && (effectiveAction === 'block' || effectiveAction === 'redact')) {
      effectiveAction = 'warn';
    }
    if (ACTION_PRIORITY[effectiveAction] > ACTION_PRIORITY[decision]) {
      decision = effectiveAction;
    }
  }

  // Produce redacted text when redact matches exist (unless audit mode)
  let outputText = inputText;
  if (doc.enforcement !== 'audit') {
    const redactions = matches
      .filter((m) => m.action === 'redact')
      .sort((a, b) => a.startIndex - b.startIndex);

    if (redactions.length > 0) {
      const ruleById = new Map<string, PolicyRule>(activeRules.map((r) => [r.id, r]));
      const nonOverlapping: Array<{ start: number; end: number; replacement: string }> = [];
      let lastEnd = -1;
      for (const r of redactions) {
        if (r.startIndex >= lastEnd) {
          const rule = ruleById.get(r.ruleId);
          nonOverlapping.push({
            start: r.startIndex,
            end: r.endIndex,
            replacement: rule?.replacementText || '[GESCHWÄRZT]',
          });
          lastEnd = r.endIndex;
        }
      }

      let cursor = 0;
      let built = '';
      for (const seg of nonOverlapping) {
        built += inputText.slice(cursor, seg.start) + seg.replacement;
        cursor = seg.end;
      }
      built += inputText.slice(cursor);
      outputText = built;
    }
  }

  return {
    decision,
    matches,
    outputText,
    evaluatedRuleCount: activeRules.length,
    triggeredRuleCount: triggeredRuleIds.size,
    executionMs: Number((performance.now() - startTime).toFixed(2)),
    regexErrors,
  };
}

export function validateRegexPattern(pattern: string, caseSensitive: boolean): string | null {
  if (!pattern.trim()) return null;
  try {
    new RegExp(pattern.trim(), caseSensitive ? 'g' : 'gi');
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Ungültiger regulärer Ausdruck';
  }
}
