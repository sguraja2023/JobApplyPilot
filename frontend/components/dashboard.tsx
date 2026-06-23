"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ClipboardPaste,
  ExternalLink,
  FileText,
  Pause,
  Play,
  RefreshCw,
  Save,
  ScanText,
  ShieldCheck,
  Upload
} from "lucide-react";

type GeneratedDocument = {
  id: string;
  type: string;
  format: string;
  filePath: string;
  fileUrl?: string;
  compileStatus?: string | null;
  createdAt: string;
};

type ApplicationRun = {
  id: string;
  platform: string;
  status: string;
  dryRun: boolean;
  finalUrl?: string | null;
  screenshotUrl?: string;
  manualReviewItems?: string[];
  startedAt: string;
};

type JobDto = {
  id: string;
  companyName: string;
  yearsRequired?: string | null;
  targetRole?: string | null;
  jobUrl: string;
  detectedATSPlatform?: string | null;
  status: string;
  jobDescription?: {
    title?: string | null;
    location?: string | null;
    workMode?: string | null;
    rawText: string;
    requiredSkills: string[];
    responsibilities: string[];
  } | null;
  generatedDocuments: GeneratedDocument[];
  applicationRuns: ApplicationRun[];
  auditLogs?: Array<{
    id: string;
    action: string;
    level: string;
    createdAt: string;
  }>;
};

const sampleInput = `NTT DATA – 5+ years
https://careers.services.global.ntt/global/en/job/NTT1GLOBAL365504EXTERNALENGLOBAL/Sr-Java-Microservices-Developer-FTE-Onsite`;

function statusClass(status: string) {
  if (/FAILED|ERROR/i.test(status)) return "red";
  if (/WAITING|PAUSED/i.test(status)) return "amber";
  if (/GENERATED|EXTRACTED|SUBMITTED/i.test(status)) return "green";
  return "blue";
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");

  if (!response.ok) {
    if (isJson) {
      const json = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
      throw new Error(json?.error || `Request failed with HTTP ${response.status}`);
    }
    const text = await response.text();
    throw new Error(text.slice(0, 600) || `Request failed with HTTP ${response.status}`);
  }

  return response.json() as Promise<T>;
}

function latestRun(job?: JobDto) {
  return job?.applicationRuns?.[0];
}

function documentLabel(document: GeneratedDocument) {
  const type = document.type.replace(/_/g, " ").toLowerCase();
  return `${type} ${document.format}`.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function Dashboard() {
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [pasteText, setPasteText] = useState(sampleInput);
  const [manualJd, setManualJd] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [busyAction, setBusyAction] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  const selectedJob = useMemo(() => jobs.find((job) => job.id === selectedId) ?? jobs[0], [jobs, selectedId]);
  const run = latestRun(selectedJob);

  const metrics = useMemo(() => {
    return [
      ["Imported", jobs.length],
      ["JD Extracted", jobs.filter((job) => job.jobDescription).length],
      ["Documents", jobs.filter((job) => job.generatedDocuments.some((document) => document.format === "pdf")).length],
      ["Waiting", jobs.filter((job) => /WAITING|PAUSED/.test(job.status)).length]
    ];
  }, [jobs]);

  async function loadJobs(selectFirst = false) {
    const data = await fetchJson<{ jobs: JobDto[] }>("/api/jobs");
    setJobs(data.jobs);
    if (selectFirst && data.jobs[0]) {
      setSelectedId(data.jobs[0].id);
    }
  }

  async function refreshSelected(jobId = selectedJob?.id) {
    if (!jobId) return;
    const data = await fetchJson<{ job: JobDto }>(`/api/jobs/${jobId}`);
    setJobs((current) => current.map((job) => (job.id === jobId ? data.job : job)));
  }

  async function runAction(actionId: string, callback: () => Promise<void>) {
    setBusyAction(actionId);
    setError(undefined);
    try {
      await callback();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusyAction(undefined);
    }
  }

  useEffect(() => {
    void loadJobs(true).catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, []);

  useEffect(() => {
    setManualJd(selectedJob?.jobDescription?.rawText ?? "");
  }, [selectedJob?.id, selectedJob?.jobDescription?.rawText]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">
              <ShieldCheck size={19} />
            </div>
            <div>
              <h1>JobApplyPilot</h1>
              <span>Local application cockpit</span>
            </div>
          </div>
          <div className="status-strip">
            {metrics.map(([label, value]) => (
              <div className="metric" key={label}>
                <div className="metric-value">{value}</div>
                <div className="metric-label">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="workspace">
        <section className="panel import-panel">
          <div className="panel-header">
            <div className="panel-title">
              <ClipboardPaste size={17} />
              Paste Jobs
            </div>
            <button className="button" onClick={() => void loadJobs()} disabled={Boolean(busyAction)}>
              <RefreshCw size={15} />
              Refresh
            </button>
          </div>
          <div className="panel-body">
            <textarea
              className="textarea"
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              placeholder={sampleInput}
            />
            <div className="button-row">
              <button
                className="button primary"
                disabled={busyAction === "import"}
                onClick={() =>
                  void runAction("import", async () => {
                    const data = await fetchJson<{ jobs: JobDto[] }>("/api/jobs", {
                      method: "POST",
                      body: JSON.stringify({ input: pasteText })
                    });
                    await loadJobs();
                    if (data.jobs[0]) setSelectedId(data.jobs[0].id);
                  })
                }
              >
                <Upload size={15} />
                Import
              </button>
              <label className="toggle">
                <input type="checkbox" checked={dryRun} onChange={(event) => setDryRun(event.target.checked)} />
                Dry run
              </label>
            </div>
            {error ? (
              <div className="error">
                <AlertTriangle size={14} /> {error}
              </div>
            ) : null}
          </div>
        </section>

        <div className="main-grid">
          <section className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <FileText size={17} />
                Jobs
              </div>
              {busyAction ? <span className="loading">{busyAction}</span> : null}
            </div>
            <div className="panel-body">
              <div className="job-list">
                {jobs.length === 0 ? (
                  <div className="empty-state">No jobs imported</div>
                ) : (
                  jobs.map((job) => (
                    <button
                      className={`job-card ${selectedJob?.id === job.id ? "active" : ""}`}
                      key={job.id}
                      onClick={() => setSelectedId(job.id)}
                    >
                      <div className="job-card-title">
                        <h3>{job.targetRole || job.jobDescription?.title || job.companyName}</h3>
                        <span className={`badge ${statusClass(job.status)}`}>{job.status.replace(/_/g, " ")}</span>
                      </div>
                      <div className="job-meta">{job.companyName}</div>
                      <div className="job-meta">{job.detectedATSPlatform || "Custom"} · {job.yearsRequired || "Years not parsed"}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <ScanText size={17} />
                Review
              </div>
              {selectedJob ? <span className={`badge ${statusClass(selectedJob.status)}`}>{selectedJob.status.replace(/_/g, " ")}</span> : null}
            </div>
            <div className="panel-body">
              {!selectedJob ? (
                <div className="empty-state">Select a job</div>
              ) : (
                <div className="detail-stack">
                  <div className="detail-heading">
                    <div>
                      <h2>{selectedJob.targetRole || selectedJob.jobDescription?.title || selectedJob.companyName}</h2>
                      <p>{selectedJob.companyName}</p>
                    </div>
                    <a className="button" href={selectedJob.jobUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={15} />
                      Job
                    </a>
                  </div>

                  <div className="action-grid">
                    <button
                      className="button"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        void runAction("extract-jd", async () => {
                          await fetchJson(`/api/jobs/${selectedJob.id}/extract-jd`, { method: "POST" });
                          await refreshSelected(selectedJob.id);
                        })
                      }
                    >
                      <ScanText size={15} />
                      Extract JD
                    </button>
                    <button
                      className="button"
                      disabled={Boolean(busyAction) || !manualJd.trim()}
                      onClick={() =>
                        void runAction("save-jd", async () => {
                          await fetchJson(`/api/jobs/${selectedJob.id}/jd`, {
                            method: "PUT",
                            body: JSON.stringify({ rawText: manualJd })
                          });
                          await refreshSelected(selectedJob.id);
                        })
                      }
                    >
                      <Save size={15} />
                      Save JD
                    </button>
                    <button
                      className="button blue"
                      disabled={Boolean(busyAction) || !selectedJob.jobDescription}
                      onClick={() =>
                        void runAction("generate-documents", async () => {
                          await fetchJson(`/api/jobs/${selectedJob.id}/generate-documents`, { method: "POST" });
                          await refreshSelected(selectedJob.id);
                        })
                      }
                    >
                      <FileText size={15} />
                      Generate
                    </button>
                    <button
                      className="button primary"
                      disabled={Boolean(busyAction) || !selectedJob.generatedDocuments.some((document) => document.format === "pdf")}
                      onClick={() =>
                        void runAction("start-application", async () => {
                          await fetchJson(`/api/jobs/${selectedJob.id}/start-application`, {
                            method: "POST",
                            body: JSON.stringify({ dryRun })
                          });
                          await refreshSelected(selectedJob.id);
                        })
                      }
                    >
                      <Play size={15} />
                      Start
                    </button>
                  </div>

                  <div className="data-grid">
                    <div className="data-cell">
                      <div className="data-label">ATS</div>
                      <div className="data-value">{selectedJob.detectedATSPlatform || "Custom"}</div>
                    </div>
                    <div className="data-cell">
                      <div className="data-label">Location</div>
                      <div className="data-value">{selectedJob.jobDescription?.location || "Not extracted"}</div>
                    </div>
                    <div className="data-cell">
                      <div className="data-label">Work Mode</div>
                      <div className="data-value">{selectedJob.jobDescription?.workMode || "Not extracted"}</div>
                    </div>
                    <div className="data-cell">
                      <div className="data-label">Latest Run</div>
                      <div className="data-value">{run ? `${run.platform} · ${run.status}` : "None"}</div>
                    </div>
                  </div>

                  <textarea
                    className="textarea manual-jd"
                    value={manualJd}
                    onChange={(event) => setManualJd(event.target.value)}
                    placeholder="Paste or edit the job description here"
                  />

                  {selectedJob.generatedDocuments.length > 0 ? (
                    <div className="document-list">
                      {selectedJob.generatedDocuments.map((document) => (
                        <a
                          className="document-link"
                          href={document.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          key={document.id}
                        >
                          <span>{documentLabel(document)}</span>
                          <span className={`badge ${document.compileStatus === "compiled" ? "green" : "blue"}`}>
                            {document.compileStatus || document.format}
                          </span>
                        </a>
                      ))}
                    </div>
                  ) : null}

                  {run ? (
                    <div className="button-row">
                      {run.finalUrl ? (
                        <a className="button" href={run.finalUrl} target="_blank" rel="noreferrer">
                          <ExternalLink size={15} />
                          Open final page
                        </a>
                      ) : null}
                      <button
                        className="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          void runAction("pause-run", async () => {
                            await fetchJson(`/api/application-runs/${run.id}/pause`, { method: "POST" });
                            await refreshSelected(selectedJob.id);
                          })
                        }
                      >
                        <Pause size={15} />
                        Pause
                      </button>
                      <button
                        className="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          void runAction("resume-run", async () => {
                            await fetchJson(`/api/application-runs/${run.id}/resume`, { method: "POST" });
                            await refreshSelected(selectedJob.id);
                          })
                        }
                      >
                        <Play size={15} />
                        Resume
                      </button>
                    </div>
                  ) : null}

                  {run?.manualReviewItems?.length ? (
                    <div className="review-list">
                      {run.manualReviewItems.map((item) => (
                        <div className="review-item" key={item}>
                          {item}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {run?.screenshotUrl ? (
                    <img className="screenshot" src={run.screenshotUrl} alt="Final application page screenshot" />
                  ) : null}

                  {selectedJob.auditLogs?.length ? (
                    <div className="audit-list">
                      {selectedJob.auditLogs.slice(0, 8).map((log) => (
                        <div className="audit-item" key={log.id}>
                          {new Date(log.createdAt).toLocaleString()} · {log.level} · {log.action}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
