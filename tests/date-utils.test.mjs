import assert from "node:assert/strict";
import test from "node:test";
import { dateInputValue, monthPeriod } from "../lib/dateUtils.ts";

test("creates local date input values without UTC drift", () => {
  assert.equal(dateInputValue(new Date(2026, 7, 22, 0, 15)), "2026-08-22");
});

test("uses the real final day of a month", () => {
  assert.deepEqual(monthPeriod(new Date(2026, 7, 22)), { start: "2026-08-01", end: "2026-08-31" });
  assert.deepEqual(monthPeriod(new Date(2028, 1, 3)), { start: "2028-02-01", end: "2028-02-29" });
});
