import { describe, expect, it } from "vitest";

import { mapFieldToAnswer } from "../../automation/core/field-mapper";
import type { DetectedControl } from "../../automation/core/form-detector";

const baseControl: DetectedControl = {
  label: "",
  selector: "#field",
  controlType: "text",
  options: [],
  required: false
};

const profile = {
  fullName: "Santosh Mrunal Rao Guraja",
  email: "santosh@example.com",
  phone: "555-0100",
  location: "New York, NY",
  linkedin: "",
  github: "",
  portfolio: "",
  education: [],
  workHistory: [],
  skills: [],
  expectedSalary: "",
  noticePeriod: "",
  workAuthorization: {},
  sponsorship: {},
  yearsOfExperienceByTechnology: {},
  demographicAnswerPreferences: {},
  veteranAnswerPreferences: {},
  disabilityAnswerPreferences: {},
  referralSource: "",
  defaultWhyInterested: "",
  defaultWhyFit: "",
  resumeFacts: []
};

describe("mapFieldToAnswer", () => {
  it("auto-fills high-confidence basic profile fields", () => {
    const mapped = mapFieldToAnswer(
      { ...baseControl, label: "Email address" },
      profile,
      { answers: {}, sensitiveAnswers: {} }
    );

    expect(mapped).toMatchObject({
      answer: "santosh@example.com",
      confidence: "HIGH",
      requiresReview: false
    });
  });

  it("splits first and last name fields before generic name matching", () => {
    expect(
      mapFieldToAnswer({ ...baseControl, label: "First Name" }, profile, { answers: {}, sensitiveAnswers: {} })
    ).toMatchObject({
      answer: "Santosh"
    });

    expect(
      mapFieldToAnswer({ ...baseControl, label: "Last Name" }, profile, { answers: {}, sensitiveAnswers: {} })
    ).toMatchObject({
      answer: "Guraja"
    });
  });

  it("uses plain addresses when email values came from markdown links", () => {
    const mapped = mapFieldToAnswer(
      { ...baseControl, label: "Email" },
      { ...profile, email: "[santoshmrunalraog@gmail.com](mailto:santoshmrunalraog@gmail.com)" },
      { answers: {}, sensitiveAnswers: {} }
    );

    expect(mapped).toMatchObject({
      answer: "santoshmrunalraog@gmail.com"
    });
  });

  it("flags sponsorship questions unless an explicit sensitive default exists", () => {
    const mapped = mapFieldToAnswer(
      { ...baseControl, label: "Will you now or in the future require visa sponsorship?" },
      profile,
      { answers: {}, sensitiveAnswers: {} }
    );

    expect(mapped).toMatchObject({
      confidence: "SENSITIVE",
      requiresReview: true,
      isSensitive: true
    });
  });

  it("allows exact sensitive defaults", () => {
    const mapped = mapFieldToAnswer(
      { ...baseControl, label: "Authorized to work in the United States" },
      profile,
      {
        answers: {},
        sensitiveAnswers: {
          "authorized to work in the united states": "Yes"
        }
      }
    );

    expect(mapped).toMatchObject({
      answer: "Yes",
      confidence: "HIGH",
      requiresReview: false,
      isSensitive: true
    });
  });
});
