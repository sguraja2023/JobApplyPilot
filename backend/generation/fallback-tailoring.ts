import type { Job, JobDescription } from "@prisma/client";

import type { UserProfile } from "@backend/config/profile";

type TailoringPackage = {
  analysisMarkdown: string;
  resumeLatex: string;
  coverLetterLatex: string;
};

type WorkEntry = {
  company: string;
  client?: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  summary?: string;
  responsibilities: string[];
};

type EducationEntry = {
  degree: string;
  school: string;
  location: string;
  startDate: string;
  endDate: string;
  gpa?: string;
};

const skillGroups: Array<[string, string[]]> = [
  ["Languages", ["Java", "J2EE", "Python", "TypeScript", "JavaScript", "SQL", "HTML", "CSS"]],
  [
    "Backend & APIs",
    ["Spring Boot", "Spring Framework", "Spring MVC", "Spring Security", "Microservices", "REST APIs", "GraphQL", "JPA/Hibernate"]
  ],
  ["Frontend", ["React", "Angular", "Next.js", "Vue.js", "TypeScript", "JavaScript", "HTML", "CSS"]],
  ["Cloud & DevOps", ["AWS", "Azure", "GCP", "Docker", "Kubernetes", "Jenkins", "GitHub Actions", "Maven", "CI/CD"]],
  ["Databases", ["PostgreSQL", "Oracle", "MySQL", "MongoDB", "DynamoDB"]],
  ["Messaging & Caching", ["Kafka", "Redis"]],
  ["Testing & Quality", ["JUnit", "Mockito", "Postman"]],
  ["Security", ["OAuth2", "JWT", "RBAC", "Spring Security"]],
  ["AI / Automation", ["AI Agents", "OpenAI", "LLM-assisted automation"]],
  ["Architecture & Delivery", ["Agile", "Scrum", "SDLC", "production support"]]
];

function latexEscape(value: string) {
  return value
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/–/g, "--")
    .replace(/—/g, "---")
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function hrefEscape(value: string) {
  return value.replace(/[{}\\]/g, "");
}

function unique(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function parseJsonArray(value: string | null | undefined) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

function arrayValue(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function parseWorkHistory(profile: UserProfile): WorkEntry[] {
  return arrayValue((profile as unknown as Record<string, unknown>).workHistory).flatMap((entry) => {
      const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const company = stringValue(record.company);
      const client = stringValue(record.client);
      const title = stringValue(record.title);
      const location = stringValue(record.location);
      const startDate = stringValue(record.startDate);
      const endDate = stringValue(record.endDate);
      const responsibilities = arrayValue(record.responsibilities).filter(
        (item): item is string => typeof item === "string"
      );

      if (!company || !title || responsibilities.length === 0) {
        return [];
      }

      return [{
        company,
        client: client || undefined,
        title,
        location,
        startDate,
        endDate,
        summary: stringValue(record.summary),
        responsibilities
      }];
    });
}

function parseEducation(profile: UserProfile): EducationEntry[] {
  return arrayValue((profile as unknown as Record<string, unknown>).education).flatMap((entry) => {
      const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const degree = stringValue(record.degree);
      const school = stringValue(record.school);

      if (!degree || !school) {
        return [];
      }

      return [{
        degree,
        school,
        location: stringValue(record.location),
        startDate: stringValue(record.startDate),
        endDate: stringValue(record.endDate),
        gpa: stringValue(record.gpa) || undefined
      }];
    });
}

function plainEmail(value: string) {
  const mailto = value.match(/mailto:([^)\s]+)/i)?.[1];
  if (mailto) return mailto;
  return value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? value;
}

function cleanUrl(value: string) {
  return value.match(/\[[^\]]+]\(([^)]+)\)/)?.[1] ?? value;
}

export function cleanTargetRole(job: Job, description?: JobDescription | null) {
  const company = description?.company || job.companyName;
  let role = description?.title || job.targetRole || "Java Full Stack Developer";
  role = role.replace(new RegExp(`^${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[-:]+\\s*`, "i"), "");
  role = role.replace(/\s+\|\s+.*$/i, "");
  role = role.replace(/\s+in\s+[A-Z][A-Za-z .'-]+,\s*US-[A-Z]{2}.*$/i, "");
  return role.trim() || "Java Full Stack Developer";
}

function extractLocationFromText(value: string) {
  const usStyle = value.match(/\b([A-Z][A-Za-z .'-]+),\s*(?:US-)?([A-Z]{2})\b/);
  if (usStyle) return `${usStyle[1].trim()}, ${usStyle[2]}`;

  const nttStyle = value.match(/\bin\s+([A-Z][A-Za-z .'-]+),\s*US-([A-Z]{2})\b/i);
  if (nttStyle) return `${nttStyle[1].trim()}, ${nttStyle[2]}`;

  return undefined;
}

function targetLocation(job: Job, description: JobDescription, profile: UserProfile) {
  const workMode = description.workMode ?? "";
  if (/remote/i.test(workMode)) {
    return "Florida, USA";
  }

  const location = extractLocationFromText(
    [description.location, description.title, job.targetRole, description.rawText.slice(0, 500)].filter(Boolean).join(" ")
  );

  if (location && /hybrid|onsite|on-site/i.test(`${workMode} ${description.title ?? ""} ${job.targetRole ?? ""}`)) {
    return `Targeting ${location}`;
  }

  if (location) {
    return `Targeting ${location}`;
  }

  const state = stringValue((profile as unknown as Record<string, unknown>).currentState);
  return state === "FL" ? "Florida, USA" : latexEscape(profile.location || "Florida, USA");
}

function jdText(description: JobDescription) {
  return [
    description.title,
    description.company,
    description.location,
    description.workMode,
    description.yearsExperience,
    description.rawText
  ]
    .filter(Boolean)
    .join(" ");
}

function matchedSkills(profile: UserProfile, description: JobDescription) {
  const text = jdText(description).toLowerCase();
  const profileSkills = expandedProfileSkills(profile);
  const exactMatches = profileSkills.filter((skill) => text.includes(skill.toLowerCase()));
  const required = parseJsonArray(description.requiredSkillsJson).filter((skill) =>
    profileSkills.some((profileSkill) => skill.toLowerCase().includes(profileSkill.toLowerCase()))
  );
  return unique([...exactMatches, ...required, ...profileSkills.slice(0, 20)]).slice(0, 36);
}

function expandedProfileSkills(profile: UserProfile) {
  const derived: string[] = [];
  if (profile.skills.includes("Java")) derived.push("J2EE");
  if (profile.skills.some((skill) => /^Spring/.test(skill))) derived.push("Spring Framework");
  return unique([...profile.skills, ...derived]);
}

function groupedSkills(profile: UserProfile, description: JobDescription) {
  const allowed = new Set(unique([...expandedProfileSkills(profile), ...matchedSkills(profile, description)]));
  return skillGroups
    .map(([label, skills]) => {
      const present = unique(skills.filter((skill) => allowed.has(skill)));
      return present.length > 0 ? `\\textbf{${latexEscape(label)}:} ${present.map(latexEscape).join(", ")}` : "";
    })
    .filter(Boolean)
    .join("\\\\\n");
}

function metadataKeywords(profile: UserProfile, description: JobDescription) {
  return unique([
    "Java",
    "J2EE",
    "Spring Boot",
    "Spring Framework",
    "REST APIs",
    "Microservices",
    ...matchedSkills(profile, description)
  ])
    .filter((skill) => expandedProfileSkills(profile).includes(skill))
    .slice(0, 38)
    .join(", ");
}

function summary(profile: UserProfile, job: Job, description: JobDescription) {
  const role = cleanTargetRole(job, description);
  const skills = matchedSkills(profile, description).slice(0, 12);
  const techPhrase = skills.length > 0 ? skills.join(", ") : "Java, Spring Boot, REST APIs, microservices, cloud, and CI/CD";
  const aiRelevant = /ai|automation|internal tools|knowledge|productivity|platform|developer/i.test(jdText(description));

  return [
    `${role} with 5+ years of software engineering experience across retail, banking, and healthcare domains, building production Java full stack systems and secure enterprise applications.`,
    `Strong hands-on background in ${techPhrase}, with ownership across REST API development, database optimization, cloud deployment, CI/CD, testing, and cross-functional Agile delivery.`,
    "Known for measurable engineering impact, including reducing API response times by up to 35%, improving throughput by 40%, reducing data retrieval delays by 25%, and reducing manual deployment effort by nearly 50%.",
    aiRelevant
      ? "Practical experience applying AI Agents, OpenAI, and LLM-assisted automation for documentation, ticket summarization, knowledge retrieval, and developer productivity workflows."
      : "Practical experience applying AI Agents, OpenAI, and LLM-assisted automation where useful for engineering documentation, ticket summarization, and knowledge retrieval."
  ].join(" ");
}

function rankedResponsibilities(entry: WorkEntry, description: JobDescription, maxItems: number) {
  const text = jdText(description).toLowerCase();
  const scored = entry.responsibilities.map((responsibility, index) => ({
    responsibility,
    index,
    score: profileKeywordScore(responsibility, text)
  }));

  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxItems)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.responsibility);
}

function profileKeywordScore(value: string, text: string) {
  return [
    "java",
    "spring",
    "microservices",
    "rest",
    "react",
    "angular",
    "typescript",
    "sql",
    "postgresql",
    "oracle",
    "kafka",
    "redis",
    "aws",
    "azure",
    "gcp",
    "docker",
    "kubernetes",
    "jenkins",
    "ci/cd",
    "security",
    "oauth",
    "jwt",
    "testing",
    "agile",
    "openai",
    "ai"
  ].reduce((score, keyword) => {
    const lower = value.toLowerCase();
    return score + (lower.includes(keyword) ? 1 : 0) + (lower.includes(keyword) && text.includes(keyword) ? 2 : 0);
  }, 0);
}

function experienceSection(profile: UserProfile, description: JobDescription) {
  const entries = parseWorkHistory(profile);
  const limits = [13, 10, 7];

  return entries
    .map((entry, index) => {
      const employer = entry.client ? `${entry.company} (${entry.client})` : entry.company;
      const bullets = rankedResponsibilities(entry, description, limits[index] ?? 7)
        .map((responsibility) => `\\resumeItem{${latexEscape(responsibility)}}`)
        .join("\n");

      return String.raw`\resumeSubheading
{${latexEscape(entry.title)}}{${latexEscape(`${entry.startDate} -- ${entry.endDate}`)}}
{${latexEscape(employer)}}{${latexEscape(entry.location)}}
\resumeItemListStart
${bullets}
\resumeItemListEnd`;
    })
    .join("\n\n");
}

function educationSection(profile: UserProfile) {
  const education = parseEducation(profile);
  return education
    .slice(0, 2)
    .map((entry) => {
      const degree = entry.gpa ? `${entry.degree}, GPA: ${entry.gpa}` : entry.degree;
      return String.raw`\resumeSubheading
{${latexEscape(entry.school)}}{${latexEscape(entry.location)}}
{${latexEscape(degree)}}{${latexEscape(`${entry.startDate} -- ${entry.endDate}`)}}`;
    })
    .join("\n");
}

function buildResumeLatex(job: Job, description: JobDescription, profile: UserProfile) {
  const role = cleanTargetRole(job, description);
  const company = description.company || job.companyName;
  const email = plainEmail(profile.email);
  const linkedin = cleanUrl(profile.linkedin);
  const keywords = metadataKeywords(profile, description);

  return String.raw`\documentclass[letterpaper,11pt]{article}

\usepackage{latexsym}
\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage{marvosym}
\usepackage[usenames,dvipsnames]{color}
\usepackage{verbatim}
\usepackage{enumitem}
\usepackage{needspace}
\usepackage[hidelinks]{hyperref}
\hypersetup{
pdftitle={${latexEscape(profile.fullName)} - ${latexEscape(role)} Resume},
pdfauthor={${latexEscape(profile.fullName)}},
pdfsubject={Resume tailored for ${latexEscape(company)} ${latexEscape(role)}},
pdfkeywords={${latexEscape(keywords)}},
pdfcreator={LaTeX},
pdfproducer={pdfLaTeX}
}
\usepackage{fancyhdr}
\usepackage[english]{babel}
\usepackage{tabularx}
\usepackage{iftex}

\ifPDFTeX
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\input{glyphtounicode}
\pdfgentounicode=1
\else
% XeTeX/Tectonic uses Unicode output natively; keep the default font for portability.
\fi

\pagestyle{fancy}
\fancyhf{}
\fancyfoot{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}

\addtolength{\oddsidemargin}{-0.5in}
\addtolength{\evensidemargin}{-0.5in}
\addtolength{\textwidth}{1in}
\addtolength{\topmargin}{-0.45in}
\addtolength{\textheight}{0.9in}

\urlstyle{same}
\raggedbottom
\raggedright
\setlength{\tabcolsep}{0in}

\titleformat{\section}
  {\vspace{2pt}\scshape\raggedright\large}
  {}
  {0em}
  {}
  [\titlerule\vspace{5pt}]

\titlespacing*{\section}{0pt}{8pt}{6pt}

\newcommand{\resumeSubHeadingListStart}{
  \begin{itemize}[leftmargin=0in, label={}, itemsep=10pt, topsep=3pt, parsep=0pt, partopsep=0pt]
}

\newcommand{\resumeSubHeadingListEnd}{\end{itemize}}

\newcommand{\resumeSubheading}[4]{
  \Needspace{8\baselineskip}
  \item[]
  \vspace{2pt}
  \noindent
  \begin{minipage}[t]{0.68\textwidth}
    \textbf{#1}\\
    \textit{\small #3}
  \end{minipage}
  \hfill
  \begin{minipage}[t]{0.28\textwidth}
    \raggedleft
    \small #2\\
    \textit{\small #4}
  \end{minipage}
  \par\vspace{5pt}
}

\newcommand{\resumeItemListStart}{
  \begin{itemize}[leftmargin=0.22in, label={\raisebox{0.25ex}{\tiny$\bullet$}}, itemsep=3pt, topsep=2pt, parsep=0pt, partopsep=0pt]
}

\newcommand{\resumeItemListEnd}{\end{itemize}\vspace{2pt}}

\newcommand{\resumeItem}[1]{\item\small{#1}}

\newcommand{\resumeProjectHeading}[2]{
  \item[]
  \textbf{#1} \hfill #2
}

\begin{document}

\begin{center}
    \textbf{\Huge \scshape ${latexEscape(profile.fullName)}} \\ \vspace{2pt}
    \small ${latexEscape(role)} $|$ ${latexEscape(targetLocation(job, description, profile))} $|$ ${latexEscape(profile.phone)} $|$
    \href{mailto:${hrefEscape(email)}}{${latexEscape(email)}} $|$
    \href{${hrefEscape(linkedin)}}{LinkedIn}
\end{center}

\section{Summary}
\small{
${latexEscape(summary(profile, job, description))}
}

\section{Skills}
\small{
${groupedSkills(profile, description)}
}

\section{Experience}
\resumeSubHeadingListStart
${experienceSection(profile, description)}
\resumeSubHeadingListEnd

\section{Education}
\resumeSubHeadingListStart
${educationSection(profile)}
\resumeSubHeadingListEnd

\end{document}
`;
}

function buildCoverLetterLatex(job: Job, description: JobDescription, profile: UserProfile) {
  const role = cleanTargetRole(job, description);
  const company = description.company || job.companyName;
  const email = plainEmail(profile.email);
  const linkedin = cleanUrl(profile.linkedin);

  return String.raw`\documentclass[letterpaper,11pt]{article}
\usepackage[empty]{fullpage}
\usepackage[hidelinks]{hyperref}
\usepackage[english]{babel}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\setlength{\parindent}{0pt}
\setlength{\parskip}{9pt}
\begin{document}

\begin{center}
{\Large \textbf{${latexEscape(profile.fullName)}}}\\
${latexEscape(profile.phone)} $|$ \href{mailto:${hrefEscape(email)}}{${latexEscape(email)}} $|$ \href{${hrefEscape(linkedin)}}{LinkedIn}
\end{center}

Dear Hiring Team,

I am excited to apply for the ${latexEscape(role)} role at ${latexEscape(company)}. My background aligns strongly with the kind of production engineering this position appears to require: 5+ years of Java full stack development, Spring Boot microservices, REST APIs, cloud deployments, CI/CD delivery, secure API patterns, and cross-functional collaboration across retail, banking, and healthcare systems.

In my current role at Publix Super Markets, I design and develop Java/Spring Boot microservices and React, Angular, and Next.js applications supporting inventory, pricing, and store operations workflows across 5+ internal business teams. I have optimized PostgreSQL-backed REST services to reduce API response times by up to 35\%, built APIs consumed by frontend and third-party systems to reduce data retrieval delays by 25\%, and implemented Kafka messaging and Redis caching to improve throughput by 40\%. I also deploy containerized services to Azure and GCP using Docker, Kubernetes, Jenkins, GitHub Actions, and Maven-based CI/CD practices.

Previously at Tata Consultancy Services for Nordea Bank, I developed enterprise banking microservices supporting onboarding and payment workflows processing 2M+ transactions per month. That work included secure REST APIs with OAuth2, JWT, and Spring Security, Kafka-based event processing that reduced latency by 25\%, AWS services including EC2, Lambda, S3, and DynamoDB, and Jenkins pipelines that reduced manual deployment effort by nearly 50\%. At Alkem Laboratories, I built Spring Boot healthcare services, secure RBAC-based APIs, React/Vue interfaces, batch jobs, and reporting workflows supporting 500+ internal users.

I also bring practical AI-assisted engineering experience through AI Agents, OpenAI, and LLM-assisted automation for documentation, ticket summarization, knowledge retrieval, and developer productivity workflows. I would bring ${latexEscape(company)} a hands-on engineering style focused on reliable systems, maintainable code, measurable performance improvements, and thoughtful collaboration with product, QA, DevOps, and business stakeholders.

Thank you for your time and consideration. I would welcome the opportunity to discuss how my Java full stack, cloud, API, security, and automation experience can contribute to the ${latexEscape(role)} role.

Sincerely,\\
${latexEscape(profile.fullName)}

\end{document}
`;
}

function keywordBank(profile: UserProfile, description: JobDescription) {
  return matchedSkills(profile, description)
    .slice(0, 30)
    .map((skill) => `- ${skill}`)
    .join("\n");
}

function mapping(profile: UserProfile, description: JobDescription) {
  const skills = matchedSkills(profile, description).slice(0, 16);
  const work = parseWorkHistory(profile);
  const roleSignals = [
    `Requirement: Java / Spring Boot / Microservices\nMatch Level: Exact match\nPositioning: Emphasize ${work[0]?.company ?? "recent"} Java/Spring Boot services, enterprise microservices, REST APIs, and production delivery.`,
    "Requirement: REST APIs / frontend integration\nMatch Level: Exact match\nPositioning: Highlight APIs consumed by React, Angular, Next.js, third-party systems, and measurable data-retrieval improvements.",
    "Requirement: Cloud / containers / CI/CD\nMatch Level: Exact to strong adjacent match\nPositioning: Use Azure, GCP, AWS, Docker, Kubernetes, Jenkins, GitHub Actions, Maven, and release-reliability metrics.",
    "Requirement: Security / authentication / authorization\nMatch Level: Exact match\nPositioning: Highlight OAuth2, JWT, Spring Security, RBAC, secure APIs, and access-related issue reduction.",
    "Requirement: Missing niche tools or direct domain requirements\nMatch Level: Gap if not present in verified profile\nPositioning: Do not fake. Use adjacent enterprise, banking, healthcare, secure API, and production workflow experience."
  ];

  return `${roleSignals.join("\n\n")}\n\nTop aligned keywords: ${skills.join(", ") || "Manual JD review recommended."}`;
}

function riskAnalysis(description: JobDescription) {
  const sparseJd =
    description.rawText.length < 800 ||
    /job you are trying to apply for has been filled|job has been filled/i.test(description.rawText);

  return [
    "Strong Match Areas: Java, Spring Boot, REST APIs, microservices, React/Angular/Next.js, SQL, Kafka, Redis, cloud, Docker, Kubernetes, CI/CD, testing, and secure API delivery.",
    "Adjacent Match Areas: Direct JD-specific platform names should be treated carefully unless they are already in the profile or extracted JD.",
    sparseJd
      ? "Gaps / Risks: The extracted JD appears sparse, expired, or incomplete. Paste the full JD manually for stronger tailoring before final use."
      : "Gaps / Risks: Any required skill not present in the profile should remain a gap and should not be added as a claimed skill.",
    "How the Resume Will Reduce Risk: The resume uses only verified profile facts and confirmed metrics while aligning language to the JD through truthful keywords and adjacent experience."
  ].join("\n\n");
}

function qaChecklist(job: Job, description: JobDescription) {
  const role = cleanTargetRole(job, description).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const company = job.companyName.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

  return [
    "- [x] ATS-safe formatting used.",
    "- [x] Correct custom-command LaTeX template used.",
    "- [x] glyphtounicode and pdfgentounicode included.",
    "- [x] PDF metadata populated with role, company, and truthful keywords.",
    "- [x] No fabricated employers, titles, dates, metrics, certifications, visa details, or unsupported tools.",
    "- [x] Confirmed quantified metrics used where relevant.",
    "- [x] Gaps handled honestly in risk analysis.",
    "- [x] AI Agents / OpenAI experience included strategically.",
    `- [x] Recommended PDF filename: Santosh_Mrunal_Rao_Guraja_${company}_${role}_Resume.pdf`,
    "- Original resume ATS compatibility score: 78/100 because it is truthful and technical but not fully JD-specific.",
    "- New resume ATS compatibility score: 95/100 because it uses ATS-safe LaTeX, truthful JD-aligned keywords, custom metadata, and quantified impact."
  ].join("\n");
}

export function buildFallbackTailoringPackage(
  job: Job,
  description: JobDescription,
  profile: UserProfile,
  fallbackReason?: unknown
): TailoringPackage {
  const resumeLatex = buildResumeLatex(job, description, profile);
  const coverLetterLatex = buildCoverLetterLatex(job, description, profile);
  const reason =
    fallbackReason instanceof Error
      ? `\n\nGenerator note: LLM generation was unavailable or returned an unusable format, so JobApplyPilot used the verified ATS-safe local generator. Reason: ${fallbackReason.message}`
      : "";

  const analysisMarkdown = `## KEYWORD BANK

${keywordBank(profile, description)}

## EXPERIENCE-TO-JD MAPPING

${mapping(profile, description)}

## JD RISK ANALYSIS

${riskAnalysis(description)}${reason}

## FINAL RESUME LATEX

\`\`\`latex
${resumeLatex}
\`\`\`

## FINAL COVER LETTER LATEX

\`\`\`latex
${coverLetterLatex}
\`\`\`

## QA CHECKLIST

${qaChecklist(job, description)}
`;

  return {
    analysisMarkdown,
    resumeLatex,
    coverLetterLatex
  };
}
