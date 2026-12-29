import type { Choice, Purpose } from "./consent";

/** Optional settings only save changes; required prompts answer every purpose. */
export function settingsChoices(required: boolean, initial: Record<Purpose, boolean>, current: Record<Purpose, boolean>): Partial<Record<Purpose, Choice>> {
  const choices: Partial<Record<Purpose, Choice>> = {};
  for (const purpose of ["analytics", "advertising"] as const) {
    if (required || initial[purpose] !== current[purpose]) choices[purpose] = current[purpose] ? "granted" : "denied";
  }
  return choices;
}