import type { Job, JobDescription } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { buildFallbackTailoringPackage, cleanTargetRole } from "../../backend/generation/fallback-tailoring";

const job = {
  id: "job-1",
  companyName: "NTT DATA",
  yearsRequired: "5+ years",
  targetRole:
    "Sr. Java Microservices Developer (FTE / Onsite) in Irving, US-TX, United States | Other at NTT Data",
  jobUrl: "https://example.com/job",
  detectedATSPlatform: "Custom",
  status: "JD_EXTRACTED",
  createdAt: new Date(),
  updatedAt: new Date()
} as Job;

const description = {
  id: "jd-1",
  jobId: "job-1",
  title:
    "Sr. Java Microservices Developer (FTE / Onsite) in Irving, US-TX, United States | Other at NTT Data",
  company: "NTT Data",
  location: null,
  workMode: null,
  responsibilitiesJson: "[]",
  requiredSkillsJson: JSON.stringify(["Java", "Spring Boot", "Microservices", "Kafka", "Docker", "Kubernetes"]),
  preferredSkillsJson: "[]",
  yearsExperience: "5+ years",
  rawText:
    "Senior Java Microservices Developer onsite in Irving, US-TX. Requires Java, Spring Boot, microservices, Kafka, Docker, Kubernetes, CI/CD, REST APIs, and Agile delivery.",
  structuredJson: "{}",
  sourceUrl: "https://example.com/job",
  createdAt: new Date(),
  updatedAt: new Date()
} as JobDescription;

const profile = {
  fullName: "Santosh Mrunal Rao Guraja",
  email: "[santoshmrunalraog@gmail.com](mailto:santoshmrunalraog@gmail.com)",
  phone: "(561) 884-3859",
  location: "Delray Beach, FL, United States",
  linkedin: "https://www.linkedin.com/in/santosh-mrunal-rao-guraja/",
  github: "https://github.com/sguraja2023",
  portfolio: "",
  education: [
    {
      degree: "Master of Science in Computer Science",
      school: "Florida Atlantic University",
      location: "Boca Raton, FL",
      startDate: "Aug 2023",
      endDate: "May 2025"
    }
  ],
  workHistory: [
    {
      company: "Publix Super Markets",
      title: "Java Full Stack Developer",
      location: "Lakeland, FL",
      startDate: "Nov 2024",
      endDate: "Present",
      responsibilities: [
        "Designed Java/Spring Boot microservices supporting inventory workflows across 5+ internal business teams.",
        "Optimized PostgreSQL-backed REST services, reducing API response times by up to 35%.",
        "Implemented Kafka asynchronous messaging and Redis caching, improving throughput by 40%."
      ]
    }
  ],
  skills: ["Java", "Spring Boot", "Microservices", "REST APIs", "Kafka", "Docker", "Kubernetes", "CI/CD"],
  expectedSalary: "",
  noticePeriod: "",
  workAuthorization: {},
  sponsorship: {},
  yearsOfExperienceByTechnology: {},
  demographicAnswerPreferences: {},
  veteranAnswerPreferences: {},
  disabilityAnswerPreferences: {},
  referralSource: "",
  defaultWhyInterested: "",
  defaultWhyFit: "",
  resumeFacts: []
};

describe("fallback tailoring", () => {
  it("uses the ATS-safe custom-command template instead of the old minimal fallback", () => {
    const output = buildFallbackTailoringPackage(job, description, profile);

    expect(output.resumeLatex).toContain("\\documentclass[letterpaper,11pt]{article}");
    expect(output.resumeLatex).toContain("\\resumeSubheading");
    expect(output.resumeLatex).toContain("\\section{Summary}");
    expect(output.resumeLatex).toContain("\\section{Experience}");
    expect(output.resumeLatex).toContain("\\pdfgentounicode=1");
    expect(output.resumeLatex).not.toContain("\\section*{Profile Alignment}");
    expect(output.resumeLatex).not.toContain("[santoshmrunalraog@gmail.com](mailto:");
  });

  it("cleans noisy ATS page titles into usable target roles", () => {
    expect(cleanTargetRole(job, description)).toBe("Sr. Java Microservices Developer (FTE / Onsite)");
  });
});
