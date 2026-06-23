import fs from "node:fs/promises";
import path from "node:path";

import { prisma } from "@backend/db/prisma";
import { cleanTargetRole } from "@backend/generation/fallback-tailoring";
import { generateTailoringPackage } from "@backend/generation/tailoring-generator";
import { auditLog } from "@backend/audit/audit-log";
import {
  buildDocumentBasename,
  ensureGeneratedDirectories,
  generatedRoot
} from "@backend/storage/paths";
import { compileLatexToPdf } from "@resume/compiler/latex-compiler";

export async function generateDocumentsForJob(jobId: string) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    include: { jobDescription: true }
  });

  if (!job.jobDescription) {
    throw new Error("A job description is required before generating documents");
  }

  await ensureGeneratedDirectories();
  const targetRole = cleanTargetRole(job, job.jobDescription);
  const basename = buildDocumentBasename(job.companyName, targetRole);
  const outputDir = path.join(generatedRoot, "documents", basename);
  await fs.mkdir(outputDir, { recursive: true });

  try {
    await auditLog({ jobId, action: "documents.generate.started" });

    const tailoringPackage = await generateTailoringPackage(job, job.jobDescription);
    const resumeTexPath = path.join(outputDir, `${basename}_Resume.tex`);
    const resumePdfPath = path.join(outputDir, `${basename}_Resume.pdf`);
    const coverLetterTexPath = path.join(outputDir, `${basename}_Cover_Letter.tex`);
    const coverLetterPdfPath = path.join(outputDir, `${basename}_Cover_Letter.pdf`);
    const analysisPath = path.join(outputDir, `${basename}_Tailoring_Analysis.md`);

    await fs.writeFile(resumeTexPath, tailoringPackage.resumeLatex, "utf8");
    await fs.writeFile(coverLetterTexPath, tailoringPackage.coverLetterLatex, "utf8");
    await fs.writeFile(analysisPath, tailoringPackage.analysisMarkdown, "utf8");

    const [resumeCompile, coverCompile] = await Promise.all([
      compileLatexToPdf(resumeTexPath, resumePdfPath),
      compileLatexToPdf(coverLetterTexPath, coverLetterPdfPath)
    ]);

    await prisma.generatedDocument.createMany({
      data: [
        {
          jobId,
          type: "RESUME",
          format: "tex",
          filePath: resumeTexPath
        },
        {
          jobId,
          type: "RESUME",
          format: "pdf",
          filePath: resumePdfPath,
          compileStatus: resumeCompile.status,
          compileLogPath: resumeCompile.logPath
        },
        {
          jobId,
          type: "COVER_LETTER",
          format: "tex",
          filePath: coverLetterTexPath
        },
        {
          jobId,
          type: "COVER_LETTER",
          format: "pdf",
          filePath: coverLetterPdfPath,
          compileStatus: coverCompile.status,
          compileLogPath: coverCompile.logPath
        },
        {
          jobId,
          type: "TAILORING_ANALYSIS",
          format: "md",
          filePath: analysisPath,
          analysisPath
        }
      ]
    });

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "DOCUMENTS_GENERATED",
        targetRole
      },
      include: {
        generatedDocuments: {
          orderBy: { createdAt: "desc" }
        },
        jobDescription: true
      }
    });

    await auditLog({
      jobId,
      action: "documents.generate.success",
      details: {
        outputDir,
        resumeCompileStatus: resumeCompile.status,
        coverLetterCompileStatus: coverCompile.status
      }
    });

    return updatedJob;
  } catch (error) {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "DOCUMENT_GENERATION_FAILED" }
    });
    await auditLog({
      jobId,
      action: "documents.generate.failed",
      level: "ERROR",
      details: {
        message: error instanceof Error ? error.message : String(error)
      }
    });
    throw error;
  }
}
