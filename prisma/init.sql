PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS "Job" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyName" TEXT NOT NULL,
  "yearsRequired" TEXT,
  "targetRole" TEXT,
  "jobUrl" TEXT NOT NULL,
  "detectedATSPlatform" TEXT,
  "status" TEXT NOT NULL DEFAULT 'IMPORTED',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "Job_jobUrl_key" ON "Job"("jobUrl");

CREATE TABLE IF NOT EXISTS "JobDescription" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT NOT NULL,
  "title" TEXT,
  "company" TEXT,
  "location" TEXT,
  "workMode" TEXT,
  "responsibilitiesJson" TEXT,
  "requiredSkillsJson" TEXT,
  "preferredSkillsJson" TEXT,
  "yearsExperience" TEXT,
  "rawText" TEXT NOT NULL,
  "structuredJson" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JobDescription_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "JobDescription_jobId_key" ON "JobDescription"("jobId");

CREATE TABLE IF NOT EXISTS "GeneratedDocument" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "filePath" TEXT NOT NULL,
  "compileStatus" TEXT,
  "compileLogPath" TEXT,
  "analysisPath" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GeneratedDocument_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "GeneratedDocument_jobId_type_idx" ON "GeneratedDocument"("jobId", "type");

CREATE TABLE IF NOT EXISTS "ApplicationRun" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "dryRun" BOOLEAN NOT NULL DEFAULT true,
  "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" DATETIME,
  "finalUrl" TEXT,
  "screenshotPath" TEXT,
  "manualReviewJson" TEXT,
  "logJson" TEXT,
  CONSTRAINT "ApplicationRun_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ApplicationRun_jobId_status_idx" ON "ApplicationRun"("jobId", "status");

CREATE TABLE IF NOT EXISTS "FormQuestion" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT NOT NULL,
  "applicationRunId" TEXT,
  "label" TEXT NOT NULL,
  "controlType" TEXT NOT NULL,
  "optionsJson" TEXT,
  "isSensitive" BOOLEAN NOT NULL DEFAULT false,
  "confidence" TEXT NOT NULL DEFAULT 'LOW',
  "sourceSelector" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FormQuestion_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FormQuestion_applicationRunId_fkey" FOREIGN KEY ("applicationRunId") REFERENCES "ApplicationRun"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "FormAnswer" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationRunId" TEXT NOT NULL,
  "questionId" TEXT,
  "answer" TEXT NOT NULL,
  "confidence" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "wasAutoFilled" BOOLEAN NOT NULL DEFAULT false,
  "requiresReview" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FormAnswer_applicationRunId_fkey" FOREIGN KEY ("applicationRunId") REFERENCES "ApplicationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FormAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "FormQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "CredentialReference" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "domain" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "encryptedPayload" TEXT,
  "allowedAccountCreation" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "CredentialReference_domain_username_key" ON "CredentialReference"("domain", "username");

CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT,
  "applicationRunId" TEXT,
  "action" TEXT NOT NULL,
  "level" TEXT NOT NULL DEFAULT 'INFO',
  "detailsJson" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "AuditLog_applicationRunId_fkey" FOREIGN KEY ("applicationRunId") REFERENCES "ApplicationRun"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AuditLog_jobId_createdAt_idx" ON "AuditLog"("jobId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_applicationRunId_createdAt_idx" ON "AuditLog"("applicationRunId", "createdAt");
