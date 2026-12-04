import { shiftDateKey } from "./nz-date-time";

/** Columns shown before today on the RCM vehicle booking sheet. */
export const PLANNER_PAST_DAYS = 3;

/** Columns shown after today on the RCM vehicle booking sheet. */
export const PLANNER_FUTURE_DAYS = 30;

/** Total visible columns: past days + today + future days. */
export const PLANNER_DAY_COUNT = PLANNER_PAST_DAYS + 1 + PLANNER_FUTURE_DAYS;

/** First visible date key, so today sits PLANNER_PAST_DAYS columns in. */
export function plannerStartKey(today: string): string {
  return shiftDateKey(today, -PLANNER_PAST_DAYS);
}
