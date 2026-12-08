// The role prompts behind the New chat menu's Plan / Implement / Review
// presets. Pure and shared so the texts can be tested without a webview.

export type PresetId = "plan" | "implement" | "review";

export interface Preset {
  id: PresetId;
  /** The menu row. */
  label: string;
  /** One line under the label: what this preset is for. */
  description: string;
  /** Put in the composer; the caret goes after it. */
  prompt: string;
}

export const PRESETS: readonly Preset[] = [
  {
    id: "plan",
    label: "Plan / Research",
    description: "Investigate and propose a plan; no edits.",
    prompt:
      "Plan this before writing code. Inspect the relevant code, ask only the questions that change the design, then give a short ordered plan with risks and open questions. Do not edit files yet.\n\n",
  },
  {
    id: "implement",
    label: "Implement",
    description: "Make the change and verify it.",
    prompt:
      "Implement the following in this workspace. Keep the change small and consistent with the existing style, and run the relevant tests or build. Report what changed and anything you could not verify.\n\n",
  },
  {
    id: "review",
    label: "Review",
    description: "Find bugs and gaps; do not edit.",
    prompt:
      "Review the current changes as a careful code reviewer. Look for correctness bugs, regressions, security and accessibility problems, and missing tests. Report findings by severity with file and line references. Do not edit files unless I ask.\n\n",
  },
];

export function isPresetId(value: unknown): value is PresetId {
  return value === "plan" || value === "implement" || value === "review";
}

export function presetById(id: PresetId): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;
}

/** The composer text for a preset: its role prompt, then whatever you had
 *  already typed (if anything), so starting one never loses a draft. */
export function presetDraft(preset: Preset, currentDraft: string): string {
  const existing = currentDraft.trim();
  return existing ? `${preset.prompt}${existing}` : preset.prompt;
}
