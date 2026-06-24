import { prisma } from "@backend/db/prisma";
import { auditLog } from "@backend/audit/audit-log";
import { loadDefaultAnswers, loadUserProfile } from "@backend/config/profile";
import { throttleDomain } from "@backend/safety/domain-throttle";
import { toGeneratedFileUrl } from "@backend/storage/paths";
import { closePersistentBrowserContext, openApplicationPage } from "@automation/core/browser";
import { saveStepScreenshot } from "@automation/core/screenshot";
import { selectAdapter } from "@automation/adapters";

type StartApplicationOptions = {
  dryRun?: boolean;
};

function latestDocumentPath(
  documents: Array<{ type: string; format: string; filePath: string; createdAt: Date }>,
  type: string,
  format: string
) {
  return documents
    .filter((document) => document.type === type && document.format === format)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.filePath;
}

export async function startApplicationAutomation(jobId: string, options: StartApplicationOptions = {}) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    include: {
      generatedDocuments: true
    }
  });

  const dryRun = options.dryRun ?? process.env.DRY_RUN !== "false";
  const run = await prisma.applicationRun.create({
    data: {
      jobId,
      platform: job.detectedATSPlatform ?? "Custom",
      status: "RUNNING",
      dryRun
    }
  });

  await prisma.job.update({
    where: { id: jobId },
    data: { status: "APPLICATION_STARTED" }
  });

  await auditLog({
    jobId,
    applicationRunId: run.id,
    action: "automation.started",
    details: { dryRun }
  });

  let page;

  try {
    await throttleDomain(job.jobUrl);
    page = await openApplicationPage(job.jobUrl);
    const openedScreenshot = await saveStepScreenshot(page, job.id, "opened");

    const adapter = await selectAdapter(page, job.jobUrl);
    await prisma.applicationRun.update({
      where: { id: run.id },
      data: {
        platform: adapter.platform,
        screenshotPath: openedScreenshot
      }
    });

    const profile = await loadUserProfile();
    const defaultAnswers = await loadDefaultAnswers();
    const context = {
      job,
      runId: run.id,
      profile,
      defaultAnswers,
      documents: {
        resumePdfPath: latestDocumentPath(job.generatedDocuments, "RESUME", "pdf"),
        coverLetterPdfPath: latestDocumentPath(job.generatedDocuments, "COVER_LETTER", "pdf")
      },
      dryRun
    };

    const openFormResult = await adapter.openApplicationForm(page, context);
    const afterApplyScreenshot = await saveStepScreenshot(page, job.id, "after-apply-entry");
    if (openFormResult.pauseReason) {
      const updatedRun = await prisma.applicationRun.update({
        where: { id: run.id },
        data: {
          status: "WAITING_FOR_MANUAL_INPUT",
          screenshotPath: afterApplyScreenshot,
          finalUrl: page.url(),
          manualReviewJson: JSON.stringify(openFormResult.manualReviewItems, null, 2)
        }
      });
      await prisma.job.update({
        where: { id: jobId },
        data: { status: "WAITING_FOR_MANUAL_INPUT" }
      });
      if (dryRun) {
        await closePersistentBrowserContext();
      }
      return {
        ...updatedRun,
        screenshotUrl: toGeneratedFileUrl(afterApplyScreenshot)
      };
    }

    const loginResult = await adapter.loginOrRegister(page, context);
    if (loginResult.pauseReason) {
      const screenshotPath = await saveStepScreenshot(page, job.id, "manual-pause");
      const updatedRun = await prisma.applicationRun.update({
        where: { id: run.id },
        data: {
          status: "WAITING_FOR_MANUAL_INPUT",
          screenshotPath,
          finalUrl: page.url(),
          manualReviewJson: JSON.stringify(
            [...openFormResult.manualReviewItems, ...loginResult.manualReviewItems],
            null,
            2
          )
        }
      });
      await prisma.job.update({
        where: { id: jobId },
        data: { status: "WAITING_FOR_MANUAL_INPUT" }
      });
      if (dryRun) {
        await closePersistentBrowserContext();
      }
      return {
        ...updatedRun,
        screenshotUrl: toGeneratedFileUrl(screenshotPath)
      };
    }

    const results = [
      openFormResult,
      loginResult,
      await adapter.uploadResume(page, context),
      await adapter.uploadCoverLetter(page, context),
      await adapter.fillProfile(page, context),
      await adapter.answerQuestions(page, context),
      await adapter.stopBeforeSubmit(page, context)
    ];

    const manualReviewItems = results.flatMap((result) => result.manualReviewItems);
    const finalScreenshot = await saveStepScreenshot(page, job.id, "final-review");
    const updatedRun = await prisma.applicationRun.update({
      where: { id: run.id },
      data: {
        status: "WAITING_AT_FINAL_SUBMIT_PAGE",
        finalUrl: page.url(),
        screenshotPath: finalScreenshot,
        manualReviewJson: JSON.stringify(manualReviewItems, null, 2)
      }
    });

    await prisma.job.update({
      where: { id: jobId },
      data: { status: "WAITING_AT_FINAL_SUBMIT_PAGE" }
    });

    await auditLog({
      jobId,
      applicationRunId: run.id,
      action: "automation.waiting_at_final_submit_guard",
      details: {
        finalUrl: page.url(),
        manualReviewItems,
        dryRun,
        afterApplyScreenshot
      }
    });

    if (dryRun) {
      await closePersistentBrowserContext();
    }

    return {
      ...updatedRun,
      screenshotUrl: toGeneratedFileUrl(finalScreenshot)
    };
  } catch (error) {
    const screenshotPath = page ? await saveStepScreenshot(page, job.id, "failed").catch(() => undefined) : undefined;
    const updatedRun = await prisma.applicationRun.update({
      where: { id: run.id },
      data: {
        status: "FAILED",
        screenshotPath,
        manualReviewJson: JSON.stringify([
          error instanceof Error ? error.message : String(error)
        ])
      }
    });
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "FAILED" }
    });
    await auditLog({
      jobId,
      applicationRunId: run.id,
      action: "automation.failed",
      level: "ERROR",
      details: {
        message: error instanceof Error ? error.message : String(error)
      }
    });
    if (dryRun) {
      await closePersistentBrowserContext();
    }
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), {
      run: updatedRun
    });
  }
}

export async function pauseApplicationRun(runId: string) {
  const run = await prisma.applicationRun.update({
    where: { id: runId },
    data: { status: "PAUSED" }
  });
  await auditLog({
    jobId: run.jobId,
    applicationRunId: run.id,
    action: "automation.paused_by_user"
  });
  return run;
}

export async function resumeApplicationRun(runId: string) {
  const run = await prisma.applicationRun.update({
    where: { id: runId },
    data: { status: "WAITING_FOR_MANUAL_INPUT" }
  });
  await auditLog({
    jobId: run.jobId,
    applicationRunId: run.id,
    action: "automation.resume_requested"
  });
  return run;
}
