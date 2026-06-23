import type { AuditLevel } from "@prisma/client";

import { prisma } from "@backend/db/prisma";

type AuditInput = {
  jobId?: string;
  applicationRunId?: string;
  action: string;
  level?: AuditLevel;
  details?: unknown;
};

export async function auditLog(input: AuditInput) {
  return prisma.auditLog.create({
    data: {
      jobId: input.jobId,
      applicationRunId: input.applicationRunId,
      action: input.action,
      level: input.level ?? "INFO",
      detailsJson:
        input.details === undefined ? undefined : JSON.stringify(input.details)
    }
  });
}
