import { describe, expect, it } from "vitest";

import { isPresetId, PRESETS, presetById, presetDraft } from "../src/shared/presets";

describe("PRESETS", () => {
  it("has the three workflow roles", () => {
    expect(PRESETS.map((p) => p.id)).toEqual(["plan", "implement", "review"]);
  });

  it("gives every preset a label, a description and a role prompt", () => {
    for (const preset of PRESETS) {
      expect(preset.label.trim().length).toBeGreaterThan(0);
      expect(preset.description.trim().length).toBeGreaterThan(0);
      expect(preset.prompt.trim().length).toBeGreaterThan(0);
      // The caret goes after the prompt, so it must leave room for the task.
      expect(preset.prompt.endsWith("\n\n")).toBe(true);
    }
  });
});

describe("isPresetId / presetById", () => {
  it("accepts only the known ids", () => {
    expect(isPresetId("plan")).toBe(true);
    expect(isPresetId("implement")).toBe(true);
    expect(isPresetId("review")).toBe(true);
    expect(isPresetId("handoff")).toBe(false);
    expect(isPresetId(undefined)).toBe(false);
  });

  it("finds each preset by id", () => {
    for (const preset of PRESETS) expect(presetById(preset.id)).toBe(preset);
  });
});

describe("presetDraft", () => {
  const plan = presetById("plan");

  it("is just the role prompt when there is no draft", () => {
    expect(presetDraft(plan, "")).toBe(plan.prompt);
    expect(presetDraft(plan, "   \n")).toBe(plan.prompt);
  });

  it("keeps a half-written draft, after the role prompt", () => {
    expect(presetDraft(plan, "Fix the login redirect")).toBe(
      `${plan.prompt}Fix the login redirect`,
    );
    // Surrounding whitespace from the old text box is not carried over.
    expect(presetDraft(plan, "  Fix it  ")).toBe(`${plan.prompt}Fix it`);
  });
});
