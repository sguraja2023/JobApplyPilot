import type { Page } from "playwright";

import type { DetectedControl } from "@automation/core/form-detector";

type UploadDocuments = {
  resumePdfPath?: string;
  coverLetterPdfPath?: string;
};

function labelLooksLikeResume(label: string) {
  return /\b(resume|cv|curriculum vitae)\b/i.test(label);
}

function labelLooksLikeCoverLetter(label: string) {
  return /\bcover\b/i.test(label);
}

async function uploadFile(page: Page, selector: string, filePath: string, dryRun: boolean) {
  if (dryRun) {
    return false;
  }

  const locator = page.locator(selector).first();
  await locator.setInputFiles(filePath, { timeout: 10_000 });
  return true;
}

export async function uploadGeneratedDocuments(input: {
  page: Page;
  controls: DetectedControl[];
  documents: UploadDocuments;
  dryRun: boolean;
}) {
  const uploads: Array<{ label: string; selector: string; fileType: "resume" | "coverLetter"; uploaded: boolean }> = [];
  const fileControls = input.controls.filter((control) => control.controlType === "file");

  for (const control of fileControls) {
    if (labelLooksLikeCoverLetter(control.label) && input.documents.coverLetterPdfPath) {
      uploads.push({
        label: control.label,
        selector: control.selector,
        fileType: "coverLetter",
        uploaded: await uploadFile(input.page, control.selector, input.documents.coverLetterPdfPath, input.dryRun)
      });
      continue;
    }

    if ((labelLooksLikeResume(control.label) || fileControls.length === 1) && input.documents.resumePdfPath) {
      uploads.push({
        label: control.label,
        selector: control.selector,
        fileType: "resume",
        uploaded: await uploadFile(input.page, control.selector, input.documents.resumePdfPath, input.dryRun)
      });
    }
  }

  return uploads;
}
