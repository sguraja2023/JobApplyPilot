import { describe, expect, it } from "vitest";

import { parseJobEntries } from "../../backend/jobs/parser";

describe("parseJobEntries", () => {
  it("parses company, years, url, and ATS platform from the two-line format", () => {
    const result = parseJobEntries(`NTT DATA – 5+ years
https://careers.services.global.ntt/global/en/job/NTT1GLOBAL365504EXTERNALENGLOBAL/Sr-Java-Microservices-Developer-FTE-Onsite`);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      companyName: "NTT DATA",
      yearsRequired: "5+ years",
      status: "IMPORTED",
      detectedATSPlatform: "Custom"
    });
  });

  it("supports inline job entries", () => {
    const result = parseJobEntries("Acme - 7 years https://jobs.lever.co/acme/123");

    expect(result[0]).toMatchObject({
      companyName: "Acme",
      yearsRequired: "7 years",
      detectedATSPlatform: "Lever"
    });
  });
});
