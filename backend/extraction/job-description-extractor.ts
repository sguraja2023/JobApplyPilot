import * as cheerio from "cheerio";

export type ExtractedJobDescription = {
  title?: string;
  company?: string;
  location?: string;
  workMode?: string;
  responsibilities: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  yearsExperience?: string;
  rawText: string;
  structured: Record<string, unknown>;
};

const skillKeywords = [
  "Java",
  "Spring",
  "Spring Boot",
  "Microservices",
  "REST",
  "GraphQL",
  "AWS",
  "Azure",
  "GCP",
  "Kubernetes",
  "Docker",
  "Kafka",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "React",
  "TypeScript",
  "Node.js",
  "CI/CD",
  "Jenkins",
  "Terraform",
  "Agile"
];

function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function unique(values: string[]) {
  return [...new Set(values.map(cleanText).filter(Boolean))];
}

function detectWorkMode(text: string) {
  if (/\bremote\b/i.test(text)) return "Remote";
  if (/\bhybrid\b/i.test(text)) return "Hybrid";
  if (/\bonsite|on-site\b/i.test(text)) return "Onsite";
  return undefined;
}

function detectYears(text: string) {
  return (
    text.match(/\b\d{1,2}\+?\s*(?:years|yrs)\s+(?:of\s+)?(?:professional\s+)?experience\b/i)?.[0] ??
    text.match(/\b(?:minimum|min\.?|at least)\s+\d{1,2}\+?\s*(?:years|yrs)\b/i)?.[0]
  );
}

function detectLocation(text: string) {
  const remote = detectWorkMode(text);
  const cityState = text.match(/\b[A-Z][a-zA-Z .'-]+,\s*[A-Z]{2}\b/)?.[0];
  return cityState ?? remote;
}

function extractBulletText($: cheerio.CheerioAPI) {
  return unique(
    $("li")
      .map((_, element) => cleanText($(element).text()))
      .get()
      .filter((line) => line.length > 12)
  );
}

function classifyBullets(bullets: string[]) {
  const requiredSkills: string[] = [];
  const preferredSkills: string[] = [];
  const responsibilities: string[] = [];

  for (const bullet of bullets) {
    if (/\b(required|must have|minimum|qualification|experience with)\b/i.test(bullet)) {
      requiredSkills.push(bullet);
    } else if (/\b(preferred|nice to have|plus|bonus)\b/i.test(bullet)) {
      preferredSkills.push(bullet);
    } else {
      responsibilities.push(bullet);
    }
  }

  return {
    responsibilities: responsibilities.slice(0, 20),
    requiredSkills: requiredSkills.slice(0, 20),
    preferredSkills: preferredSkills.slice(0, 20)
  };
}

function detectKeywordSkills(text: string) {
  return skillKeywords.filter((skill) => new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
}

export function extractJobDescriptionFromHtml(html: string, sourceUrl: string): ExtractedJobDescription {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, header, footer, nav").remove();

  const title =
    cleanText($("h1").first().text()) ||
    cleanText($('meta[property="og:title"]').attr("content") ?? "") ||
    cleanText($("title").text());

  const company =
    cleanText($('[data-testid*="company" i], [class*="company" i]').first().text()) ||
    cleanText($('meta[property="og:site_name"]').attr("content") ?? "");

  const mainText = cleanText(
    $("main").text() ||
      $('[role="main"]').text() ||
      $("article").text() ||
      $("body").text()
  );

  const bullets = extractBulletText($);
  const classified = classifyBullets(bullets);
  const keywordSkills = detectKeywordSkills(mainText);
  const requiredSkills = unique([...classified.requiredSkills, ...keywordSkills]);

  const structured = {
    sourceUrl,
    title: title || undefined,
    company: company || undefined,
    location: detectLocation(mainText),
    workMode: detectWorkMode(mainText),
    responsibilities: classified.responsibilities,
    requiredSkills,
    preferredSkills: classified.preferredSkills,
    yearsExperience: detectYears(mainText),
    extractedAt: new Date().toISOString()
  };

  return {
    title: title || undefined,
    company: company || undefined,
    location: structured.location,
    workMode: structured.workMode,
    responsibilities: classified.responsibilities,
    requiredSkills,
    preferredSkills: classified.preferredSkills,
    yearsExperience: structured.yearsExperience,
    rawText: mainText,
    structured
  };
}

export async function fetchAndExtractJobDescription(jobUrl: string): Promise<ExtractedJobDescription> {
  const response = await fetch(jobUrl, {
    headers: {
      "user-agent":
        "JobApplyPilot/0.1 local human-in-the-loop job application assistant; contact: local-user"
    },
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error(`Job page request failed with HTTP ${response.status}`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
    throw new Error(`Expected HTML job page, received ${contentType || "unknown content type"}`);
  }

  const html = await response.text();
  const extraction = extractJobDescriptionFromHtml(html, jobUrl);

  if (extraction.rawText.length < 250) {
    throw new Error("Extracted job description was too short; manual paste is recommended");
  }

  return extraction;
}
