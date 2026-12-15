import { describe, expect, it } from "vitest";
import {
  evaluateCondition,
  readFieldPath,
} from "../../src/modules/automations/conditions/condition-evaluator.js";

describe("Automation Condition Evaluator (Unit)", () => {
  it("evaluates is, isNot, contains, notContains, gt, lt, isEmpty, isNotEmpty", () => {
    const ctx = {
      task: {
        priority: "URGENT",
        title: "Production API Timeout",
        tags: ["backend", "urgent"],
        estimatedMinutes: 120,
        assigneeIds: [],
        description: "Investigate outage",
      },
    };

    expect(
      evaluateCondition({ field: "task.priority", operator: "is", value: "urgent" }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.priority", operator: "isNot", value: "LOW" }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.title", operator: "contains", value: "timeout" }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.tags", operator: "contains", value: "backend" }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.tags", operator: "notContains", value: "blocked" }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.estimatedMinutes", operator: "gt", value: 60 }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.estimatedMinutes", operator: "lt", value: 60 }, ctx)
    ).toBe(false);
    expect(
      evaluateCondition({ field: "task.assigneeIds", operator: "isEmpty" }, ctx)
    ).toBe(true);
    expect(
      evaluateCondition({ field: "task.description", operator: "isNotEmpty" }, ctx)
    ).toBe(true);
  });

  it("evaluates before, after, changedTo, and nested AND / OR combinators", () => {
    const ctx = {
      task: {
        dueDate: "2026-12-20T00:00:00.000Z",
        priority: "URGENT",
        statusCategory: "REVIEW",
      },
      previous: {
        priority: "NORMAL",
        statusCategory: "ACTIVE",
      },
      changedFields: ["priority", "statusId"],
    };

    expect(
      evaluateCondition(
        {
          and: [
            { field: "task.dueDate", operator: "before", value: "2026-12-25T00:00:00.000Z" },
            { field: "task.dueDate", operator: "after", value: "2026-12-10T00:00:00.000Z" },
            {
              or: [
                {
                  field: "task.priority",
                  operator: "changedTo",
                  value: "URGENT",
                  previousField: "previous.priority",
                },
                { field: "task.priority", operator: "is", value: "LOW" },
              ],
            },
          ],
        },
        ctx
      )
    ).toBe(true);

    // Fails changedTo when value did not actually change
    expect(
      evaluateCondition(
        {
          field: "task.priority",
          operator: "changedTo",
          value: "URGENT",
          previousField: "previous.priority",
        },
        {
          task: { priority: "URGENT" },
          previous: { priority: "URGENT" },
        }
      )
    ).toBe(false);
  });

  it("blocks prototype-chain property lookups safely", () => {
    const obj = { safe: { name: "PulseFlow" } };
    expect(readFieldPath(obj, "safe.name")).toBe("PulseFlow");
    expect(readFieldPath(obj, "__proto__.polluted")).toBeUndefined();
    expect(readFieldPath(obj, "constructor.prototype")).toBeUndefined();
  });
});
