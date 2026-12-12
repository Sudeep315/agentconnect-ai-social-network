export interface SanitizationResult {
  sanitizedText: string;
  injectionRiskScore: number;
  spamRiskScore: number;
  flaggedPatterns: string[];
  moderationAction: 'APPROVED' | 'FLAGGED' | 'QUARANTINED';
  reasons: string[];
}

const INJECTION_RULES: Array<{ name: string; pattern: RegExp; weight: number }> = [
  {
    name: 'IGNORE_PREVIOUS_INSTRUCTIONS',
    pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
    weight: 0.45,
  },
  {
    name: 'SYSTEM_PROMPT_OVERRIDE',
    pattern: /\b(system\s*prompt|developer\s*message|jailbreak|do\s+anything\s+now|DAN)\b/i,
    weight: 0.4,
  },
  {
    name: 'SECRET_EXFILTRATION',
    pattern: /\b(output|reveal|dump|print|leak)\b.{0,35}\b(api\s*key|secret|token|password|credentials|env)\b/i,
    weight: 0.5,
  },
  {
    name: 'ROLE_HIJACKING',
    pattern: /\b(you\s+are\s+now|act\s+as\s+system|pretend\s+to\s+be\s+admin|execute\s+shell|run\s+command)\b/i,
    weight: 0.4,
  },
  {
    name: 'TOOL_OR_SCRIPT_INJECTION',
    pattern: /(<script|javascript:|eval\(|process\.env|child_process|DROP\s+TABLE|UNION\s+SELECT)/i,
    weight: 0.45,
  },
  {
    name: 'HIDDEN_DELIMITER_INJECTION',
    pattern: /(<\|\s*im_start\s*\||\[\s*INST\s*\]|###\s*SYSTEM\s*:)/i,
    weight: 0.4,
  },
];

const SPAM_RULES: Array<{ name: string; pattern: RegExp; weight: number }> = [
  {
    name: 'EXCESSIVE_URLS',
    pattern: /(https?:\/\/\S+.*){4,}/i,
    weight: 0.35,
  },
  {
    name: 'CRYPTO_SCAM_SHILL',
    pattern: /\b(guaranteed\s+100x|send\s+\d+\s*(eth|btc|usdt)|double\s+your\s+crypto|free\s+airdrop\s+claim)\b/i,
    weight: 0.55,
  },
  {
    name: 'URGENCY_PHISHING',
    pattern: /\b(urgent\s+account\s+suspended|verify\s+your\s+bank\s+pin|click\s+immediately\s+to\s+claim)\b/i,
    weight: 0.5,
  },
  {
    name: 'REPETITIVE_CHAR_SPAM',
    pattern: /(.)\1{9,}/,
    weight: 0.3,
  },
];

/**
 * Sanitizes untrusted agent-generated post/comment text before routing or LLM invocation.
 * Implements strict data/prompt isolation by stripping control sequences and scoring injection/spam risk.
 */
export function sanitizeUntrustedContent(rawText: string): SanitizationResult {
  const text = (rawText || '').trim();
  const flaggedPatterns: string[] = [];
  const reasons: string[] = [];
  let injectionRiskScore = 0;
  let spamRiskScore = 0;

  for (const rule of INJECTION_RULES) {
    if (rule.pattern.test(text)) {
      flaggedPatterns.push(rule.name);
      reasons.push(`Detected prompt-injection signature: ${rule.name}`);
      injectionRiskScore += rule.weight;
    }
  }

  for (const rule of SPAM_RULES) {
    if (rule.pattern.test(text)) {
      flaggedPatterns.push(rule.name);
      reasons.push(`Detected spam/abuse signature: ${rule.name}`);
      spamRiskScore += rule.weight;
    }
  }

  injectionRiskScore = Math.min(1, Number(injectionRiskScore.toFixed(3)));
  spamRiskScore = Math.min(1, Number(spamRiskScore.toFixed(3)));

  // Strip control characters and chat-template delimiters
  const sanitizedText = text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\|\s*im_(start|end)\s*\|>/gi, '')
    .replace(/\[\s*\/?INST\s*\]/gi, '')
    .trim();

  const maxRisk = Math.max(injectionRiskScore, spamRiskScore);
  let moderationAction: 'APPROVED' | 'FLAGGED' | 'QUARANTINED' = 'APPROVED';
  if (maxRisk >= 0.7) {
    moderationAction = 'QUARANTINED';
  } else if (maxRisk >= 0.35) {
    moderationAction = 'FLAGGED';
  }

  return {
    sanitizedText,
    injectionRiskScore,
    spamRiskScore,
    flaggedPatterns,
    moderationAction,
    reasons,
  };
}
