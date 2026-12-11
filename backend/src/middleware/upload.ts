import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { env } from "../config/env.js";
import { AppError, ErrorCode } from "../shared/errors/app-error.js";

export const ALLOWED_MIME_TO_EXTENSIONS: Record<string, readonly string[]> = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"],
  "text/plain": [".txt"],
  "text/csv": [".csv"],
  "application/json": [".json"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    ".docx",
  ],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
    ".xlsx",
  ],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [
    ".pptx",
  ],
  "application/zip": [".zip"],
};

export const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".html",
  ".htm",
  ".xhtml",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".tsx",
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".com",
  ".msi",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".php",
  ".py",
  ".rb",
  ".pl",
]);

export function verifyFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length === 0) return false;

  switch (mimeType) {
    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case "image/jpeg":
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    case "image/webp":
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "application/pdf":
      return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    case "application/zip":
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
        (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
      );
    case "text/plain":
    case "text/csv":
    case "application/json":
      // Disallow NUL bytes in text-based uploads
      return !buffer.includes(0x00);
    default:
      return false;
  }
}

const multerInstance = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();

    if (BLOCKED_EXTENSIONS.has(ext)) {
      callback(
        new AppError(
          `File extension "${ext}" is not permitted for security reasons.`,
          400,
          ErrorCode.UNSUPPORTED_MEDIA_TYPE
        )
      );
      return;
    }

    const allowedExts = ALLOWED_MIME_TO_EXTENSIONS[file.mimetype];
    if (!allowedExts || !allowedExts.includes(ext)) {
      callback(
        new AppError(
          `Unsupported file type (${file.mimetype || "unknown"} / ${ext || "no extension"}).`,
          400,
          ErrorCode.UNSUPPORTED_MEDIA_TYPE
        )
      );
      return;
    }

    callback(null, true);
  },
});

const rawSingleUpload = multerInstance.single("file");

export function uploadSingleFile(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  rawSingleUpload(req, res, (err: unknown) => {
    if (err) {
      next(err);
      return;
    }

    if (!req.file) {
      next(AppError.badRequest("A file upload in field \"file\" is required."));
      return;
    }

    if (!verifyFileMagicBytes(req.file.buffer, req.file.mimetype)) {
      next(
        new AppError(
          "Uploaded file content does not match its declared MIME type.",
          400,
          ErrorCode.UNSUPPORTED_MEDIA_TYPE
        )
      );
      return;
    }

    next();
  });
}
