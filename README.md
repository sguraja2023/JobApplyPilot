# JobApplyPilot

JobApplyPilot is a local, human-in-the-loop job application assistant. It imports job links, extracts job descriptions, generates tailored LaTeX resume and cover-letter artifacts, opens application pages with Playwright, fills only high-confidence profile fields, and stops before final submission.

## Safety Rules

- The app never clicks final Submit, Apply, Send Application, or equivalent buttons.
- CAPTCHA, MFA, bot detection, paywalls, restricted content, and site access controls are not bypassed.
- Legal, immigration, sponsorship, disability, veteran, and demographic answers are never auto-filled unless explicitly present in `config/user-profile.json` or `config/default-answers.json`.
- Passwords are not stored in plaintext. Encrypted credential storage requires `CREDENTIAL_ENCRYPTION_KEY`.
- Every workflow step writes an audit log.
- Use this only where automation is allowed by the employer, ATS, and website terms. Review each site’s robots.txt and terms before running automation.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create local environment and profile files:

   ```bash
   cp .env.example .env
   cp config/user-profile.example.json config/user-profile.json
   cp config/default-answers.example.json config/default-answers.json
   ```

3. Create the SQLite database:

   ```bash
   npm run db:push
   ```

   If the local Prisma schema engine cannot run on your machine, `db:push` falls back to `prisma/init.sql`.

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

## LaTeX Compilation

The compiler looks for `latexmk`, `pdflatex`, or `tectonic`. If none is installed, JobApplyPilot still saves the `.tex` files and creates a clearly marked review PDF fallback so the workflow remains inspectable.

## LLM Provider

Set `OPENAI_API_KEY` and `OPENAI_BASE_URL` in `.env` to use an OpenAI-compatible chat completions service. Model routing lives in `config/model-usage.json`:

```json
{
  "jdExtractionModel": "gpt-5.4-mini",
  "formQuestionMappingModel": "gpt-5.4-mini",
  "resumeTailoringModel": "gpt-5.5",
  "coverLetterModel": "gpt-5.5",
  "fallbackModel": "gpt-5.4-mini"
}
```

The model IDs are passed through to your configured provider, so rename them if your provider uses different IDs. Environment variables such as `OPENAI_RESUME_TAILORING_MODEL` override the JSON file. If no API key is configured, the app uses a deterministic local draft generator that only uses facts present in the profile and extracted job description.

## MVP Scope

- Paste and parse job entries.
- Extract job description text from public pages.
- Generate LaTeX resume, cover letter, and tailoring analysis files.
- Compile PDFs when a TeX runtime exists, with a fallback review PDF otherwise.
- Open application pages with a persistent Playwright browser context.
- Upload generated resume and cover letter when file fields are confidently detected.
- Fill basic profile fields only when confidence is high.
- Pause for MFA/CAPTCHA/login uncertainty, ambiguous questions, sensitive questions, and final submit pages.

## Folder Map

- `app`: Next.js app router and API routes.
- `frontend`: dashboard components.
- `backend`: parsing, extraction, generation, config, storage, audit, queue, and security modules.
- `automation`: Playwright browser core and ATS adapters.
- `resume`: prompts, templates, and LaTeX compiler.
- `config`: local profile/default-answer examples.
- `generated`: local output files and screenshots.
- `prisma`: SQLite schema.
- `tests`: unit and Playwright tests.
