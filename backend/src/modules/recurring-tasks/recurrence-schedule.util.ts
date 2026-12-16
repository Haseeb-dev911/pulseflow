export const RECURRENCE_FREQUENCIES = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
  "CUSTOM",
] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export const RECURRENCE_CUSTOM_UNITS = ["DAYS", "WEEKS", "MONTHS"] as const;
export type RecurrenceCustomUnit = (typeof RECURRENCE_CUSTOM_UNITS)[number];

export const RECURRENCE_MONTHLY_MODES = ["DAY_OF_MONTH", "LAST_DAY"] as const;
export type RecurrenceMonthlyMode = (typeof RECURRENCE_MONTHLY_MODES)[number];

export const RECURRENCE_END_TYPES = [
  "NEVER",
  "END_DATE",
  "AFTER_OCCURRENCES",
] as const;
export type RecurrenceEndType = (typeof RECURRENCE_END_TYPES)[number];

export const RECURRENCE_STRATEGIES = [
  "ON_SCHEDULE",
  "WHEN_COMPLETED",
  "BEFORE_DUE_DATE",
] as const;
export type RecurrenceGenerationStrategy = (typeof RECURRENCE_STRATEGIES)[number];

export interface RecurrenceScheduleConfig {
  frequency: RecurrenceFrequency;
  customUnit?: RecurrenceCustomUnit | null;
  interval: number;
  weekdays?: number[];
  monthlyMode?: RecurrenceMonthlyMode;
  daysOfMonth?: number[];
  yearlyMonth?: number | null;
  yearlyDay?: number | null;
  startDate: Date;
  timezone: string;
  endType: RecurrenceEndType;
  endDate?: Date | null;
  maxOccurrences?: number | null;
}

export interface RecurrenceGenerationConfig {
  strategy: RecurrenceGenerationStrategy;
  daysBeforeDue?: number | null;
}

export interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  weekday: number; // 0=Sun..6=Sat
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timezone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timezone);
  if (cached) return cached;
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  formatterCache.set(timezone, fmt);
  return fmt;
}

export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone || typeof timezone !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateParts(date: Date, timezone: string): LocalDateParts {
  const tz = isValidIanaTimezone(timezone) ? timezone : "UTC";
  const parts = getFormatter(tz).formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }
  const year = map.year;
  const month = map.month;
  const day = map.day;
  const hour = map.hour === 24 ? 0 : map.hour;
  const minute = map.minute;
  const second = map.second;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month, day, hour, minute, second, weekday };
}

/**
 * Converts wall-clock date/time in an IANA timezone to the exact UTC Date,
 * running two refinement passes so DST transitions resolve cleanly.
 */
export function zonedLocalToUtc(
  parts: Omit<LocalDateParts, "weekday">,
  timezone: string
): Date {
  const tz = isValidIanaTimezone(timezone) ? timezone : "UTC";
  const targetMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0
  );

  let candidate = targetMs;
  for (let pass = 0; pass < 3; pass += 1) {
    const observed = getLocalDateParts(new Date(candidate), tz);
    const observedMs = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
      observed.second,
      0
    );
    const delta = targetMs - observedMs;
    if (delta === 0) break;
    candidate += delta;
  }
  return new Date(candidate);
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

function toEpochDay(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function addDaysToYmd(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
  };
}

function getEffectiveCadence(schedule: RecurrenceScheduleConfig): {
  mode: "DAYS" | "WEEKS" | "MONTHS" | "YEARS";
  interval: number;
} {
  const interval = Math.max(1, Math.floor(schedule.interval || 1));
  if (schedule.frequency === "CUSTOM") {
    const unit = schedule.customUnit ?? "DAYS";
    return { mode: unit, interval };
  }
  switch (schedule.frequency) {
    case "DAILY":
      return { mode: "DAYS", interval };
    case "WEEKLY":
      return { mode: "WEEKS", interval };
    case "MONTHLY":
      return { mode: "MONTHS", interval };
    case "YEARLY":
      return { mode: "YEARS", interval };
  }
}

export function hasExceededEndCondition(
  candidateDueDate: Date,
  candidateOccurrenceNumber: number,
  schedule: RecurrenceScheduleConfig
): boolean {
  if (
    schedule.endType === "AFTER_OCCURRENCES" &&
    typeof schedule.maxOccurrences === "number" &&
    candidateOccurrenceNumber > schedule.maxOccurrences
  ) {
    return true;
  }
  if (
    schedule.endType === "END_DATE" &&
    schedule.endDate &&
    candidateDueDate.getTime() > schedule.endDate.getTime()
  ) {
    return true;
  }
  return false;
}

/**
 * Computes the next valid scheduled occurrence Date strictly after `afterDate`
 * (or >= `afterDate` when `inclusive` is true, used for the initial occurrence #1).
 */
export function computeNextOccurrenceDueDate(
  schedule: RecurrenceScheduleConfig,
  afterDate: Date,
  inclusive = false
): Date | null {
  const tz = isValidIanaTimezone(schedule.timezone) ? schedule.timezone : "UTC";
  const anchorParts = getLocalDateParts(schedule.startDate, tz);
  const { mode, interval } = getEffectiveCadence(schedule);
  const minEpochMs = inclusive ? afterDate.getTime() : afterDate.getTime() + 1;

  if (mode === "DAYS") {
    const anchorDay = toEpochDay(anchorParts.year, anchorParts.month, anchorParts.day);
    const afterParts = getLocalDateParts(new Date(minEpochMs), tz);
    const afterDay = toEpochDay(afterParts.year, afterParts.month, afterParts.day);
    let step = 0;
    if (afterDay > anchorDay) {
      step = Math.floor((afterDay - anchorDay) / interval) * interval;
    }
    for (let guard = 0; guard < 10000; guard += 1) {
      const ymd = addDaysToYmd(
        anchorParts.year,
        anchorParts.month,
        anchorParts.day,
        step
      );
      const candidate = zonedLocalToUtc(
        {
          year: ymd.year,
          month: ymd.month,
          day: ymd.day,
          hour: anchorParts.hour,
          minute: anchorParts.minute,
          second: anchorParts.second,
        },
        tz
      );
      if (candidate.getTime() >= minEpochMs) {
        return candidate;
      }
      step += interval;
    }
    return null;
  }

  if (mode === "WEEKS") {
    const weekdaysSet = new Set(
      (schedule.weekdays ?? []).filter((d) => d >= 0 && d <= 6)
    );
    if (weekdaysSet.size === 0) {
      weekdaysSet.add(anchorParts.weekday);
    }

    const week0StartEpochDay =
      toEpochDay(anchorParts.year, anchorParts.month, anchorParts.day) -
      anchorParts.weekday;
    const cursorBaseParts = getLocalDateParts(
      new Date(Math.max(schedule.startDate.getTime(), minEpochMs)),
      tz
    );
    let offsetDays = 0;

    for (let guard = 0; guard < 4000; guard += 1) {
      const ymd = addDaysToYmd(
        cursorBaseParts.year,
        cursorBaseParts.month,
        cursorBaseParts.day,
        offsetDays
      );
      const epochDay = toEpochDay(ymd.year, ymd.month, ymd.day);
      const weekIndex = Math.floor((epochDay - week0StartEpochDay) / 7);
      if (
        weekIndex >= 0 &&
        weekIndex % interval === 0 &&
        weekdaysSet.has(ymd.weekday)
      ) {
        const candidate = zonedLocalToUtc(
          {
            year: ymd.year,
            month: ymd.month,
            day: ymd.day,
            hour: anchorParts.hour,
            minute: anchorParts.minute,
            second: anchorParts.second,
          },
          tz
        );
        if (
          candidate.getTime() >= schedule.startDate.getTime() &&
          candidate.getTime() >= minEpochMs
        ) {
          return candidate;
        }
      }
      offsetDays += 1;
    }
    return null;
  }

  if (mode === "MONTHS") {
    const monthlyMode = schedule.monthlyMode ?? "DAY_OF_MONTH";
    const rawDays = (schedule.daysOfMonth ?? [])
      .filter((d) => d >= 1 && d <= 31)
      .sort((a, b) => a - b);
    const targetDays = rawDays.length > 0 ? rawDays : [anchorParts.day];

    const startMonthIdx = anchorParts.year * 12 + (anchorParts.month - 1);
    const cursorParts = getLocalDateParts(
      new Date(Math.max(schedule.startDate.getTime(), minEpochMs)),
      tz
    );
    const cursorMonthIdx = cursorParts.year * 12 + (cursorParts.month - 1);
    let mDelta = Math.max(0, cursorMonthIdx - startMonthIdx);
    const rem = mDelta % interval;
    if (rem !== 0) {
      mDelta += interval - rem;
    }

    for (let guard = 0; guard < 1200; guard += 1) {
      const totalMonths = startMonthIdx + mDelta;
      const year = Math.floor(totalMonths / 12);
      const month = (totalMonths % 12) + 1;
      const maxDay = daysInMonth(year, month);

      const candidateDays =
        monthlyMode === "LAST_DAY"
          ? [maxDay]
          : Array.from(
              new Set(targetDays.map((d) => Math.min(d, maxDay)))
            ).sort((a, b) => a - b);

      for (const day of candidateDays) {
        const candidate = zonedLocalToUtc(
          {
            year,
            month,
            day,
            hour: anchorParts.hour,
            minute: anchorParts.minute,
            second: anchorParts.second,
          },
          tz
        );
        if (
          candidate.getTime() >= schedule.startDate.getTime() &&
          candidate.getTime() >= minEpochMs
        ) {
          return candidate;
        }
      }
      mDelta += interval;
    }
    return null;
  }

  // YEARS
  const targetMonth = schedule.yearlyMonth ?? anchorParts.month;
  const targetDay = schedule.yearlyDay ?? anchorParts.day;
  const cursorParts = getLocalDateParts(
    new Date(Math.max(schedule.startDate.getTime(), minEpochMs)),
    tz
  );
  let yDelta = Math.max(0, cursorParts.year - anchorParts.year);
  const rem = yDelta % interval;
  if (rem !== 0) {
    yDelta += interval - rem;
  }

  for (let guard = 0; guard < 200; guard += 1) {
    const year = anchorParts.year + yDelta;
    const clampedDay = Math.min(targetDay, daysInMonth(year, targetMonth));
    const candidate = zonedLocalToUtc(
      {
        year,
        month: targetMonth,
        day: clampedDay,
        hour: anchorParts.hour,
        minute: anchorParts.minute,
        second: anchorParts.second,
      },
      tz
    );
    if (
      candidate.getTime() >= schedule.startDate.getTime() &&
      candidate.getTime() >= minEpochMs
    ) {
      return candidate;
    }
    yDelta += interval;
  }
  return null;
}

export function subtractDaysInTimezone(
  date: Date,
  days: number,
  timezone: string
): Date {
  const tz = isValidIanaTimezone(timezone) ? timezone : "UTC";
  const parts = getLocalDateParts(date, tz);
  const shifted = addDaysToYmd(parts.year, parts.month, parts.day, -Math.max(0, days));
  return zonedLocalToUtc(
    {
      year: shifted.year,
      month: shifted.month,
      day: shifted.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
    },
    tz
  );
}

export function addDaysInTimezone(
  date: Date,
  days: number,
  timezone: string
): Date {
  const tz = isValidIanaTimezone(timezone) ? timezone : "UTC";
  const parts = getLocalDateParts(date, tz);
  const shifted = addDaysToYmd(parts.year, parts.month, parts.day, days);
  return zonedLocalToUtc(
    {
      year: shifted.year,
      month: shifted.month,
      day: shifted.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
    },
    tz
  );
}

export function computeTriggerAtForOccurrence(
  dueDate: Date | null,
  generation: RecurrenceGenerationConfig,
  timezone: string
): Date | null {
  if (!dueDate) return null;
  if (generation.strategy === "WHEN_COMPLETED") {
    return null;
  }
  if (generation.strategy === "BEFORE_DUE_DATE") {
    const days = Math.max(1, generation.daysBeforeDue ?? 1);
    return subtractDaysInTimezone(dueDate, days, timezone);
  }
  return dueDate;
}

export function previewUpcomingOccurrenceDates(params: {
  schedule: RecurrenceScheduleConfig;
  generation: RecurrenceGenerationConfig;
  startingOccurrenceNumber: number;
  initialNextDueDate: Date | null;
  count: number;
}): Array<{ occurrenceNumber: number; dueDate: Date; triggerAt: Date | null }> {
  const result: Array<{
    occurrenceNumber: number;
    dueDate: Date;
    triggerAt: Date | null;
  }> = [];

  if (params.count <= 0) return result;

  let occNum = params.startingOccurrenceNumber;
  let currentDue =
    params.initialNextDueDate ??
    computeNextOccurrenceDueDate(params.schedule, params.schedule.startDate, true);

  while (currentDue && result.length < params.count) {
    if (hasExceededEndCondition(currentDue, occNum, params.schedule)) {
      break;
    }
    result.push({
      occurrenceNumber: occNum,
      dueDate: currentDue,
      triggerAt: computeTriggerAtForOccurrence(
        currentDue,
        params.generation,
        params.schedule.timezone
      ),
    });
    occNum += 1;
    currentDue = computeNextOccurrenceDueDate(params.schedule, currentDue, false);
  }

  return result;
}
