import path from "node:path";

import { chromium, type BrowserContext, type Page } from "playwright";

let contextPromise: Promise<BrowserContext> | undefined;

function browserProfileInUseError(userDataDir: string) {
  return new Error(
    [
      "The JobApplyPilot browser profile is already in use.",
      'Close any "Google Chrome for Testing" windows opened by JobApplyPilot, then try Start again.',
      `If no browser window is visible, stop the app and remove lock files in ${userDataDir}.`
    ].join(" ")
  );
}

async function launchPersistentBrowserContext(userDataDir: string) {
  try {
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: { width: 1360, height: 900 },
      acceptDownloads: true
    });

    context.on("close", () => {
      contextPromise = undefined;
    });

    return context;
  } catch (error) {
    contextPromise = undefined;
    const message = error instanceof Error ? error.message : String(error);
    if (/profile is already in use|Opening in existing browser session/i.test(message)) {
      throw browserProfileInUseError(userDataDir);
    }
    throw error;
  }
}

export async function getPersistentBrowserContext() {
  if (!contextPromise) {
    const userDataDir = path.resolve(
      process.cwd(),
      process.env.PLAYWRIGHT_USER_DATA_DIR || ".playwright-user-data"
    );

    contextPromise = launchPersistentBrowserContext(userDataDir);
  }

  return contextPromise;
}

export async function closePersistentBrowserContext() {
  const context = contextPromise ? await contextPromise.catch(() => undefined) : undefined;
  contextPromise = undefined;
  await context?.close().catch(() => undefined);
}

export async function openApplicationPage(url: string): Promise<Page> {
  const context = await getPersistentBrowserContext();
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  return page;
}
