import { describe, expect, test } from "bun:test";
import {
  PLANNER_DAY_COUNT,
  PLANNER_FUTURE_DAYS,
  PLANNER_PAST_DAYS,
  plannerStartKey,
} from "../src/lib/planner-window";
import { dayDifference, nzTodayKey, shiftDateKey } from "../src/lib/nz-date-time";

describe("RCM booking sheet visible window", () => {
  test("shows the past 3 days and the next 30 days", () => {
    expect(PLANNER_PAST_DAYS).toBe(3);
    expect(PLANNER_FUTURE_DAYS).toBe(30);
    expect(PLANNER_DAY_COUNT).toBe(34);
  });

  test("the window starts 3 days before today and ends 30 days after today", () => {
    const today = nzTodayKey();
    const start = plannerStartKey(today);
    const end = shiftDateKey(start, PLANNER_DAY_COUNT - 1);
    expect(dayDifference(start, today)).toBe(-PLANNER_PAST_DAYS);
    expect(dayDifference(end, today)).toBe(PLANNER_FUTURE_DAYS);
  });

  test("today stays inside the window at the default start", () => {
    const today = nzTodayKey();
    const start = plannerStartKey(today);
    const offset = dayDifference(today, start);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThan(PLANNER_DAY_COUNT);
  });
});
