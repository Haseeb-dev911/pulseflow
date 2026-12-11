import { describe, expect, it } from "vitest";
import { calculateDurationMinutes } from "../../src/modules/time-tracking/time-entry.model.js";

describe("Duration Calculation (Unit)", () => {
  it("enforces a minimum 1-minute floor for sub-minute or zero spans", () => {
    const start = new Date("2026-01-01T10:00:00.000Z");
    expect(calculateDurationMinutes(start, start)).toBe(1);
    expect(
      calculateDurationMinutes(start, new Date("2026-01-01T10:00:15.000Z"))
    ).toBe(1);
    expect(
      calculateDurationMinutes(start, new Date("2026-01-01T10:00:29.999Z"))
    ).toBe(1);
  });

  it("rounds to nearest whole minute", () => {
    const start = new Date("2026-01-01T10:00:00.000Z");
    // 2m 20s -> 2m
    expect(
      calculateDurationMinutes(start, new Date("2026-01-01T10:02:20.000Z"))
    ).toBe(2);
    // 2m 30s -> 3m
    expect(
      calculateDurationMinutes(start, new Date("2026-01-01T10:02:30.000Z"))
    ).toBe(3);
    // 45m 00s -> 45m
    expect(
      calculateDurationMinutes(start, new Date("2026-01-01T10:45:00.000Z"))
    ).toBe(45);
  });

  it("calculates multi-hour spans accurately", () => {
    const start = new Date("2026-01-01T08:00:00.000Z");
    const end = new Date("2026-01-01T11:45:00.000Z");
    expect(calculateDurationMinutes(start, end)).toBe(225);

    const nextDay = new Date("2026-01-02T08:00:00.000Z");
    expect(calculateDurationMinutes(start, nextDay)).toBe(1440);
  });
});
