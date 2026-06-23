import type {
  ApplicationRun,
  AuditLog,
  GeneratedDocument,
  Job,
  JobDescription
} from "@prisma/client";

import { toGeneratedFileUrl } from "@backend/storage/paths";

type JobWithRelations = Job & {
  jobDescription?: JobDescription | null;
  generatedDocuments?: GeneratedDocument[];
  applicationRuns?: ApplicationRun[];
  auditLogs?: AuditLog[];
};

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function fileUrl(filePath: string | null | undefined) {
  if (!filePath) return undefined;
  try {
    return toGeneratedFileUrl(filePath);
  } catch {
    return undefined;
  }
}

export function toJobDto(job: JobWithRelations) {
  return {
    ...job,
    jobDescription: job.jobDescription
      ? {
          ...job.jobDescription,
          responsibilities: parseJson<string[]>(job.jobDescription.responsibilitiesJson, []),
          requiredSkills: parseJson<string[]>(job.jobDescription.requiredSkillsJson, []),
          preferredSkills: parseJson<string[]>(job.jobDescription.preferredSkillsJson, []),
          structured: parseJson<Record<string, unknown>>(job.jobDescription.structuredJson, {})
        }
      : null,
    generatedDocuments:
      job.generatedDocuments?.map((document) => ({
        ...document,
        fileUrl: fileUrl(document.filePath),
        compileLogUrl: fileUrl(document.compileLogPath)
      })) ?? [],
    applicationRuns:
      job.applicationRuns?.map((run) => ({
        ...run,
        screenshotUrl: fileUrl(run.screenshotPath),
        manualReviewItems: parseJson<string[]>(run.manualReviewJson, [])
      })) ?? [],
    auditLogs:
      job.auditLogs?.map((log) => ({
        ...log,
        details: parseJson<Record<string, unknown> | null>(log.detailsJson, null)
      })) ?? []
  };
}
