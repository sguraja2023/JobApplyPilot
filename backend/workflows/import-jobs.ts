import { prisma } from "@backend/db/prisma";
import { parseJobEntries } from "@backend/jobs/parser";
import { auditLog } from "@backend/audit/audit-log";

export async function importJobsFromText(input: string) {
  const parsedJobs = parseJobEntries(input);

  const jobs = await Promise.all(
    parsedJobs.map((entry) =>
      prisma.job.upsert({
        where: { jobUrl: entry.jobUrl },
        create: entry,
        update: {
          companyName: entry.companyName,
          yearsRequired: entry.yearsRequired,
          detectedATSPlatform: entry.detectedATSPlatform
        }
      })
    )
  );

  await Promise.all(
    jobs.map((job) =>
      auditLog({
        jobId: job.id,
        action: "job.imported",
        details: {
          companyName: job.companyName,
          jobUrl: job.jobUrl,
          detectedATSPlatform: job.detectedATSPlatform
        }
      })
    )
  );

  return jobs;
}
