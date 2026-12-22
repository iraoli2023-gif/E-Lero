export type PolicyMode = 'security_policy' | 'content_filter';

export type EnforcementMode = 'strict' | 'balanced' | 'audit';

export type RuleAction = 'block' | 'redact' | 'warn' | 'allow';

export type RuleSeverity = 'critical' | 'high' | 'medium' | 'low';

export type MatchType = 'keywords' | 'regex' | 'policy_directive';

export interface PolicyRule {
  id: string;
  name: string;
  category: string;
  description: string;
  rationale: string;
  action: RuleAction;
  severity: RuleSeverity;
  matchType: MatchType;
  keywords: string[];
  regexPattern: string;
  caseSensitive: boolean;
  replacementText: string;
  exceptions: string[];
  enabled: boolean;
}

export interface PolicyDocument {
  id: string;
  title: string;
  mode: PolicyMode;
  targetEnvironment: string;
  enforcement: EnforcementMode;
  summary: string;
  scope: string;
  principles: string[];
  localBoundaries: string[];
  rules: PolicyRule[];
  generatedAt: string;
}

export interface RuleMatch {
  ruleId: string;
  ruleName: string;
  category: string;
  action: RuleAction;
  severity: RuleSeverity;
  matchedText: string;
  startIndex: number;
  endIndex: number;
  reason: string;
}

export interface FilterEvaluationResult {
  decision: RuleAction;
  matches: RuleMatch[];
  outputText: string;
  evaluatedRuleCount: number;
  triggeredRuleCount: number;
  executionMs: number;
  regexErrors: Array<{ ruleId: string; ruleName: string; error: string }>;
}

export type AiBackendMode = 'integrated' | 'local_endpoint';

export interface AiBackendConfig {
  mode: AiBackendMode;
  endpointUrl: string;
  modelName: string;
  protocol: 'ollama' | 'openai_compat';
}

export type ExportFormat = 'json' | 'yaml' | 'typescript' | 'rego' | 'markdown';

export type WorkspaceView = 'generator' | 'editor' | 'sandbox' | 'export';
