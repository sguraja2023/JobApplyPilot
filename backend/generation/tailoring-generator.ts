import fs from "node:fs/promises";
import path from "node:path";

import type { Job, JobDescription } from "@prisma/client";

import { loadDefaultAnswers, loadUserProfile, type UserProfile } from "@backend/config/profile";
import { buildFallbackTailoringPackage } from "@backend/generation/fallback-tailoring";
import {
  getConfiguredLlmProvider,
  getConfiguredModelUsage
} from "@backend/generation/llm-provider";

type TailoringPackage = {
  analysisMarkdown: string;
  resumeLatex: string;
  coverLetterLatex: string;
};

function latexEscape(value: string) {
  return value
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function listItems(values: string[]) {
  if (values.length === 0) {
    return "\\item Manual review required: add verified resume facts in config/user-profile.json.";
  }
  return values.map((value) => `\\item ${latexEscape(value)}`).join("\n");
}

function profileContact(profile: UserProfile) {
  return [profile.email, profile.phone, profile.location, profile.linkedin, profile.github, profile.portfolio]
    .filter(Boolean)
    .map(latexEscape)
    .join(" $\\cdot$ ");
}

function createFallbackResume(job: Job, description: JobDescription, profile: UserProfile) {
  const skills = profile.skills.length > 0 ? profile.skills : JSON.parse(description.requiredSkillsJson || "[]").slice(0, 12);
  const facts = profile.resumeFacts.length > 0 ? profile.resumeFacts : [];

  return String.raw`\documentclass[11pt]{article}
\usepackage[margin=0.7in]{geometry}
\usepackage[hidelinks]{hyperref}
\usepackage{enumitem}
\setlength{\parindent}{0pt}
\setlist[itemize]{leftmargin=*, itemsep=2pt, topsep=2pt}
\begin{document}
{\Large \textbf{${latexEscape(profile.fullName || "Santosh Mrunal Rao Guraja")}}}\\
${profileContact(profile)}

\section*{Target Role}
${latexEscape(description.title || job.targetRole || "Manual review required: confirm target role")}

\section*{Profile Alignment}
\begin{itemize}
${listItems(facts)}
\end{itemize}

\section*{Relevant Skills}
${skills.map(latexEscape).join(", ") || "Manual review required: add verified skills from profile."}

\section*{Manual Review Notes}
\begin{itemize}
\item This draft uses only profile facts and extracted job-description keywords available to JobApplyPilot.
\item Add verified experience bullets, employers, dates, metrics, and education before using this resume.
\end{itemize}
\end{document}
`;
}

function createFallbackCoverLetter(job: Job, description: JobDescription, profile: UserProfile) {
  const role = description.title || job.targetRole || "the role";
  const company = description.company || job.companyName;
  const whyInterested = profile.defaultWhyInterested || "Manual review required: add a verified reason for interest.";
  const whyFit = profile.defaultWhyFit || "Manual review required: add verified fit details from your resume/profile.";

  return String.raw`\documentclass[11pt]{letter}
\usepackage[margin=0.85in]{geometry}
\usepackage[hidelinks]{hyperref}
\signature{${latexEscape(profile.fullName || "Santosh Mrunal Rao Guraja")}}
\address{${latexEscape(profileContact(profile))}}
\begin{document}
\begin{letter}{${latexEscape(company)}}
\opening{Dear Hiring Team,}

I am writing to express interest in ${latexEscape(role)} at ${latexEscape(company)}.

${latexEscape(whyInterested)}

${latexEscape(whyFit)}

This draft intentionally avoids adding unverified employers, dates, metrics, credentials, or work authorization statements. Please review and complete it with confirmed details before sending.

\closing{Sincerely,}
\end{letter}
\end{document}
`;
}

function fallbackAnalysis(job: Job, description: JobDescription, profile: UserProfile) {
  const requiredSkills = JSON.parse(description.requiredSkillsJson || "[]") as string[];
  return `## KEYWORD BANK

${requiredSkills.length > 0 ? requiredSkills.map((skill) => `- ${skill}`).join("\n") : "- Manual review required: no reliable keyword bank was extracted."}

## EXPERIENCE-TO-JD MAPPING

${profile.resumeFacts.length > 0 ? profile.resumeFacts.map((fact) => `- ${fact}`).join("\n") : "- Manual review required: add verified resume facts to config/user-profile.json."}

## JD RISK ANALYSIS

- Verify every generated claim before use.
- Fill missing employer, dates, degree, authorization, and metric details manually.
- Questions about sponsorship, veteran status, disability, demographic data, salary, or legal eligibility must be answered only from explicit defaults.

## FINAL RESUME LATEX

\`\`\`latex
${createFallbackResume(job, description, profile)}
\`\`\`

## FINAL COVER LETTER LATEX

\`\`\`latex
${createFallbackCoverLetter(job, description, profile)}
\`\`\`

## QA CHECKLIST

- [ ] No fabricated employers, dates, degrees, metrics, or skills.
- [ ] All sensitive/legal answers are explicit in config files.
- [ ] Resume and cover letter PDFs render correctly.
- [ ] Final application page is reviewed manually before submission.
`;
}

function extractLatexBlock(markdown: string, heading: string) {
  const headingIndex = markdown.toLowerCase().indexOf(heading.toLowerCase());
  if (headingIndex === -1) {
    return undefined;
  }

  const afterHeading = markdown.slice(headingIndex);
  const fenced = afterHeading.match(/```(?:latex|tex)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const docStart = afterHeading.indexOf("\\documentclass");
  if (docStart === -1) {
    return undefined;
  }

  const afterDocument = afterHeading.slice(docStart);
  const nextHeading = afterDocument.search(/\n(?:#{1,3}\s*)?(?:FINAL COVER LETTER|QA CHECKLIST|KEYWORD BANK|EXPERIENCE-TO-JD MAPPING|JD RISK ANALYSIS)\b/i);
  return (nextHeading === -1 ? afterDocument : afterDocument.slice(0, nextHeading)).trim();
}

function extractGeneratedResume(markdown: string) {
  return (
    extractLatexBlock(markdown, "FINAL RESUME LATEX") ??
    extractLatexBlock(markdown, "FINAL RESUME IN LATEX") ??
    extractLatexBlock(markdown, "FINAL RESUME")
  );
}

function extractGeneratedCoverLetter(markdown: string) {
  return (
    extractLatexBlock(markdown, "FINAL COVER LETTER LATEX") ??
    extractLatexBlock(markdown, "FINAL COVER LETTER IN LATEX") ??
    extractLatexBlock(markdown, "FINAL COVER LETTER")
  );
}

function replaceLatexBlock(markdown: string, heading: string, latex: string) {
  const headingIndex = markdown.toLowerCase().indexOf(heading.toLowerCase());
  if (headingIndex === -1) {
    return markdown;
  }

  const beforeHeading = markdown.slice(0, headingIndex);
  const afterHeading = markdown.slice(headingIndex);
  const replaced = afterHeading.replace(/```(?:latex|tex)?\s*([\s\S]*?)```/i, `\`\`\`latex\n${latex}\n\`\`\``);
  return `${beforeHeading}${replaced}`;
}

function createCoverLetterOnlyPrompt(job: Job, description: JobDescription, profile: UserProfile) {
  return JSON.stringify(
    {
      instructions: [
        "Generate only a complete standalone LaTeX cover letter.",
        "Do not fabricate employers, dates, degrees, certifications, metrics, work authorization, salary, location, or skills.",
        "Use only facts from the user profile, default answers, resume facts, and extracted job description.",
        "If an important detail is missing, include a manual-review note instead of inventing it.",
        "Return a single fenced latex code block and no extra prose."
      ],
      job: {
        companyName: job.companyName,
        yearsRequired: job.yearsRequired,
        targetRole: job.targetRole,
        jobUrl: job.jobUrl,
        detectedATSPlatform: job.detectedATSPlatform
      },
      jobDescription: {
        title: description.title,
        company: description.company,
        location: description.location,
        workMode: description.workMode,
        yearsExperience: description.yearsExperience,
        structured: JSON.parse(description.structuredJson),
        rawText: description.rawText
      },
      userProfile: profile
    },
    null,
    2
  );
}

export async function generateTailoringPackage(job: Job, description: JobDescription): Promise<TailoringPackage> {
  const profile = await loadUserProfile();
  const defaultAnswers = await loadDefaultAnswers();
  const promptPath = path.join(process.cwd(), "resume", "prompts", "resume-tailoring-prompt.md");
  const systemPrompt = await fs.readFile(promptPath, "utf8");
  const modelUsage = getConfiguredModelUsage();
  const provider = getConfiguredLlmProvider("resumeTailoring");

  if (!provider) {
    return buildFallbackTailoringPackage(job, description, profile);
  }

  const userPrompt = JSON.stringify(
    {
      job: {
        companyName: job.companyName,
        yearsRequired: job.yearsRequired,
        targetRole: job.targetRole,
        jobUrl: job.jobUrl,
        detectedATSPlatform: job.detectedATSPlatform
      },
      jobDescription: {
        title: description.title,
        company: description.company,
        location: description.location,
        workMode: description.workMode,
        yearsExperience: description.yearsExperience,
        structured: JSON.parse(description.structuredJson),
        rawText: description.rawText
      },
      userProfile: profile,
      defaultAnswers
    },
    null,
    2
  );

  let analysisMarkdown: string;
  try {
    analysisMarkdown = await provider.generate([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ]);
  } catch (error) {
    return buildFallbackTailoringPackage(job, description, profile, error);
  }

  const resumeLatex = extractGeneratedResume(analysisMarkdown);
  let coverLetterLatex = extractGeneratedCoverLetter(analysisMarkdown);

  if (!resumeLatex || !coverLetterLatex) {
    return buildFallbackTailoringPackage(
      job,
      description,
      profile,
      new Error("Generated output did not contain both final LaTeX sections")
    );
  }

  if (modelUsage.coverLetterModel !== modelUsage.resumeTailoringModel) {
    const coverLetterProvider = getConfiguredLlmProvider("coverLetter");
    if (coverLetterProvider) {
      const coverLetterMarkdown = await coverLetterProvider.generate([
        { role: "system", content: "You write truthful, concise LaTeX cover letters for job applications." },
        { role: "user", content: createCoverLetterOnlyPrompt(job, description, profile) }
      ]);
      const coverLetterOnlyLatex = coverLetterMarkdown.match(/```(?:latex|tex)?\s*([\s\S]*?)```/i)?.[1]?.trim();
      if (coverLetterOnlyLatex) {
        coverLetterLatex = coverLetterOnlyLatex;
        analysisMarkdown = replaceLatexBlock(analysisMarkdown, "FINAL COVER LETTER LATEX", coverLetterOnlyLatex);
      }
    }
  }

  return {
    analysisMarkdown,
    resumeLatex,
    coverLetterLatex
  };
}
