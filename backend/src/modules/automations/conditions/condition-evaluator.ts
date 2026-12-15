export type ConditionOperator =
  | "is"
  | "isNot"
  | "contains"
  | "notContains"
  | "gt"
  | "lt"
  | "isEmpty"
  | "isNotEmpty"
  | "before"
  | "after"
  | "changedTo";

export interface LeafCondition {
  field: string;
  operator: ConditionOperator;
  value?: unknown;
  /** Optional previous field path used by `changedTo` (defaults to `previous.<leafField>`). */
  previousField?: string;
}

export type ConditionNode =
  | LeafCondition
  | { and: ConditionNode[] }
  | { or: ConditionNode[] };

const FORBIDDEN_PATH_SEGMENTS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

export function readFieldPath(
  source: Record<string, unknown>,
  fieldPath: string
): unknown {
  const parts = fieldPath.split(".").filter(Boolean);
  let current: unknown = source;

  for (const part of parts) {
    if (FORBIDDEN_PATH_SEGMENTS.has(part)) return undefined;
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    const obj = current as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(obj, part)) {
      return undefined;
    }
    current = obj[part];
  }

  return current;
}

function isValueEmpty(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === "string") return val.trim().length === 0;
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === "object") return Object.keys(val).length === 0;
  return false;
}

function toComparableNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim().length > 0) {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toTimestampMs(val: unknown): number | null {
  if (val instanceof Date) {
    return Number.isFinite(val.getTime()) ? val.getTime() : null;
  }
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim().length > 0) {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeText(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.toLowerCase();
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val).toLowerCase();
  }
  return "";
}

function matchesContains(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(actual)) {
    const expectedNorm = normalizeText(expected);
    return actual.some((item) => {
      if (item === expected) return true;
      return normalizeText(item) === expectedNorm;
    });
  }
  const actualText = normalizeText(actual);
  const needle = normalizeText(expected);
  if (!needle) return false;
  return actualText.includes(needle);
}

function areValuesEqual(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (typeof actual === "string" && typeof expected === "string") {
    return actual.toLowerCase() === expected.toLowerCase();
  }
  return false;
}

function evaluateLeafCondition(
  leaf: LeafCondition,
  context: Record<string, unknown>
): boolean {
  const actual = readFieldPath(context, leaf.field);

  switch (leaf.operator) {
    case "is":
      return areValuesEqual(actual, leaf.value);

    case "isNot":
      return !areValuesEqual(actual, leaf.value);

    case "contains":
      return matchesContains(actual, leaf.value);

    case "notContains":
      return !matchesContains(actual, leaf.value);

    case "gt": {
      const a = toComparableNumber(actual);
      const b = toComparableNumber(leaf.value);
      return a !== null && b !== null && a > b;
    }

    case "lt": {
      const a = toComparableNumber(actual);
      const b = toComparableNumber(leaf.value);
      return a !== null && b !== null && a < b;
    }

    case "isEmpty":
      return isValueEmpty(actual);

    case "isNotEmpty":
      return !isValueEmpty(actual);

    case "before": {
      const a = toTimestampMs(actual);
      const b = toTimestampMs(leaf.value);
      return a !== null && b !== null && a < b;
    }

    case "after": {
      const a = toTimestampMs(actual);
      const b = toTimestampMs(leaf.value);
      return a !== null && b !== null && a > b;
    }

    case "changedTo": {
      if (!areValuesEqual(actual, leaf.value)) {
        return false;
      }
      const leafName = leaf.field.split(".").pop() ?? leaf.field;
      const prevPath = leaf.previousField ?? `previous.${leafName}`;
      const previous = readFieldPath(context, prevPath);
      if (previous === undefined) {
        // Explicit `changedFields` array check when partial diff only includes changed keys
        const changedFields = readFieldPath(context, "changedFields");
        if (Array.isArray(changedFields)) {
          return changedFields.includes(leafName);
        }
        return false;
      }
      return !areValuesEqual(previous, leaf.value);
    }

    default:
      return false;
  }
}

export function evaluateCondition(
  node: ConditionNode | undefined,
  context: Record<string, unknown>
): boolean {
  if (!node) return true;

  if ("and" in node) {
    return node.and.every((child) => evaluateCondition(child, context));
  }
  if ("or" in node) {
    return node.or.some((child) => evaluateCondition(child, context));
  }

  return evaluateLeafCondition(node, context);
}
