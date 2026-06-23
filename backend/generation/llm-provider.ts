import fs from "node:fs";
import path from "node:path";

import { z } from "zod";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ModelUseCase =
  | "jdExtraction"
  | "formQuestionMapping"
  | "resumeTailoring"
  | "coverLetter"
  | "fallback";

export const modelUsageSchema = z.object({
  jdExtractionModel: z.string().min(1),
  formQuestionMappingModel: z.string().min(1),
  resumeTailoringModel: z.string().min(1),
  coverLetterModel: z.string().min(1),
  fallbackModel: z.string().min(1)
});

export type ModelUsageConfig = z.infer<typeof modelUsageSchema>;

const defaultModelUsageConfig: ModelUsageConfig = {
  jdExtractionModel: "gpt-5.4-mini",
  formQuestionMappingModel: "gpt-5.4-mini",
  resumeTailoringModel: "gpt-5.5",
  coverLetterModel: "gpt-5.5",
  fallbackModel: "gpt-5.4-mini"
};

const modelKeyByUseCase: Record<ModelUseCase, keyof ModelUsageConfig> = {
  jdExtraction: "jdExtractionModel",
  formQuestionMapping: "formQuestionMappingModel",
  resumeTailoring: "resumeTailoringModel",
  coverLetter: "coverLetterModel",
  fallback: "fallbackModel"
};

const modelEnvByUseCase: Record<ModelUseCase, string> = {
  jdExtraction: "OPENAI_JD_EXTRACTION_MODEL",
  formQuestionMapping: "OPENAI_FORM_QUESTION_MAPPING_MODEL",
  resumeTailoring: "OPENAI_RESUME_TAILORING_MODEL",
  coverLetter: "OPENAI_COVER_LETTER_MODEL",
  fallback: "OPENAI_FALLBACK_MODEL"
};

export interface LlmProvider {
  model: string;
  generate(messages: ChatMessage[]): Promise<string>;
}

export class OpenAICompatibleProvider implements LlmProvider {
  readonly model: string;

  constructor(
    private readonly options: {
      apiKey: string;
      baseUrl: string;
      model: string;
    }
  ) {
    this.model = options.model;
  }

  async generate(messages: ChatMessage[]) {
    const response = await fetch(`${this.options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.options.apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: 0.2
      })
    });

    if (!response.ok) {
      throw new Error(`LLM request failed with HTTP ${response.status}: ${await response.text()}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("LLM response did not include message content");
    }
    return content;
  }
}

function isPlaceholderModel(value: string | undefined) {
  return !value || value === "replace-with-provider-model";
}

function readModelUsageFile() {
  const configPath = path.join(process.cwd(), "config", "model-usage.json");
  const examplePath = path.join(process.cwd(), "config", "model-usage.example.json");

  for (const filePath of [configPath, examplePath]) {
    try {
      return modelUsageSchema.partial().parse(JSON.parse(fs.readFileSync(filePath, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        continue;
      }
      throw error;
    }
  }

  return {};
}

export function getConfiguredModelUsage(): ModelUsageConfig {
  const fileConfig = readModelUsageFile();
  const config: ModelUsageConfig = {
    ...defaultModelUsageConfig,
    ...fileConfig
  };

  for (const useCase of Object.keys(modelEnvByUseCase) as ModelUseCase[]) {
    const envModel = process.env[modelEnvByUseCase[useCase]];
    if (envModel && !isPlaceholderModel(envModel)) {
      config[modelKeyByUseCase[useCase]] = envModel;
    }
  }

  const legacyModel = process.env.OPENAI_MODEL;
  if (legacyModel && !isPlaceholderModel(legacyModel)) {
    config.fallbackModel = legacyModel;
  }

  return config;
}

export function getConfiguredModelForUseCase(useCase: ModelUseCase) {
  const config = getConfiguredModelUsage();
  return config[modelKeyByUseCase[useCase]];
}

export function getConfiguredLlmProvider(useCase: ModelUseCase = "fallback"): LlmProvider | undefined {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = process.env.OPENAI_BASE_URL;
  const model = getConfiguredModelForUseCase(useCase);

  if (!apiKey || !baseUrl || isPlaceholderModel(model)) {
    return undefined;
  }

  return new OpenAICompatibleProvider({ apiKey, baseUrl, model });
}
