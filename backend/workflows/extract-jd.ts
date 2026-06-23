import { prisma } from "@backend/db/prisma";
import { fetchAndExtractJobDescription } from "@backend/extraction/job-description-extractor";
import { auditLog } from "@backend/audit/audit-log";
import { throttleDomain } from "@backend/safety/domain-throttle";

export async function extractAndStoreJobDescription(jobId: string) {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });

  try {
    const throttle = await throttleDomain(job.jobUrl);
    await auditLog({
      jobId,
      action: "jd.extract.throttle",
      details: throttle
    });

    const extracted = await fetchAndExtractJobDescription(job.jobUrl);

    const description = await prisma.jobDescription.upsert({
      where: { jobId },
      create: {
        jobId,
        title: extracted.title,
        company: extracted.company,
        location: extracted.location,
        workMode: extracted.workMode,
        responsibilitiesJson: JSON.stringify(extracted.responsibilities),
        requiredSkillsJson: JSON.stringify(extracted.requiredSkills),
        preferredSkillsJson: JSON.stringify(extracted.preferredSkills),
        yearsExperience: extracted.yearsExperience,
        rawText: extracted.rawText,
        structuredJson: JSON.stringify(extracted.structured, null, 2),
        sourceUrl: job.jobUrl
      },
      update: {
        title: extracted.title,
        company: extracted.company,
        location: extracted.location,
        workMode: extracted.workMode,
        responsibilitiesJson: JSON.stringify(extracted.responsibilities),
        requiredSkillsJson: JSON.stringify(extracted.requiredSkills),
        preferredSkillsJson: JSON.stringify(extracted.preferredSkills),
        yearsExperience: extracted.yearsExperience,
        rawText: extracted.rawText,
        structuredJson: JSON.stringify(extracted.structured, null, 2),
        sourceUrl: job.jobUrl
      }
    });

    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "JD_EXTRACTED",
        targetRole: extracted.title ?? job.targetRole
      }
    });

    await auditLog({
      jobId,
      action: "jd.extract.success",
      details: {
        title: extracted.title,
        location: extracted.location,
        rawTextLength: extracted.rawText.length
      }
    });

    return description;
  } catch (error) {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "JD_EXTRACTION_FAILED" }
    });
    await auditLog({
      jobId,
      action: "jd.extract.failed",
      level: "ERROR",
      details: {
        message: error instanceof Error ? error.message : String(error)
      }
    });
    throw error;
  }
}

export async function saveManualJobDescription(jobId: string, rawText: string) {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
  const title = rawText.match(/(?:title|role)\s*:\s*(.+)/i)?.[1]?.trim();
  const structured = {
    sourceUrl: job.jobUrl,
    title,
    manual: true,
    extractedAt: new Date().toISOString()
  };

  const description = await prisma.jobDescription.upsert({
    where: { jobId },
    create: {
      jobId,
      title,
      rawText,
      structuredJson: JSON.stringify(structured, null, 2),
      sourceUrl: job.jobUrl
    },
    update: {
      title,
      rawText,
      structuredJson: JSON.stringify(structured, null, 2),
      sourceUrl: job.jobUrl
    }
  });

  await prisma.job.update({
    where: { id: jobId },
    data: {
      status: "JD_EXTRACTED",
      targetRole: title ?? job.targetRole
    }
  });

  await auditLog({
    jobId,
    action: "jd.manual.saved",
    details: {
      rawTextLength: rawText.length
    }
  });

  return description;
}
