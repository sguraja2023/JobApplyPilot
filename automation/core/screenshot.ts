import path from "node:path";

import type { Page } from "playwright";

import { ensureGeneratedDirectories, generatedRoot, safeFileToken } from "@backend/storage/paths";

export async function saveStepScreenshot(page: Page, jobId: string, step: string) {
  await ensureGeneratedDirectories();
  const filename = `${safeFileToken(jobId, "job")}_${safeFileToken(step, "step")}_${Date.now()}.png`;
  const filePath = path.join(generatedRoot, "screenshots", filename);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}
