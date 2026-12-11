import mongoose from "mongoose";

const DEFAULT_STRIPPED_FIELDS = new Set<string>([
  "_id",
  "__v",
  "passwordHash",
  "tokenHash",
  "otpHash",
  "storageKey",
]);

function isObjectIdLike(value: unknown): value is mongoose.Types.ObjectId {
  if (value instanceof mongoose.Types.ObjectId) {
    return true;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "_bsontype" in value &&
    (value as { _bsontype?: string })._bsontype === "ObjectId"
  ) {
    return true;
  }
  return false;
}

function serializeValue(
  value: unknown,
  strippedFields: ReadonlySet<string>
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (isObjectIdLike(value)) {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeValue(item, strippedFields));
  }

  if (typeof value === "object") {
    const raw =
      "toObject" in value && typeof (value as { toObject: unknown }).toObject === "function"
        ? ((value as { toObject: (opts?: unknown) => Record<string, unknown> }).toObject({
            virtuals: false,
            getters: false,
          }))
        : (value as Record<string, unknown>);

    const result: Record<string, unknown> = {};

    if ("_id" in raw && raw._id !== undefined && raw._id !== null) {
      result.id = isObjectIdLike(raw._id) ? raw._id.toString() : String(raw._id);
    }

    for (const [key, val] of Object.entries(raw)) {
      if (strippedFields.has(key)) {
        continue;
      }
      if (val === undefined) {
        continue;
      }
      result[key] = serializeValue(val, strippedFields);
    }

    return result;
  }

  return value;
}

/**
 * Converts a Mongoose document or lean object into a clean JSON DTO:
 * - Maps `_id` -> `id` (string)
 * - Formats Dates to ISO-8601 strings
 * - Converts nested ObjectIds to strings
 * - Strips internal/sensitive fields (`__v`, `passwordHash`, `tokenHash`, `otpHash`, `storageKey`, plus extra fields)
 */
export function serializeDocument<T = Record<string, unknown>>(
  doc: unknown,
  extraStripFields: readonly string[] = []
): T {
  const stripped =
    extraStripFields.length > 0
      ? new Set([...DEFAULT_STRIPPED_FIELDS, ...extraStripFields])
      : DEFAULT_STRIPPED_FIELDS;

  return serializeValue(doc, stripped) as T;
}

export function serializeMany<T = Record<string, unknown>>(
  docs: readonly unknown[],
  extraStripFields: readonly string[] = []
): T[] {
  return docs.map((doc) => serializeDocument<T>(doc, extraStripFields));
}
