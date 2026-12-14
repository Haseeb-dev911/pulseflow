"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { resolveBackendMediaUrl } from "@/features/docs/services/doc-service";
import type { Form, FormSubmission, Task } from "@/types";
import * as formService from "../services/form-service";

interface FormSubmissionsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: Form | null;
  workspaceId: string;
  canManageForms: boolean;
  onTaskCreated: (task: Task) => void;
  onOpenTask: (taskId: string) => void;
}

export function FormSubmissionsSheet({
  open,
  onOpenChange,
  form,
  workspaceId,
  canManageForms,
  onTaskCreated,
  onOpenTask,
}: FormSubmissionsSheetProps) {
  const [submissions, setSubmissions] = React.useState<FormSubmission[]>([]);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<"ALL" | "LINKED" | "UNLINKED">("ALL");
  const [selectedSubmission, setSelectedSubmission] =
    React.useState<FormSubmission | null>(null);
  const [convertingId, setConvertingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !form || !workspaceId) return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return formService.listFormSubmissions(workspaceId, form.id, {
          limit: 50,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(filterMode === "LINKED"
            ? { hasTask: true }
            : filterMode === "UNLINKED"
              ? { hasTask: false }
              : {}),
        });
      })
      .then((res) => {
        if (active) {
          setSubmissions(res.items);
          setTotal(res.total);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, form, workspaceId, search, filterMode]);

  if (!form) return null;

  const handleConvert = async (subId: string) => {
    setConvertingId(subId);
    try {
      const res = await formService.convertSubmissionToTask(
        workspaceId,
        form.id,
        subId
      );
      setSubmissions((prev) =>
        prev.map((s) => (s.id === subId ? res.submission : s))
      );
      if (selectedSubmission?.id === subId) {
        setSelectedSubmission(res.submission);
      }
      onTaskCreated(res.task);
      toast.success(`Created task ${res.task.key} from submission.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not convert submission into a task."
      );
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-3xl w-full overflow-y-auto">
        <SheetHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <SheetTitle>Submissions: {form.title}</SheetTitle>
              <SheetDescription>
                Review incoming responses ({total} matching), download uploaded
                files, export CSV, or convert responses into PulseFlow tasks.
              </SheetDescription>
            </div>
            <a
              href={formService.getFormSubmissionsCsvExportUrl(
                workspaceId,
                form.id
              )}
              target="_blank"
              rel="noreferrer"
            >
              <Button type="button" size="xs" variant="outline">
                <Download className="size-3.5" />
                <span>Export CSV</span>
              </Button>
            </a>
          </div>
        </SheetHeader>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1 text-xs">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "LINKED", label: "Has Task" },
                { id: "UNLINKED", label: "Needs Task" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  filterMode === opt.id
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search answers or email…"
              className="h-7 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {loading ? (
            <div className="space-y-2">
              <div className="h-16 animate-pulse rounded-xl bg-muted" />
              <div className="h-16 animate-pulse rounded-xl bg-muted" />
            </div>
          ) : submissions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
              No submissions match your current filters.
            </p>
          ) : (
            submissions.map((sub) => {
              const isExpanded = selectedSubmission?.id === sub.id;
              return (
                <div
                  key={sub.id}
                  onClick={() =>
                    setSelectedSubmission(isExpanded ? null : sub)
                  }
                  className="cursor-pointer rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-primary/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {sub.submitterName ||
                            sub.submitterEmail ||
                            `Submission #${sub.id.slice(-6)}`}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {sub.source}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {sub.submitterEmail ? `${sub.submitterEmail} · ` : ""}
                        {new Date(sub.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {sub.createdTaskId ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="secondary"
                          onClick={() => onOpenTask(sub.createdTaskId!)}
                        >
                          <CheckCircle2 className="size-3 text-emerald-500" />
                          <span>Open Task</span>
                          <ExternalLink className="size-2.5" />
                        </Button>
                      ) : (
                        canManageForms && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={convertingId === sub.id}
                            onClick={() => void handleConvert(sub.id)}
                          >
                            <Sparkles className="size-3 text-primary" />
                            <span>
                              {convertingId === sub.id
                                ? "Creating…"
                                : "Convert to Task"}
                            </span>
                          </Button>
                        )
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 space-y-2 border-t border-border pt-3 text-xs">
                      {sub.answers.map((ans) => {
                        const fileVal =
                          typeof ans.value === "object" &&
                          ans.value !== null &&
                          "url" in ans.value
                            ? (ans.value as {
                                name?: string;
                                url: string;
                                sizeBytes?: number;
                              })
                            : null;

                        return (
                          <div
                            key={ans.fieldId}
                            className="grid gap-1 sm:grid-cols-[160px_minmax(0,1fr)]"
                          >
                            <span className="font-medium text-muted-foreground">
                              {ans.label}
                            </span>
                            <div className="text-foreground break-words">
                              {fileVal ? (
                                <a
                                  href={resolveBackendMediaUrl(fileVal.url)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-primary underline"
                                >
                                  <FileDown className="size-3.5" />
                                  <span>{fileVal.name ?? "Download file"}</span>
                                </a>
                              ) : Array.isArray(ans.value) ? (
                                ans.value.join(", ")
                              ) : (
                                String(ans.value ?? "—")
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
