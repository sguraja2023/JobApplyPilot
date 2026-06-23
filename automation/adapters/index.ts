import type { Page } from "playwright";

import { AdpAdapter } from "@automation/adapters/adp";
import type { ApplicationAdapter } from "@automation/adapters/base";
import { GenericAdapter } from "@automation/adapters/generic";
import { GreenhouseAdapter } from "@automation/adapters/greenhouse";
import { IcimsAdapter } from "@automation/adapters/icims";
import { JobviteAdapter } from "@automation/adapters/jobvite";
import { LeverAdapter } from "@automation/adapters/lever";
import { OracleHcmAdapter } from "@automation/adapters/oracle-hcm";
import { SmartRecruitersAdapter } from "@automation/adapters/smartrecruiters";
import { TaleoAdapter } from "@automation/adapters/taleo";
import { detectATSPlatformFromUrl } from "@automation/adapters/platform-signatures";
import { WorkdayAdapter } from "@automation/adapters/workday";

const adaptersByPlatform: Record<string, ApplicationAdapter> = {
  ADP: new AdpAdapter(),
  Custom: new GenericAdapter(),
  Greenhouse: new GreenhouseAdapter(),
  iCIMS: new IcimsAdapter(),
  Jobvite: new JobviteAdapter(),
  Lever: new LeverAdapter(),
  "Oracle Cloud HCM": new OracleHcmAdapter(),
  SmartRecruiters: new SmartRecruitersAdapter(),
  Taleo: new TaleoAdapter(),
  Workday: new WorkdayAdapter()
};

export async function selectAdapter(page: Page, jobUrl: string) {
  const detectedPlatform = detectATSPlatformFromUrl(jobUrl);
  const adapter = adaptersByPlatform[detectedPlatform] ?? adaptersByPlatform.Custom;

  if (await adapter.detect(page, jobUrl)) {
    return adapter;
  }

  return adaptersByPlatform.Custom;
}
