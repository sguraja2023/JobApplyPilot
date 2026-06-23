import type { Confidence } from "@prisma/client";

import type { DefaultAnswers, UserProfile } from "@backend/config/profile";
import type { DetectedControl } from "@automation/core/form-detector";

export type MappedAnswer = {
  answer?: string;
  confidence: Confidence;
  source: string;
  requiresReview: boolean;
  isSensitive: boolean;
};

const sensitivePatterns = [
  /\bsponsor(ship)?\b/i,
  /\bvisa\b/i,
  /\bauthorized to work\b/i,
  /\bwork authorization\b/i,
  /\bcitizen(ship)?\b/i,
  /\bimmigration\b/i,
  /\bdisabilit(y|ies)\b/i,
  /\bveteran\b/i,
  /\bgender\b/i,
  /\brace\b/i,
  /\bethnic/i,
  /\bsexual orientation\b/i,
  /\bpronoun/i,
  /\bcriminal\b/i,
  /\bbackground check\b/i
];

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function plainEmail(value: string) {
  return (
    value.match(/mailto:([^)\s]+)/i)?.[1] ??
    value.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0] ??
    value
  );
}

function findExplicitAnswer(label: string, answers: Record<string, string | undefined>) {
  const normalizedLabel = normalize(label);
  for (const [key, value] of Object.entries(answers)) {
    if (!value) continue;
    const normalizedKey = normalize(key);
    if (normalizedKey === normalizedLabel || normalizedLabel.includes(normalizedKey)) {
      return value;
    }
  }
  return undefined;
}

function isSensitiveLabel(label: string) {
  return sensitivePatterns.some((pattern) => pattern.test(label));
}

function directProfileAnswer(label: string, profile: UserProfile) {
  const normalized = normalize(label);
  const direct: Array<[RegExp, string]> = [
    [/\bfirst name\b/, profile.fullName.split(/\s+/)[0] ?? ""],
    [/\blast name\b/, profile.fullName.split(/\s+/).slice(-1)[0] ?? ""],
    [/\b(full )?name\b/, profile.fullName],
    [/\bemail\b/, plainEmail(profile.email)],
    [/\b(phone|mobile|telephone)\b/, profile.phone],
    [/\b(location|city|address)\b/, profile.location],
    [/\blinkedin\b/, profile.linkedin],
    [/\bgithub\b/, profile.github],
    [/\b(portfolio|website)\b/, profile.portfolio],
    [/\bexpected salary\b/, profile.expectedSalary],
    [/\bnotice period\b/, profile.noticePeriod],
    [/\breferral|source\b/, profile.referralSource]
  ];

  return direct.find(([pattern, value]) => value && pattern.test(normalized))?.[1];
}

function sensitiveProfileAnswer(label: string, profile: UserProfile, defaultAnswers: DefaultAnswers) {
  return (
    findExplicitAnswer(label, defaultAnswers.sensitiveAnswers) ??
    findExplicitAnswer(label, profile.workAuthorization) ??
    findExplicitAnswer(label, profile.sponsorship) ??
    findExplicitAnswer(label, profile.demographicAnswerPreferences) ??
    findExplicitAnswer(label, profile.veteranAnswerPreferences) ??
    findExplicitAnswer(label, profile.disabilityAnswerPreferences)
  );
}

export function mapFieldToAnswer(
  control: DetectedControl,
  profile: UserProfile,
  defaultAnswers: DefaultAnswers
): MappedAnswer {
  const label = control.label || control.selector;
  const sensitive = isSensitiveLabel(label);

  if (control.controlType === "file") {
    return {
      confidence: "LOW",
      source: "file-upload-handler",
      requiresReview: true,
      isSensitive: sensitive
    };
  }

  if (sensitive) {
    const explicit = sensitiveProfileAnswer(label, profile, defaultAnswers);
    return explicit
      ? {
          answer: explicit,
          confidence: "HIGH",
          source: "explicit-sensitive-default",
          requiresReview: false,
          isSensitive: true
        }
      : {
          confidence: "SENSITIVE",
          source: "sensitive-question",
          requiresReview: true,
          isSensitive: true
        };
  }

  const explicitDefault = findExplicitAnswer(label, defaultAnswers.answers);
  if (explicitDefault) {
    return {
      answer: explicitDefault,
      confidence: "HIGH",
      source: "default-answers",
      requiresReview: false,
      isSensitive: false
    };
  }

  const profileAnswer = directProfileAnswer(label, profile);
  if (profileAnswer) {
    return {
      answer: profileAnswer,
      confidence: "HIGH",
      source: "user-profile",
      requiresReview: false,
      isSensitive: false
    };
  }

  const normalized = normalize(label);
  if (/\bwhy.*(interested|join|company)\b/.test(normalized) && profile.defaultWhyInterested) {
    return {
      answer: profile.defaultWhyInterested,
      confidence: "MEDIUM",
      source: "user-profile.defaultWhyInterested",
      requiresReview: true,
      isSensitive: false
    };
  }

  if (/\bwhy.*(fit|you|qualified)\b/.test(normalized) && profile.defaultWhyFit) {
    return {
      answer: profile.defaultWhyFit,
      confidence: "MEDIUM",
      source: "user-profile.defaultWhyFit",
      requiresReview: true,
      isSensitive: false
    };
  }

  return {
    confidence: "LOW",
    source: "no-confident-match",
    requiresReview: true,
    isSensitive: false
  };
}
