"use client";

import * as React from "react";
import { CheckCircle2, FileUp, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import type { FormField } from "@/types";

interface FormRendererProps {
  title: string;
  description?: string;
  accentColor?: string;
  confirmationMessage?: string;
  fields: FormField[];
  previewMode?: boolean;
  onUploadFile?: (
    file: File
  ) => Promise<{ id: string; name: string; sizeBytes: number }>;
  onSubmit?: (payload: {
    submitterName?: string;
    submitterEmail?: string;
    answers: Record<string, unknown>;
  }) => Promise<{ confirmationMessage?: string; taskKey?: string } | void>;
}

export function FormRenderer({
  title,
  description,
  accentColor = "#6366f1",
  confirmationMessage = "Thank you! Your submission has been received.",
  fields,
  previewMode = false,
  onUploadFile,
  onSubmit,
}: FormRendererProps) {
  const [submitterName, setSubmitterName] = React.useState("");
  const [submitterEmail, setSubmitterEmail] = React.useState("");
  const [answers, setAnswers] = React.useState<Record<string, unknown>>({});
  const [uploadedNames, setUploadedNames] = React.useState<
    Record<string, string>
  >({});
  const [uploadingFieldId, setUploadingFieldId] = React.useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedResult, setSubmittedResult] = React.useState<{
    message: string;
    taskKey?: string;
  } | null>(null);

  const setAnswer = (fieldId: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleFilePick = async (fieldId: string, file: File) => {
    if (previewMode || !onUploadFile) {
      setUploadedNames((prev) => ({ ...prev, [fieldId]: file.name }));
      setAnswer(fieldId, "preview-upload");
      return;
    }
    setUploadingFieldId(fieldId);
    try {
      const uploaded = await onUploadFile(file);
      setAnswer(fieldId, uploaded.id);
      setUploadedNames((prev) => ({ ...prev, [fieldId]: uploaded.name }));
      toast.success(`Uploaded "${uploaded.name}" cleanly.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! File upload failed."
      );
    } finally {
      setUploadingFieldId(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewMode) {
      toast.info("Live preview mode — submissions are disabled here.");
      return;
    }
    if (!onSubmit) return;
    setSubmitting(true);
    try {
      const res = await onSubmit({
        ...(submitterName.trim() ? { submitterName: submitterName.trim() } : {}),
        ...(submitterEmail.trim()
          ? { submitterEmail: submitterEmail.trim() }
          : {}),
        answers,
      });
      setSubmittedResult({
        message: res?.confirmationMessage || confirmationMessage,
        taskKey: res?.taskKey,
      });
      setAnswers({});
      setUploadedNames({});
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Please check all required fields and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-4">
        <div
          className="mx-auto flex size-12 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: accentColor }}
        >
          <CheckCircle2 className="size-6" />
        </div>
        <h2 className="font-heading text-xl font-bold text-foreground">
          {submittedResult.message}
        </h2>
        {submittedResult.taskKey && (
          <p className="text-xs text-muted-foreground">
            Reference ID:{" "}
            <span className="font-mono font-semibold text-foreground">
              {submittedResult.taskKey}
            </span>
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSubmittedResult(null)}
        >
          Submit another response
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleFormSubmit}
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      <div className="h-2 w-full" style={{ backgroundColor: accentColor }} />
      <div className="space-y-6 p-6 sm:p-8">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading text-xl font-bold text-foreground">
              {title || "Untitled Form"}
            </h1>
            {previewMode && <Badge variant="secondary">Live Preview</Badge>}
          </div>
          {description && (
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>

        <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">Your Name (optional)</Label>
            <Input
              value={submitterName}
              onChange={(e) => setSubmitterName(e.target.value)}
              placeholder="Alex Rivera"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Your Email (optional)</Label>
            <Input
              type="email"
              value={submitterEmail}
              onChange={(e) => setSubmitterEmail(e.target.value)}
              placeholder="alex@company.com"
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="space-y-4">
          {fields.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
              Add fields in the Form Builder to see them rendered here.
            </p>
          ) : (
            fields.map((field) => (
              <div key={field.id} className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-xs font-medium">
                  <span>{field.label}</span>
                  {field.required && (
                    <span className="text-destructive" title="Required">
                      *
                    </span>
                  )}
                </Label>
                {field.description && (
                  <p className="text-[11px] text-muted-foreground">
                    {field.description}
                  </p>
                )}

                {renderFieldInput({
                  field,
                  value: answers[field.id],
                  onChange: (val) => setAnswer(field.id, val),
                  uploadedName: uploadedNames[field.id],
                  isUploading: uploadingFieldId === field.id,
                  onPickFile: (f) => void handleFilePick(field.id, f),
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            disabled={submitting || Boolean(uploadingFieldId)}
            style={{ backgroundColor: accentColor }}
            className="text-white hover:opacity-90"
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            <span>{submitting ? "Submitting…" : "Submit"}</span>
          </Button>
        </div>
      </div>
    </form>
  );
}

function renderFieldInput({
  field,
  value,
  onChange,
  uploadedName,
  isUploading,
  onPickFile,
}: {
  field: FormField;
  value: unknown;
  onChange: (val: unknown) => void;
  uploadedName?: string;
  isUploading: boolean;
  onPickFile: (file: File) => void;
}) {
  switch (field.type) {
    case "LONG_TEXT":
      return (
        <Textarea
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "Enter details…"}
          rows={3}
          required={field.required}
          className="text-sm"
        />
      );
    case "EMAIL":
      return (
        <Input
          type="email"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "name@example.com"}
          required={field.required}
        />
      );
    case "NUMBER":
      return (
        <Input
          type="number"
          value={value === undefined || value === null ? "" : String(value)}
          min={field.validation?.min}
          max={field.validation?.max}
          onChange={(e) =>
            onChange(e.target.value === "" ? "" : Number(e.target.value))
          }
          placeholder={field.placeholder || "0"}
          required={field.required}
        />
      );
    case "PHONE":
      return (
        <Input
          type="tel"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "+1 (555) 123-4567"}
          required={field.required}
        />
      );
    case "URL":
      return (
        <Input
          type="url"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "https://example.com"}
          required={field.required}
        />
      );
    case "DATE":
      return (
        <Input
          type="date"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
        />
      );
    case "PRIORITY":
      return (
        <Select
          value={String(value ?? "")}
          onValueChange={(v) => onChange(v)}
        >
          <SelectTrigger>
            <SelectValue placeholder={field.placeholder || "Select priority"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="URGENT">Urgent</SelectItem>
            <SelectItem value="HIGH">High</SelectItem>
            <SelectItem value="NORMAL">Normal</SelectItem>
            <SelectItem value="LOW">Low</SelectItem>
          </SelectContent>
        </Select>
      );
    case "SELECT":
    case "DROPDOWN":
      return (
        <Select
          value={String(value ?? "")}
          onValueChange={(v) => onChange(v)}
        >
          <SelectTrigger>
            <SelectValue placeholder={field.placeholder || "Choose an option"} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "RADIO":
      return (
        <div className="space-y-1.5 rounded-lg border border-border p-3">
          {(field.options ?? []).map((opt) => (
            <label
              key={opt}
              className="flex cursor-pointer items-center gap-2 text-xs"
            >
              <input
                type="radio"
                name={`radio-${field.id}`}
                checked={value === opt}
                onChange={() => onChange(opt)}
                className="accent-primary"
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      );
    case "MULTI_SELECT": {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="flex flex-wrap gap-2 rounded-lg border border-border p-3">
          {(field.options ?? []).map((opt) => {
            const checked = selected.includes(opt);
            return (
              <label
                key={opt}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted/40"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => {
                    const next = checked
                      ? selected.filter((s) => s !== opt)
                      : [...selected, opt];
                    onChange(next);
                  }}
                />
                <span>{opt}</span>
              </label>
            );
          })}
        </div>
      );
    }
    case "CHECKBOX":
      return (
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs">
          <Checkbox
            checked={value === true}
            onCheckedChange={(v) => onChange(Boolean(v))}
          />
          <span>{field.placeholder || "Yes, I agree / confirm"}</span>
        </label>
      );
    case "YES_NO":
      return (
        <div className="flex items-center gap-2">
          {[
            { label: "Yes", val: "Yes" },
            { label: "No", val: "No" },
          ].map((btn) => (
            <Button
              key={btn.label}
              type="button"
              size="xs"
              variant={value === btn.val ? "default" : "outline"}
              onClick={() => onChange(btn.val)}
            >
              {btn.label}
            </Button>
          ))}
        </div>
      );
    case "FILE_UPLOAD":
      return (
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2.5 text-xs hover:bg-muted/40">
          <span className="flex items-center gap-2 text-muted-foreground">
            {isUploading ? (
              <Loader2 className="size-4 animate-spin text-primary" />
            ) : (
              <FileUp className="size-4 text-primary" />
            )}
            <span>
              {uploadedName
                ? `Uploaded: ${uploadedName}`
                : isUploading
                  ? "Uploading securely to Cloudinary…"
                  : "Click to attach a file (PNG, JPG, PDF, DOCX, ZIP)"}
            </span>
          </span>
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onPickFile(f);
            }}
          />
        </label>
      );
    default:
      return (
        <Input
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "Enter text…"}
          minLength={field.validation?.minLength}
          maxLength={field.validation?.maxLength}
          required={field.required}
        />
      );
  }
}
