"use client";

import * as React from "react";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type {
  RecurrenceCustomUnit,
  RecurrenceEndType,
  RecurrenceFrequency,
  RecurrenceGenerationStrategy,
  RecurrenceMonthlyMode,
} from "@/types";
import {
  COMMON_TIMEZONES,
  MONTH_OPTIONS,
  WEEKDAY_OPTIONS,
  getUserLocalTimezone,
} from "../utils/recurrence-format";

export interface RecurrenceConfigDraft {
  frequency: RecurrenceFrequency;
  customUnit: RecurrenceCustomUnit;
  interval: number;
  weekdays: number[];
  monthlyMode: RecurrenceMonthlyMode;
  daysOfMonth: number[];
  yearlyMonth: number;
  yearlyDay: number;
  startDateYmd: string;
  timezone: string;
  endType: RecurrenceEndType;
  endDateYmd: string;
  maxOccurrences: number;
  strategy: RecurrenceGenerationStrategy;
  daysBeforeDue: number;
  copySubtasks: boolean;
}

export function buildDefaultRecurrenceDraft(
  baseDueDateYmd?: string,
  userTimezone?: string
): RecurrenceConfigDraft {
  const today = new Date();
  const ymd =
    baseDueDateYmd ||
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;
  const anchor = new Date(`${ymd}T12:00:00`);
  const safeAnchor = Number.isNaN(anchor.getTime()) ? today : anchor;

  return {
    frequency: "WEEKLY",
    customUnit: "DAYS",
    interval: 1,
    weekdays: [safeAnchor.getDay()],
    monthlyMode: "DAY_OF_MONTH",
    daysOfMonth: [safeAnchor.getDate()],
    yearlyMonth: safeAnchor.getMonth() + 1,
    yearlyDay: safeAnchor.getDate(),
    startDateYmd: ymd,
    timezone: userTimezone || getUserLocalTimezone(),
    endType: "NEVER",
    endDateYmd: "",
    maxOccurrences: 10,
    strategy: "ON_SCHEDULE",
    daysBeforeDue: 2,
    copySubtasks: true,
  };
}

export interface RecurrenceConfigFormProps {
  value: RecurrenceConfigDraft;
  onChange: (next: RecurrenceConfigDraft) => void;
  disabled?: boolean;
  showCopySubtasks?: boolean;
}

export function RecurrenceConfigForm({
  value,
  onChange,
  disabled = false,
  showCopySubtasks = true,
}: RecurrenceConfigFormProps) {
  const tzOptions = React.useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    if (value.timezone) set.add(value.timezone);
    return Array.from(set);
  }, [value.timezone]);

  const showWeekdays =
    value.frequency === "WEEKLY" ||
    (value.frequency === "CUSTOM" && value.customUnit === "WEEKS");
  const showMonthly =
    value.frequency === "MONTHLY" ||
    (value.frequency === "CUSTOM" && value.customUnit === "MONTHS");
  const showYearly = value.frequency === "YEARLY";

  const toggleWeekday = (day: number) => {
    if (disabled) return;
    const exists = value.weekdays.includes(day);
    const next = exists
      ? value.weekdays.filter((d) => d !== day)
      : [...value.weekdays, day].sort((a, b) => a - b);
    onChange({
      ...value,
      weekdays: next.length > 0 ? next : [day],
    });
  };

  const toggleDayOfMonth = (day: number) => {
    if (disabled) return;
    const exists = value.daysOfMonth.includes(day);
    const next = exists
      ? value.daysOfMonth.filter((d) => d !== day)
      : [...value.daysOfMonth, day].sort((a, b) => a - b);
    onChange({
      ...value,
      daysOfMonth: next.length > 0 ? next : [day],
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <Repeat className="size-3.5 text-primary" />
        <span>Recurrence Schedule & Generation</span>
      </div>

      {/* Frequency + Interval (+ Custom Unit) */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <Label className="text-[11px]">Frequency</Label>
          <Select
            disabled={disabled}
            value={value.frequency}
            onValueChange={(v) =>
              onChange({ ...value, frequency: v as RecurrenceFrequency })
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DAILY">Daily</SelectItem>
              <SelectItem value="WEEKLY">Weekly</SelectItem>
              <SelectItem value="MONTHLY">Monthly</SelectItem>
              <SelectItem value="YEARLY">Yearly</SelectItem>
              <SelectItem value="CUSTOM">Custom interval</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[11px]">Every</Label>
          <div className="flex items-center gap-1.5">
            <Input
              type="number"
              min={1}
              max={365}
              disabled={disabled}
              value={value.interval}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                onChange({
                  ...value,
                  interval: Number.isFinite(n) && n >= 1 ? Math.min(365, n) : 1,
                });
              }}
              className="h-8 text-xs"
            />
            {value.frequency !== "CUSTOM" && (
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {value.frequency === "DAILY"
                  ? "day(s)"
                  : value.frequency === "WEEKLY"
                    ? "week(s)"
                    : value.frequency === "MONTHLY"
                      ? "month(s)"
                      : "year(s)"}
              </span>
            )}
          </div>
        </div>

        {value.frequency === "CUSTOM" ? (
          <div className="space-y-1">
            <Label className="text-[11px]">Unit</Label>
            <Select
              disabled={disabled}
              value={value.customUnit}
              onValueChange={(v) =>
                onChange({ ...value, customUnit: v as RecurrenceCustomUnit })
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DAYS">Days</SelectItem>
                <SelectItem value="WEEKS">Weeks</SelectItem>
                <SelectItem value="MONTHS">Months</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="space-y-1">
            <Label className="text-[11px]">Start date</Label>
            <Input
              type="date"
              disabled={disabled}
              value={value.startDateYmd}
              onChange={(e) =>
                onChange({ ...value, startDateYmd: e.target.value })
              }
              className="h-8 text-xs"
            />
          </div>
        )}
      </div>

      {value.frequency === "CUSTOM" && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-[11px]">Start date</Label>
            <Input
              type="date"
              disabled={disabled}
              value={value.startDateYmd}
              onChange={(e) =>
                onChange({ ...value, startDateYmd: e.target.value })
              }
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Timezone</Label>
            <Select
              disabled={disabled}
              value={value.timezone}
              onValueChange={(v) => onChange({ ...value, timezone: v })}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tzOptions.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Specific Weekdays */}
      {showWeekdays && (
        <div className="space-y-1.5">
          <Label className="text-[11px]">Repeat on weekdays</Label>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_OPTIONS.map((w) => {
              const active = value.weekdays.includes(w.value);
              return (
                <Button
                  key={w.value}
                  type="button"
                  size="xs"
                  variant={active ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => toggleWeekday(w.value)}
                  className="h-7 px-2.5 text-[11px]"
                >
                  {w.short}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {/* Monthly Day(s) Selector */}
      {showMonthly && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-[11px]">Monthly pattern</Label>
            <div className="flex gap-1.5">
              <Button
                type="button"
                size="xs"
                variant={
                  value.monthlyMode === "DAY_OF_MONTH" ? "secondary" : "ghost"
                }
                disabled={disabled}
                onClick={() =>
                  onChange({ ...value, monthlyMode: "DAY_OF_MONTH" })
                }
                className="h-6 px-2 text-[11px]"
              >
                Specific days
              </Button>
              <Button
                type="button"
                size="xs"
                variant={
                  value.monthlyMode === "LAST_DAY" ? "secondary" : "ghost"
                }
                disabled={disabled}
                onClick={() => onChange({ ...value, monthlyMode: "LAST_DAY" })}
                className="h-6 px-2 text-[11px]"
              >
                Last day of month
              </Button>
            </div>
          </div>

          {value.monthlyMode === "DAY_OF_MONTH" && (
            <div className="grid grid-cols-7 gap-1 sm:grid-cols-11">
              {Array.from({ length: 31 }, (_, idx) => idx + 1).map((day) => {
                const selected = value.daysOfMonth.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleDayOfMonth(day)}
                    className={cn(
                      "h-6 rounded border text-[10.5px] font-mono transition-colors",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Yearly Month & Day */}
      {showYearly && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-[11px]">Month</Label>
            <Select
              disabled={disabled}
              value={String(value.yearlyMonth)}
              onValueChange={(v) =>
                onChange({ ...value, yearlyMonth: Number.parseInt(v, 10) })
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTH_OPTIONS.map((m) => (
                  <SelectItem key={m.value} value={String(m.value)}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Day of month (1-31)</Label>
            <Input
              type="number"
              min={1}
              max={31}
              disabled={disabled}
              value={value.yearlyDay}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                onChange({
                  ...value,
                  yearlyDay:
                    Number.isFinite(n) && n >= 1 ? Math.min(31, n) : 1,
                });
              }}
              className="h-8 text-xs"
            />
          </div>
        </div>
      )}

      {/* Generation Behavior + Timezone + End Condition */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-[11px]">When to generate next task</Label>
          <Select
            disabled={disabled}
            value={value.strategy}
            onValueChange={(v) =>
              onChange({ ...value, strategy: v as RecurrenceGenerationStrategy })
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ON_SCHEDULE">On schedule</SelectItem>
              <SelectItem value="WHEN_COMPLETED">When completed</SelectItem>
              <SelectItem value="BEFORE_DUE_DATE">
                Days before due date
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {value.strategy === "BEFORE_DUE_DATE" ? (
          <div className="space-y-1">
            <Label className="text-[11px]">Days before due date</Label>
            <Input
              type="number"
              min={1}
              max={365}
              disabled={disabled}
              value={value.daysBeforeDue}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                onChange({
                  ...value,
                  daysBeforeDue:
                    Number.isFinite(n) && n >= 1 ? Math.min(365, n) : 1,
                });
              }}
              className="h-8 text-xs"
            />
          </div>
        ) : value.frequency !== "CUSTOM" ? (
          <div className="space-y-1">
            <Label className="text-[11px]">Timezone</Label>
            <Select
              disabled={disabled}
              value={value.timezone}
              onValueChange={(v) => onChange({ ...value, timezone: v })}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tzOptions.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      {/* End Condition */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-[11px]">Ends</Label>
          <Select
            disabled={disabled}
            value={value.endType}
            onValueChange={(v) =>
              onChange({ ...value, endType: v as RecurrenceEndType })
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NEVER">Never</SelectItem>
              <SelectItem value="END_DATE">On end date</SelectItem>
              <SelectItem value="AFTER_OCCURRENCES">
                After N occurrences
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {value.endType === "END_DATE" && (
          <div className="space-y-1">
            <Label className="text-[11px]">End date</Label>
            <Input
              type="date"
              disabled={disabled}
              min={value.startDateYmd || undefined}
              value={value.endDateYmd}
              onChange={(e) =>
                onChange({ ...value, endDateYmd: e.target.value })
              }
              className="h-8 text-xs"
            />
          </div>
        )}

        {value.endType === "AFTER_OCCURRENCES" && (
          <div className="space-y-1">
            <Label className="text-[11px]">Max occurrences</Label>
            <Input
              type="number"
              min={1}
              max={1000}
              disabled={disabled}
              value={value.maxOccurrences}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                onChange({
                  ...value,
                  maxOccurrences:
                    Number.isFinite(n) && n >= 1 ? Math.min(1000, n) : 1,
                });
              }}
              className="h-8 text-xs"
            />
          </div>
        )}
      </div>

      {showCopySubtasks && (
        <label className="flex items-center gap-2 pt-0.5 text-xs text-muted-foreground">
          <Checkbox
            disabled={disabled}
            checked={value.copySubtasks}
            onCheckedChange={(checked) =>
              onChange({ ...value, copySubtasks: checked === true })
            }
          />
          <span>Copy subtasks onto each generated occurrence (unchecked cleanly)</span>
        </label>
      )}
    </div>
  );
}
