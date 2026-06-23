import { afterEach, describe, expect, it } from "vitest";

import {
  getConfiguredModelForUseCase,
  getConfiguredModelUsage
} from "../../backend/generation/llm-provider";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("model routing", () => {
  it("loads the configured cost/quality model split", () => {
    expect(getConfiguredModelUsage()).toMatchObject({
      jdExtractionModel: "gpt-5.4-mini",
      formQuestionMappingModel: "gpt-5.4-mini",
      resumeTailoringModel: "gpt-5.5",
      coverLetterModel: "gpt-5.5",
      fallbackModel: "gpt-5.4-mini"
    });
  });

  it("supports environment overrides by use case", () => {
    process.env.OPENAI_RESUME_TAILORING_MODEL = "custom-strong-model";

    expect(getConfiguredModelForUseCase("resumeTailoring")).toBe("custom-strong-model");
    expect(getConfiguredModelForUseCase("formQuestionMapping")).toBe("gpt-5.4-mini");
  });
});
