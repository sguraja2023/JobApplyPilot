import { z } from "zod";

import { detectATSPlatformFromUrl } from "@automation/adapters/platform-signatures";

export const parsedJobEntrySchema = z.object({
  companyName: z.string().min(1),
  yearsRequired: z.string().optional(),
  jobUrl: z.string().url(),
  detectedATSPlatform: z.string(),
  status: z.literal("IMPORTED")
});

export type ParsedJobEntry = z.infer<typeof parsedJobEntrySchema>;

const urlPattern = /https?:\/\/[^\s<>"']+/i;
const headerSplitPattern = /\s+[–—-]\s+/;

function normalizeUrl(rawUrl: string) {
  return rawUrl.trim().replace(/[),.;]+$/g, "");
}

function parseHeader(header: string, fallbackCompany: string) {
  const cleaned = header.trim();
  const [companyPart, ...rest] = cleaned.split(headerSplitPattern);
  const companyName = companyPart?.trim() || fallbackCompany;
  const yearsRequired = rest.join(" - ").trim() || undefined;
  return { companyName, yearsRequired };
}

export function parseJobEntries(input: string): ParsedJobEntry[] {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const entries: ParsedJobEntry[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const urlMatch = line.match(urlPattern);

    if (!urlMatch) {
      continue;
    }

    const jobUrl = normalizeUrl(urlMatch[0]);
    const inlineHeader = line.replace(urlMatch[0], "").trim();
    const previousLine = index > 0 ? lines[index - 1] : "";
    const header = inlineHeader || previousLine;
    const fallbackCompany = new URL(jobUrl).hostname.replace(/^www\./, "");
    const { companyName, yearsRequired } = parseHeader(header, fallbackCompany);

    entries.push(
      parsedJobEntrySchema.parse({
        companyName,
        yearsRequired,
        jobUrl,
        detectedATSPlatform: detectATSPlatformFromUrl(jobUrl),
        status: "IMPORTED"
      })
    );
  }

  return entries;
}
