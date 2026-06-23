export type ATSPlatform =
  | "Greenhouse"
  | "Lever"
  | "Workday"
  | "Oracle Cloud HCM"
  | "SmartRecruiters"
  | "iCIMS"
  | "Taleo"
  | "ADP"
  | "Jobvite"
  | "Custom";

type PlatformSignature = {
  platform: ATSPlatform;
  hostPatterns: RegExp[];
  urlPatterns: RegExp[];
};

export const platformSignatures: PlatformSignature[] = [
  {
    platform: "Greenhouse",
    hostPatterns: [/greenhouse\.io$/i, /boards\.greenhouse\.io$/i],
    urlPatterns: [/greenhouse\.io/i]
  },
  {
    platform: "Lever",
    hostPatterns: [/lever\.co$/i],
    urlPatterns: [/jobs\.lever\.co/i]
  },
  {
    platform: "Workday",
    hostPatterns: [/myworkdayjobs\.com$/i, /workdayjobs\.com$/i],
    urlPatterns: [/workday/i]
  },
  {
    platform: "Oracle Cloud HCM",
    hostPatterns: [/oraclecloud\.com$/i],
    urlPatterns: [/fa\.oraclecloud\.com|oraclecloud/i]
  },
  {
    platform: "SmartRecruiters",
    hostPatterns: [/smartrecruiters\.com$/i],
    urlPatterns: [/smartrecruiters/i]
  },
  {
    platform: "iCIMS",
    hostPatterns: [/icims\.com$/i],
    urlPatterns: [/icims/i]
  },
  {
    platform: "Taleo",
    hostPatterns: [/taleo\.net$/i],
    urlPatterns: [/taleo/i]
  },
  {
    platform: "ADP",
    hostPatterns: [/adp\.com$/i, /workforcenow\.adp\.com$/i],
    urlPatterns: [/workforcenow\.adp|adp/i]
  },
  {
    platform: "Jobvite",
    hostPatterns: [/jobvite\.com$/i],
    urlPatterns: [/jobvite/i]
  }
];

export function detectATSPlatformFromUrl(url: string): ATSPlatform {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const match = platformSignatures.find(
      (signature) =>
        signature.hostPatterns.some((pattern) => pattern.test(host)) ||
        signature.urlPatterns.some((pattern) => pattern.test(url))
    );
    return match?.platform ?? "Custom";
  } catch {
    return "Custom";
  }
}
