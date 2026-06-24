import type { Page } from "playwright";

import { auditLog } from "@backend/audit/audit-log";
import { prisma } from "@backend/db/prisma";
import { getCredentialForDomain } from "@backend/security/credential-store";
import {
  isSearchOrFilterControl,
  looksLikeApplyEntry,
  navigateToApplicationForm
} from "@automation/core/application-navigation";
import { detectFormControls, type DetectedControl } from "@automation/core/form-detector";
import { mapFieldToAnswer } from "@automation/core/field-mapper";
import { uploadGeneratedDocuments } from "@automation/core/file-upload";
import type { AdapterContext, AdapterStepResult, ApplicationAdapter } from "@automation/adapters/base";

function combineResults(...results: AdapterStepResult[]): AdapterStepResult {
  return {
    manualReviewItems: results.flatMap((result) => result.manualReviewItems),
    pauseReason: results.find((result) => result.pauseReason)?.pauseReason
  };
}

async function safeFill(page: Page, selector: string, value: string, dryRun: boolean) {
  if (dryRun) {
    return false;
  }

  const locator = page.locator(selector).first();
  await locator.fill(value, { timeout: 7_500 });
  return true;
}

async function safeSelect(page: Page, selector: string, value: string, dryRun: boolean) {
  if (dryRun) {
    return false;
  }

  const locator = page.locator(selector).first();
  await locator.selectOption({ label: value }, { timeout: 7_500 }).catch(async () => {
    await locator.selectOption(value, { timeout: 7_500 });
  });
  return true;
}

function siteAccessBlockReviewItem(bodyText: string) {
  if (
    /\b(security verification|verifies you are not a bot|verify you are not a bot|checking your browser|cloudflare|ray id|malicious bots|access denied|ddos protection|enable cookies)\b/i.test(
      bodyText
    )
  ) {
    return "Site security verification is blocking automation. Complete the verification manually in the browser, then resume.";
  }

  return undefined;
}

async function detectSiteAccessBlock(page: Page) {
  const bodyText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "");
  return siteAccessBlockReviewItem(bodyText);
}

function isApplicationFormControl(control: DetectedControl) {
  const combined = `${control.label} ${control.selector} ${control.inputType ?? ""}`;

  if (isSearchOrFilterControl(control.label, control.selector)) {
    return false;
  }

  if (control.controlType === "file") {
    return true;
  }

  return /\b(first name|last name|full name|email|phone|mobile|address|city|state|zip|postal|linkedin|github|portfolio|website|resume|cover letter|education|school|degree|employer|company|job title|experience|work authorization|authorized to work|sponsor|visa|salary|rate|notice period|start date|referral|source)\b/i.test(
    combined
  );
}

async function clickIntermediateAdvance(page: Page, dryRun: boolean) {
  const candidates = await page.evaluate(() => {
    function clean(value: string | null | undefined) {
      return (value ?? "").replace(/\s+/g, " ").trim();
    }

    function visible(element: Element) {
      const htmlElement = element as HTMLElement;
      const rect = htmlElement.getBoundingClientRect();
      const style = window.getComputedStyle(htmlElement);
      return (
        !htmlElement.hidden &&
        !htmlElement.closest("[hidden], [inert], [aria-hidden='true']") &&
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    }

    function disabled(element: Element) {
      const htmlElement = element as HTMLButtonElement | HTMLInputElement;
      return (
        ("disabled" in htmlElement && Boolean(htmlElement.disabled)) ||
        element.getAttribute("aria-disabled") === "true" ||
        element.classList.contains("disabled")
      );
    }

    return Array.from(document.querySelectorAll("button, input[type='submit'], input[type='button'], [role='button']"))
      .filter(visible)
      .map((element) => ({
        label: clean(element.textContent || element.getAttribute("value") || element.getAttribute("aria-label")),
        disabled: disabled(element)
      }))
      .filter((element) => /^(continue|next)$/i.test(element.label));
  });

  if (candidates.length === 0) {
    return { clicked: false, reason: "not-found", candidates };
  }

  if (dryRun) {
    return { clicked: false, reason: "dry-run", candidates };
  }

  const ready = await page
    .waitForFunction(
      () => {
        function clean(value: string | null | undefined) {
          return (value ?? "").replace(/\s+/g, " ").trim();
        }

        function visible(element: Element) {
          const htmlElement = element as HTMLElement;
          const rect = htmlElement.getBoundingClientRect();
          const style = window.getComputedStyle(htmlElement);
          return (
            !htmlElement.hidden &&
            !htmlElement.closest("[hidden], [inert], [aria-hidden='true']") &&
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== "none" &&
            style.visibility !== "hidden"
          );
        }

        function disabled(element: Element) {
          const htmlElement = element as HTMLButtonElement | HTMLInputElement;
          return (
            ("disabled" in htmlElement && Boolean(htmlElement.disabled)) ||
            element.getAttribute("aria-disabled") === "true" ||
            element.classList.contains("disabled")
          );
        }

        return Array.from(document.querySelectorAll("button, input[type='submit'], input[type='button'], [role='button']")).some(
          (element) =>
            visible(element) &&
            !disabled(element) &&
            /^(continue|next)$/i.test(clean(element.textContent || element.getAttribute("value") || element.getAttribute("aria-label")))
        );
      },
      undefined,
      { timeout: 30_000 }
    )
    .then(() => true)
    .catch(() => false);

  if (!ready) {
    return { clicked: false, reason: "not-ready-after-upload", candidates };
  }

  const clicked = await page.evaluate(() => {
    function clean(value: string | null | undefined) {
      return (value ?? "").replace(/\s+/g, " ").trim();
    }

    function visible(element: Element) {
      const htmlElement = element as HTMLElement;
      const rect = htmlElement.getBoundingClientRect();
      const style = window.getComputedStyle(htmlElement);
      return (
        !htmlElement.hidden &&
        !htmlElement.closest("[hidden], [inert], [aria-hidden='true']") &&
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    }

    function disabled(element: Element) {
      const htmlElement = element as HTMLButtonElement | HTMLInputElement;
      return (
        ("disabled" in htmlElement && Boolean(htmlElement.disabled)) ||
        element.getAttribute("aria-disabled") === "true" ||
        element.classList.contains("disabled")
      );
    }

    const control = Array.from(document.querySelectorAll("button, input[type='submit'], input[type='button'], [role='button']")).find(
      (element) =>
        visible(element) &&
        !disabled(element) &&
        /^(continue|next)$/i.test(clean(element.textContent || element.getAttribute("value") || element.getAttribute("aria-label")))
    );

    if (!(control instanceof HTMLElement)) return false;
    control.click();
    return true;
  });

  if (!clicked) {
    return { clicked: false, reason: "ready-control-not-clicked", candidates };
  }

  await page.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(1_000);

  return { clicked: true, candidates };
}

async function visibleActionControls(page: Page) {
  return page.evaluate(() => {
    const cssEscape =
      window.CSS?.escape ??
      ((value: string) => value.replace(/["\\#.:,[\]>+~*^$|= ]/g, "\\$&"));

    function clean(value: string | null | undefined) {
      return (value ?? "").replace(/\s+/g, " ").trim();
    }

    function selectorFor(element: Element) {
      const tagName = element.tagName.toLowerCase();
      const id = element.getAttribute("id");
      if (id) return `#${cssEscape(id)}`;

      const name = element.getAttribute("name");
      if (name) return `${tagName}[name="${name.replace(/"/g, '\\"')}"]`;

      const type = element.getAttribute("type");
      if (type) return `${tagName}[type="${type.replace(/"/g, '\\"')}"]`;

      const allOfType = Array.from(document.querySelectorAll(tagName));
      const index = Math.max(0, allOfType.indexOf(element)) + 1;
      return `${tagName}:nth-of-type(${index})`;
    }

    function visible(element: Element) {
      const htmlElement = element as HTMLElement;
      const rect = htmlElement.getBoundingClientRect();
      const style = window.getComputedStyle(htmlElement);
      return (
        !htmlElement.hidden &&
        !htmlElement.closest("[hidden], [inert], [aria-hidden='true']") &&
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    }

    return Array.from(document.querySelectorAll("button, input[type='submit'], [role='button'], a"))
      .filter(visible)
      .map((element) => {
        const htmlElement = element as HTMLButtonElement | HTMLInputElement | HTMLAnchorElement;
        return {
          label: clean(element.textContent || element.getAttribute("value") || element.getAttribute("aria-label")),
          selector: selectorFor(element),
          disabled:
            "disabled" in htmlElement
              ? Boolean(htmlElement.disabled)
              : element.getAttribute("aria-disabled") === "true",
          href: element.getAttribute("href") || undefined
        };
      })
      .filter((control) => control.label);
  });
}

export class GenericAdapter implements ApplicationAdapter {
  readonly platform: string = "Custom";

  async detect() {
    return true;
  }

  async openApplicationForm(page: Page, context: AdapterContext): Promise<AdapterStepResult> {
    const initialSiteBlock = await detectSiteAccessBlock(page);
    if (initialSiteBlock) {
      await auditLog({
        jobId: context.job.id,
        applicationRunId: context.runId,
        action: "automation.pause.site_security_verification",
        level: "WARN",
        details: { url: page.url() }
      });

      return {
        manualReviewItems: [initialSiteBlock],
        pauseReason: "site-security-verification"
      };
    }

    let result;
    try {
      result = await navigateToApplicationForm(page);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await auditLog({
        jobId: context.job.id,
        applicationRunId: context.runId,
        action: "automation.apply_entry.failed",
        level: "WARN",
        details: { message, url: page.url() }
      });

      return {
        manualReviewItems: [`Apply/start application control was found but could not be clicked automatically: ${message}`],
        pauseReason: "apply-entry-click-failed"
      };
    }

    await auditLog({
      jobId: context.job.id,
      applicationRunId: context.runId,
      action: result.clicked ? "automation.apply_entry.clicked" : "automation.apply_entry.not_found",
      details: result
    });

    return {
      manualReviewItems: result.clicked
        ? []
        : ["Apply/start application button was not confidently detected on this page."]
    };
  }

  async loginOrRegister(page: Page, context: AdapterContext): Promise<AdapterStepResult> {
    const passwordInputs = await page.locator('input[type="password"]').count();
    const bodyText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "");
    const siteAccessBlock = siteAccessBlockReviewItem(bodyText);
    if (siteAccessBlock) {
      await auditLog({
        jobId: context.job.id,
        applicationRunId: context.runId,
        action: "automation.pause.site_security_verification",
        level: "WARN",
        details: { url: page.url() }
      });

      return {
        manualReviewItems: [siteAccessBlock],
        pauseReason: "site-security-verification"
      };
    }

    const captchaOrMfa = /\b(captcha|recaptcha|hcaptcha|verification code|mfa|multi-factor|two-factor|2fa)\b/i.test(
      bodyText
    );

    if (captchaOrMfa) {
      await auditLog({
        jobId: context.job.id,
        applicationRunId: context.runId,
        action: "automation.pause.captcha_or_mfa",
        level: "WARN"
      });
      return {
        manualReviewItems: ["CAPTCHA/MFA or verification prompt detected. Complete it manually in the browser."],
        pauseReason: "captcha-or-mfa"
      };
    }

    if (passwordInputs > 0) {
      const credential =
        (await getCredentialForDomain(new URL(page.url()).hostname, context.profile.email).catch(() => undefined)) ??
        (await getCredentialForDomain(new URL(page.url()).hostname).catch(() => undefined)) ??
        (await getCredentialForDomain(new URL(context.job.jobUrl).hostname, context.profile.email).catch(() => undefined)) ??
        (await getCredentialForDomain(new URL(context.job.jobUrl).hostname).catch(() => undefined));

      if (credential && !context.dryRun) {
        const emailInput = page
          .locator(
            'input[type="email"], input[name*="email" i], input[id*="email" i], input[name*="user" i], input[id*="user" i]'
          )
          .first();
        const passwordInput = page.locator('input[type="password"]').first();
        await emailInput.fill(credential.username, { timeout: 7_500 }).catch(() => undefined);
        await passwordInput.fill(credential.payload.password, { timeout: 7_500 });

        const loginButton = page
          .locator('button, input[type="submit"], [role="button"]', {
            hasText: /sign in|log in|login|continue|next/i
          })
          .first();
        await loginButton.click({ timeout: 7_500 }).catch(() => undefined);
        await page.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => undefined);

        await auditLog({
          jobId: context.job.id,
          applicationRunId: context.runId,
          action: "automation.login.credentials_used",
          details: {
            domain: new URL(page.url()).hostname,
            username: credential.username
          }
        });

        return { manualReviewItems: [] };
      }

      await auditLog({
        jobId: context.job.id,
        applicationRunId: context.runId,
        action: "automation.pause.login_required",
        level: "WARN"
      });
      return {
        manualReviewItems: [
          context.dryRun
            ? "Login appears to be required. Dry run is on, so credentials were not entered."
            : "Login appears to be required, but no encrypted credentials were found for this domain. Log in manually or add credentials to the encrypted store."
        ],
        pauseReason: "login-required"
      };
    }

    return { manualReviewItems: [] };
  }

  async fillProfile(page: Page, context: AdapterContext): Promise<AdapterStepResult> {
    const controls = await detectFormControls(page);
    const manualReviewItems: string[] = [];

    for (const control of controls.filter((item) => item.controlType !== "file")) {
      if (isSearchOrFilterControl(control.label, control.selector)) {
        continue;
      }

      const mapped = mapFieldToAnswer(control, context.profile, context.defaultAnswers);
      const question = await prisma.formQuestion.create({
        data: {
          jobId: context.job.id,
          applicationRunId: context.runId,
          label: control.label || control.selector,
          controlType: control.controlType,
          optionsJson: control.options.length > 0 ? JSON.stringify(control.options) : undefined,
          isSensitive: mapped.isSensitive,
          confidence: mapped.confidence,
          sourceSelector: control.selector
        }
      });

      if (!mapped.answer || mapped.requiresReview || mapped.confidence !== "HIGH") {
        manualReviewItems.push(`${control.label || control.selector}: ${mapped.confidence}`);
        if (mapped.answer) {
          await prisma.formAnswer.create({
            data: {
              applicationRunId: context.runId,
              questionId: question.id,
              answer: mapped.answer,
              confidence: mapped.confidence,
              source: mapped.source,
              wasAutoFilled: false,
              requiresReview: true
            }
          });
        }
        continue;
      }

      let filled = false;
      try {
        if (control.controlType === "select") {
          filled = await safeSelect(page, control.selector, mapped.answer, context.dryRun);
        } else if (control.controlType === "text" || control.controlType === "textarea" || control.controlType === "date") {
          filled = await safeFill(page, control.selector, mapped.answer, context.dryRun);
        } else {
          manualReviewItems.push(`${control.label || control.selector}: unsupported auto-fill control`);
        }
      } catch (error) {
        manualReviewItems.push(`${control.label || control.selector}: fill failed, review manually`);
        await auditLog({
          jobId: context.job.id,
          applicationRunId: context.runId,
          action: "automation.field.fill_failed",
          level: "WARN",
          details: {
            label: control.label,
            selector: control.selector,
            message: error instanceof Error ? error.message : String(error)
          }
        });
      }

      await prisma.formAnswer.create({
        data: {
          applicationRunId: context.runId,
          questionId: question.id,
          answer: mapped.answer,
          confidence: mapped.confidence,
          source: mapped.source,
          wasAutoFilled: filled,
          requiresReview: context.dryRun
        }
      });
    }

    await auditLog({
      jobId: context.job.id,
      applicationRunId: context.runId,
      action: "automation.profile_fields.reviewed",
      details: {
        detectedControls: controls.length,
        manualReviewCount: manualReviewItems.length,
        dryRun: context.dryRun
      }
    });

    return { manualReviewItems };
  }

  async uploadResume(page: Page, context: AdapterContext): Promise<AdapterStepResult> {
    const controls = await detectFormControls(page);
    const fileUploadDetected = controls.some((control) => control.controlType === "file");
    const uploads = await uploadGeneratedDocuments({
      page,
      controls,
      documents: { resumePdfPath: context.documents.resumePdfPath },
      dryRun: context.dryRun
    });
    const resumeUploaded = uploads.some((upload) => upload.fileType === "resume" && upload.uploaded);
    const advance = resumeUploaded ? await clickIntermediateAdvance(page, context.dryRun) : undefined;

    await auditLog({
      jobId: context.job.id,
      applicationRunId: context.runId,
      action: "automation.resume_upload.checked",
      details: {
        fileUploadDetected,
        uploads,
        advance
      }
    });

    const manualReviewItems: string[] = [];
    if (!context.documents.resumePdfPath) {
      manualReviewItems.push("Generated resume PDF is unavailable.");
    } else if (!fileUploadDetected) {
      manualReviewItems.push("Resume upload field was not confidently detected.");
    } else if (context.dryRun) {
      manualReviewItems.push("Resume upload field detected. Dry run did not upload the file or continue.");
    } else if (resumeUploaded && advance && !advance.clicked && advance.reason !== "not-found") {
      manualReviewItems.push("Resume was uploaded, but the Continue/Next step did not advance automatically.");
    }

    return {
      manualReviewItems
    };
  }

  async uploadCoverLetter(page: Page, context: AdapterContext): Promise<AdapterStepResult> {
    const controls = await detectFormControls(page);
    const uploads = await uploadGeneratedDocuments({
      page,
      controls,
      documents: { coverLetterPdfPath: context.documents.coverLetterPdfPath },
      dryRun: context.dryRun
    });

    await auditLog({
      jobId: context.job.id,
      applicationRunId: context.runId,
      action: "automation.cover_letter_upload.checked",
      details: uploads
    });

    return { manualReviewItems: [] };
  }

  async answerQuestions(_page: Page, _context: AdapterContext): Promise<AdapterStepResult> {
    return { manualReviewItems: [] };
  }

  async stopBeforeSubmit(page: Page, context: AdapterContext): Promise<AdapterStepResult> {
    const controls = await detectFormControls(page);
    const applicationControlCount = controls.filter(isApplicationFormControl).length;
    const actions = await visibleActionControls(page).catch(() => []);
    const activeActions = actions.filter((control) => !control.disabled);
    const finalSubmitControls = activeActions.filter((control) => {
      if (/\b(submit application|send application|finish application|complete application|review and submit)\b/i.test(control.label)) {
        return true;
      }

      return applicationControlCount > 0 && /^submit$/i.test(control.label);
    });
    const submitCandidates = finalSubmitControls.length;
    const applyEntryCandidates = activeActions.filter((control) => looksLikeApplyEntry(control.label)).length;
    const intermediateAdvanceCandidates = activeActions.filter((control) => /^(continue|next)$/i.test(control.label)).length;

    await auditLog({
      jobId: context.job.id,
      applicationRunId: context.runId,
      action: "automation.final_submit_guard",
      details: {
        submitCandidates,
        applyEntryCandidates,
        intermediateAdvanceCandidates,
        applicationControlCount,
        actions: activeActions.slice(0, 10),
        url: page.url()
      }
    });

    return {
      manualReviewItems: [
        submitCandidates > 0
          ? "Final submit control detected. JobApplyPilot stopped before clicking it."
          : intermediateAdvanceCandidates > 0
            ? "Intermediate Continue/Next control is still visible. Review or complete the previous step before final submission."
            : applyEntryCandidates > 0 && applicationControlCount === 0
            ? "Apply button is still visible, but the actual application form was not reached. Review this job page manually."
            : "No final submit control was confidently detected. Review the page manually before taking action."
      ]
    };
  }

  async runGenericSteps(page: Page, context: AdapterContext) {
    return combineResults(
      await this.openApplicationForm(page, context),
      await this.loginOrRegister(page, context),
      await this.uploadResume(page, context),
      await this.uploadCoverLetter(page, context),
      await this.fillProfile(page, context),
      await this.answerQuestions(page, context),
      await this.stopBeforeSubmit(page, context)
    );
  }
}
