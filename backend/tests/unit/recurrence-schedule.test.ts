import { describe, expect, it } from "vitest";
import {
  computeNextOccurrenceDueDate,
  computeTriggerAtForOccurrence,
  getLocalDateParts,
  hasExceededEndCondition,
  isValidIanaTimezone,
  previewUpcomingOccurrenceDates,
  zonedLocalToUtc,
  type RecurrenceScheduleConfig,
} from "../../src/modules/recurring-tasks/recurrence-schedule.util.js";

describe("Recurrence Schedule Utility (Unit)", () => {
  it("validates IANA timezones accurately", () => {
    expect(isValidIanaTimezone("UTC")).toBe(true);
    expect(isValidIanaTimezone("America/New_York")).toBe(true);
    expect(isValidIanaTimezone("Asia/Karachi")).toBe(true);
    expect(isValidIanaTimezone("Mars/Olympus_Mons")).toBe(false);
  });

  it("handles daily and custom day intervals across DST transitions preserving local wall-clock time", () => {
    // 2026-03-07 09:00 America/New_York (EST = UTC-5) -> 14:00Z
    // 2026-03-08 DST spring-forward happens in New York -> 09:00 EDT = 13:00Z
    const start = zonedLocalToUtc(
      { year: 2026, month: 3, day: 7, hour: 9, minute: 0, second: 0 },
      "America/New_York"
    );
    expect(start.toISOString()).toBe("2026-03-07T14:00:00.000Z");

    const schedule: RecurrenceScheduleConfig = {
      frequency: "CUSTOM",
      customUnit: "DAYS",
      interval: 1,
      startDate: start,
      timezone: "America/New_York",
      endType: "NEVER",
    };

    const occ1 = computeNextOccurrenceDueDate(schedule, start, true);
    expect(occ1?.toISOString()).toBe("2026-03-07T14:00:00.000Z");

    const occ2 = computeNextOccurrenceDueDate(schedule, occ1!, false);
    expect(occ2?.toISOString()).toBe("2026-03-08T13:00:00.000Z");
    const parts2 = getLocalDateParts(occ2!, "America/New_York");
    expect(parts2.hour).toBe(9);
    expect(parts2.minute).toBe(0);
  });

  it("handles weekly recurrence with specific weekdays and multi-week intervals", () => {
    // 2026-01-05 is Monday (weekday 1)
    const start = new Date("2026-01-05T10:00:00.000Z");
    const schedule: RecurrenceScheduleConfig = {
      frequency: "WEEKLY",
      interval: 2,
      weekdays: [1, 4], // Mon, Thu every 2 weeks
      startDate: start,
      timezone: "UTC",
      endType: "NEVER",
    };

    const previews = previewUpcomingOccurrenceDates({
      schedule,
      generation: { strategy: "ON_SCHEDULE" },
      startingOccurrenceNumber: 1,
      initialNextDueDate: null,
      count: 4,
    });

    expect(previews.map((p) => p.dueDate.toISOString().slice(0, 10))).toEqual([
      "2026-01-05", // Week 0 Mon
      "2026-01-08", // Week 0 Thu
      "2026-01-19", // Week 2 Mon
      "2026-01-22", // Week 2 Thu
    ]);
  });

  it("handles monthly specific days with month-end clamping and LAST_DAY mode", () => {
    const start = new Date("2026-01-31T15:00:00.000Z");
    const specificDaysSchedule: RecurrenceScheduleConfig = {
      frequency: "MONTHLY",
      interval: 1,
      monthlyMode: "DAY_OF_MONTH",
      daysOfMonth: [31],
      startDate: start,
      timezone: "UTC",
      endType: "NEVER",
    };

    const previews = previewUpcomingOccurrenceDates({
      schedule: specificDaysSchedule,
      generation: { strategy: "ON_SCHEDULE" },
      startingOccurrenceNumber: 1,
      initialNextDueDate: null,
      count: 3,
    });
    expect(previews.map((p) => p.dueDate.toISOString().slice(0, 10))).toEqual([
      "2026-01-31",
      "2026-02-28", // Clamped cleanly for non-leap Feb 2026
      "2026-03-31",
    ]);

    const lastDayLeap: RecurrenceScheduleConfig = {
      frequency: "MONTHLY",
      interval: 1,
      monthlyMode: "LAST_DAY",
      startDate: new Date("2028-01-10T12:00:00.000Z"),
      timezone: "UTC",
      endType: "NEVER",
    };
    const leapPreviews = previewUpcomingOccurrenceDates({
      schedule: lastDayLeap,
      generation: { strategy: "ON_SCHEDULE" },
      startingOccurrenceNumber: 1,
      initialNextDueDate: null,
      count: 2,
    });
    expect(leapPreviews.map((p) => p.dueDate.toISOString().slice(0, 10))).toEqual([
      "2028-01-31",
      "2028-02-29",
    ]);
  });

  it("handles yearly recurrence, leap day clamping, end conditions, and BEFORE_DUE_DATE triggers", () => {
    const start = new Date("2024-02-29T12:00:00.000Z");
    const yearly: RecurrenceScheduleConfig = {
      frequency: "YEARLY",
      interval: 1,
      yearlyMonth: 2,
      yearlyDay: 29,
      startDate: start,
      timezone: "UTC",
      endType: "AFTER_OCCURRENCES",
      maxOccurrences: 3,
    };

    const previews = previewUpcomingOccurrenceDates({
      schedule: yearly,
      generation: { strategy: "BEFORE_DUE_DATE", daysBeforeDue: 3 },
      startingOccurrenceNumber: 1,
      initialNextDueDate: null,
      count: 5,
    });

    expect(previews).toHaveLength(3);
    expect(previews.map((p) => p.dueDate.toISOString().slice(0, 10))).toEqual([
      "2024-02-29",
      "2025-02-28",
      "2026-02-28",
    ]);
    expect(previews[1].triggerAt?.toISOString().slice(0, 10)).toBe(
      "2025-02-25"
    );

    expect(
      hasExceededEndCondition(
        new Date("2026-05-01T00:00:00.000Z"),
        4,
        yearly
      )
    ).toBe(true);

    expect(
      computeTriggerAtForOccurrence(
        new Date("2026-05-10T09:00:00.000Z"),
        { strategy: "WHEN_COMPLETED" },
        "UTC"
      )
    ).toBeNull();
  });
});
