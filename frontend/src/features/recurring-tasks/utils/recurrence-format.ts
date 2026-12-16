import type {
  RecurringTaskGeneration,
  RecurringTaskSchedule,
  RecurrenceSeriesStatus,
} from "@/types";

export const WEEKDAY_OPTIONS: ReadonlyArray<{ value: number; short: string; label: string }> = [
  { value: 0, short: "Sun", label: "Sunday" },
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
];

export const MONTH_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

export const COMMON_TIMEZONES: readonly string[] = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function getUserLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function getSeriesStatusBadgeProps(status: RecurrenceSeriesStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "ACTIVE":
      return {
        label: "Active",
        className:
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      };
    case "PAUSED":
      return {
        label: "Paused",
        className:
          "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      };
    case "STOPPED":
      return {
        label: "Stopped",
        className:
          "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        className:
          "border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-400",
      };
  }
}

export function formatRecurrenceSummary(
  schedule: RecurringTaskSchedule,
  generation?: RecurringTaskGeneration
): string {
  const n = Math.max(1, schedule.interval || 1);
  let cadence = "";

  if (schedule.frequency === "DAILY") {
    cadence = n === 1 ? "Every day" : `Every ${n} days`;
  } else if (schedule.frequency === "WEEKLY") {
    const days = (schedule.weekdays ?? [])
      .map((d) => WEEKDAY_OPTIONS.find((w) => w.value === d)?.short)
      .filter(Boolean)
      .join(", ");
    cadence = n === 1 ? "Weekly" : `Every ${n} weeks`;
    if (days) cadence += ` (${days})`;
  } else if (schedule.frequency === "MONTHLY") {
    cadence = n === 1 ? "Monthly" : `Every ${n} months`;
    if (schedule.monthlyMode === "LAST_DAY") {
      cadence += " (last day)";
    } else if (schedule.daysOfMonth?.length) {
      cadence += ` (day ${schedule.daysOfMonth.join(", ")})`;
    }
  } else if (schedule.frequency === "YEARLY") {
    const monthName =
      MONTH_OPTIONS.find((m) => m.value === (schedule.yearlyMonth ?? 1))?.label.slice(
        0,
        3
      ) ?? "";
    const dayStr = schedule.yearlyDay ? ` ${schedule.yearlyDay}` : "";
    cadence = n === 1 ? "Yearly" : `Every ${n} years`;
    if (monthName) cadence += ` (${monthName}${dayStr})`;
  } else {
    const unitLabel =
      schedule.customUnit === "WEEKS"
        ? n === 1
          ? "week"
          : "weeks"
        : schedule.customUnit === "MONTHS"
          ? n === 1
            ? "month"
            : "months"
          : n === 1
            ? "day"
            : "days";
    cadence = `Every ${n} ${unitLabel}`;
  }

  let genNote = "";
  if (generation?.strategy === "WHEN_COMPLETED") {
    genNote = " · On completion";
  } else if (generation?.strategy === "BEFORE_DUE_DATE") {
    genNote = ` · ${generation.daysBeforeDue ?? 1}d before due`;
  }

  let endNote = "";
  if (schedule.endType === "AFTER_OCCURRENCES" && schedule.maxOccurrences) {
    endNote = ` · Max ${schedule.maxOccurrences}`;
  } else if (schedule.endType === "END_DATE" && schedule.endDate) {
    endNote = ` · Until ${schedule.endDate.slice(0, 10)}`;
  }

  return `${cadence}${genNote}${endNote}`;
}
