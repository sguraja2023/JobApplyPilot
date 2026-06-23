import fs from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

const recordOfStrings = z.record(z.string(), z.string().optional());

export const userProfileSchema = z
  .object({
    fullName: z.string().default(""),
    email: z.string().default(""),
    phone: z.string().default(""),
    location: z.string().default(""),
    linkedin: z.string().default(""),
    github: z.string().default(""),
    portfolio: z.string().default(""),
    education: z.array(z.unknown()).default([]),
    workHistory: z.array(z.unknown()).default([]),
    skills: z.array(z.string()).default([]),
    expectedSalary: z.string().default(""),
    noticePeriod: z.string().default(""),
    workAuthorization: recordOfStrings.default({}),
    sponsorship: recordOfStrings.default({}),
    yearsOfExperienceByTechnology: recordOfStrings.default({}),
    demographicAnswerPreferences: recordOfStrings.default({}),
    veteranAnswerPreferences: recordOfStrings.default({}),
    disabilityAnswerPreferences: recordOfStrings.default({}),
    referralSource: z.string().default(""),
    defaultWhyInterested: z.string().default(""),
    defaultWhyFit: z.string().default(""),
    resumeFacts: z.array(z.string()).default([])
  })
  .passthrough();

export type UserProfile = z.infer<typeof userProfileSchema>;

export const defaultAnswersSchema = z
  .object({
    answers: recordOfStrings.default({}),
    sensitiveAnswers: recordOfStrings.default({})
  })
  .default({
    answers: {},
    sensitiveAnswers: {}
  });

export type DefaultAnswers = z.infer<typeof defaultAnswersSchema>;

async function readJsonFile(filePath: string) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export async function loadUserProfile(): Promise<UserProfile> {
  const projectRoot = process.cwd();
  const explicitPath = path.join(projectRoot, "config", "user-profile.json");
  const examplePath = path.join(projectRoot, "config", "user-profile.example.json");
  const data = (await readJsonFile(explicitPath)) ?? (await readJsonFile(examplePath)) ?? {};
  return userProfileSchema.parse(data);
}

export async function loadDefaultAnswers(): Promise<DefaultAnswers> {
  const projectRoot = process.cwd();
  const explicitPath = path.join(projectRoot, "config", "default-answers.json");
  const examplePath = path.join(projectRoot, "config", "default-answers.example.json");
  const data = (await readJsonFile(explicitPath)) ?? (await readJsonFile(examplePath)) ?? {};
  return defaultAnswersSchema.parse(data);
}
