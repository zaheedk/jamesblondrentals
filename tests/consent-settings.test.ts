import { test, expect } from "bun:test";
import { settingsChoices } from "../src/lib/consent-settings";

test("unchanged optional settings do not create or replace consent answers", () => {
  expect(settingsChoices(false, { analytics: true, advertising: true }, { analytics: true, advertising: true })).toEqual({});
  expect(settingsChoices(false, { analytics: false, advertising: true }, { analytics: false, advertising: true })).toEqual({});
});
test("optional settings save only the purpose the visitor changed", () => {
  expect(settingsChoices(false, { analytics: true, advertising: true }, { analytics: true, advertising: false })).toEqual({ advertising: "denied" });
});
test("required consent still records an explicit answer for both purposes", () => {
  expect(settingsChoices(true, { analytics: false, advertising: false }, { analytics: false, advertising: false })).toEqual({ analytics: "denied", advertising: "denied" });
});