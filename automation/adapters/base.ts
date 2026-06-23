import type { Page } from "playwright";

import type { Job } from "@prisma/client";
import type { DefaultAnswers, UserProfile } from "@backend/config/profile";

export type ApplicationDocumentPaths = {
  resumePdfPath?: string;
  coverLetterPdfPath?: string;
};

export type AdapterContext = {
  job: Job;
  runId: string;
  profile: UserProfile;
  defaultAnswers: DefaultAnswers;
  documents: ApplicationDocumentPaths;
  dryRun: boolean;
};

export type AdapterStepResult = {
  manualReviewItems: string[];
  pauseReason?: string;
};

export interface ApplicationAdapter {
  readonly platform: string;
  detect(page: Page, jobUrl: string): Promise<boolean>;
  openApplicationForm(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
  loginOrRegister(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
  fillProfile(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
  uploadResume(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
  uploadCoverLetter(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
  answerQuestions(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
  stopBeforeSubmit(page: Page, context: AdapterContext): Promise<AdapterStepResult>;
}
