"use client";

import * as React from "react";
import {
  Archive,
  ClipboardList,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  Inbox,
  Lock,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PermissionGuard, usePermission } from "@/features/permissions";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Form } from "@/types";
import * as formService from "../services/form-service";
import { FormBuilderSheet } from "./form-builder-sheet";
import { FormRenderer } from "./form-renderer";
import { FormSubmissionsSheet } from "./form-submissions-sheet";

export function FormsWorkspaceView() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const forms = useWorkspaceStore((s) => s.forms);
  const spaces = useWorkspaceStore((s) => s.spaces);
  const lists = useWorkspaceStore((s) => s.lists);
  const upsertFormFromSocket = useWorkspaceStore((s) => s.upsertFormFromSocket);
  const removeFormFromSocket = useWorkspaceStore((s) => s.removeFormFromSocket);
  const upsertTaskFromSocket = useWorkspaceStore((s) => s.upsertTaskFromSocket);

  const canViewForms = usePermission("form:view");
  const canManageForms = usePermission("form:manage");

  const [builderOpen, setBuilderOpen] = React.useState(false);
  const [editingForm, setEditingForm] = React.useState<Form | null>(null);
  const [submissionsForm, setSubmissionsForm] = React.useState<Form | null>(
    null
  );
  const [submitFormModal, setSubmitFormModal] = React.useState<Form | null>(
    null
  );
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    null
  );

  if (!canViewForms) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Forms"
          description="Structured intake forms that route submissions directly into workspace lists."
          icon={ClipboardList}
          badge="Intake"
        />
        <EmptyState
          icon={ClipboardList}
          title="Forms require Member access or higher"
          description="Your current role does not include form viewing permissions."
          actionLabel="Return to Home"
          actionHref="/home"
        />
      </div>
    );
  }

  const handleSaveForm = async (
    payload: formService.CreateFormInput,
    existingId?: string
  ) => {
    if (!activeWorkspaceId) return;
    if (existingId) {
      const updated = await formService.updateForm(
        activeWorkspaceId,
        existingId,
        payload
      );
      upsertFormFromSocket(updated);
      toast.success("Form updated.");
    } else {
      const created = await formService.createForm(activeWorkspaceId, payload);
      upsertFormFromSocket(created);
      toast.success("Form created.");
    }
  };

  const handleCopyPublicUrl = async (form: Form) => {
    const slug = form.publicSlug || form.id;
    const url = formService.getPublicFormPageUrl(slug);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Public form URL copied to clipboard.");
    } catch {
      toast.info(url);
    }
  };

  const handleTogglePublish = async (form: Form) => {
    if (!activeWorkspaceId) return;
    try {
      const updated = await formService.updateForm(activeWorkspaceId, form.id, {
        isPublished: !form.isPublished,
      });
      upsertFormFromSocket(updated);
      toast.success(
        updated.isPublished
          ? "Form published for external access."
          : "Form unpublished (private to workspace)."
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not toggle publish state."
      );
    }
  };

  const handleDeleteForm = async (formId: string) => {
    if (!activeWorkspaceId) return;
    try {
      await formService.deleteForm(activeWorkspaceId, formId);
      removeFormFromSocket(formId);
      toast.success("Form deleted.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not delete form."
      );
    }
  };

  const activeForms = forms.filter((f) => !f.isArchived);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Forms"
        description="Build custom intake forms, publish shareable URLs, and convert responses into tasks."
        icon={ClipboardList}
        badge="Intake"
        actions={
          <PermissionGuard permission="form:manage" mode="hide">
            <Button
              size="sm"
              onClick={() => {
                setEditingForm(null);
                setBuilderOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              <span>New form</span>
            </Button>
          </PermissionGuard>
        }
      />

      {activeForms.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No intake forms configured"
          description="Create dynamic drag-and-drop forms with public URLs and automatic task routing."
          actionLabel={canManageForms ? "Build first form" : undefined}
          onAction={
            canManageForms
              ? () => {
                  setEditingForm(null);
                  setBuilderOpen(true);
                }
              : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {activeForms.map((form) => {
            const targetList = lists.find((l) => l.id === form.targetListId);
            const publicUrlPath = `/f/${form.publicSlug || form.id}`;
            return (
              <div
                key={form.id}
                className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
              >
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: form.accentColor || "#6366f1" }}
                />
                <div className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-heading text-base font-semibold text-foreground">
                        {form.title}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">
                        {form.description || "No form description."}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge
                        variant={form.isPublished ? "default" : "outline"}
                        className="gap-1 text-[10px]"
                      >
                        {form.isPublished ? (
                          <>
                            <Globe className="size-2.5" />
                            <span>Published</span>
                          </>
                        ) : (
                          <>
                            <Lock className="size-2.5" />
                            <span>Private</span>
                          </>
                        )}
                      </Badge>
                      <Badge variant={form.isActive ? "secondary" : "outline"}>
                        {form.isActive ? "Active" : "Paused"}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>
                      Target list:{" "}
                      <strong className="font-medium text-foreground">
                        {targetList?.name ?? "List"}
                      </strong>
                    </span>
                    <span className="font-mono">
                      {form.fields.length} fields
                    </span>
                    <span className="font-mono">
                      {form.submissionCount} submissions
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={() => setSubmitFormModal(form)}
                    >
                      <Send className="size-3" />
                      <span>Fill form</span>
                    </Button>

                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setSubmissionsForm(form)}
                    >
                      <Inbox className="size-3" />
                      <span>Submissions</span>
                    </Button>

                    {form.isPublished && (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => void handleCopyPublicUrl(form)}
                        >
                          <Copy className="size-3" />
                          <span>Copy URL</span>
                        </Button>
                        <a
                          href={publicUrlPath}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Button type="button" size="xs" variant="ghost">
                            <ExternalLink className="size-3" />
                          </Button>
                        </a>
                      </>
                    )}

                    {canManageForms && (
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => void handleTogglePublish(form)}
                          title={
                            form.isPublished
                              ? "Unpublish public form"
                              : "Publish public form"
                          }
                        >
                          <Eye className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            setEditingForm(form);
                            setBuilderOpen(true);
                          }}
                          title="Edit form builder"
                        >
                          <Edit3 className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={async () => {
                            if (!activeWorkspaceId) return;
                            const updated = await formService.updateForm(
                              activeWorkspaceId,
                              form.id,
                              { isArchived: true }
                            );
                            upsertFormFromSocket(updated);
                            toast.success("Form archived.");
                          }}
                          title="Archive form"
                        >
                          <Archive className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteForm(form.id)}
                          title="Delete form"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <FormBuilderSheet
        open={builderOpen}
        onOpenChange={setBuilderOpen}
        form={editingForm}
        spaces={spaces}
        lists={lists}
        onSave={handleSaveForm}
      />

      <FormSubmissionsSheet
        open={Boolean(submissionsForm)}
        onOpenChange={(open) => {
          if (!open) setSubmissionsForm(null);
        }}
        form={submissionsForm}
        workspaceId={activeWorkspaceId ?? ""}
        canManageForms={canManageForms}
        onTaskCreated={(t) => upsertTaskFromSocket(t)}
        onOpenTask={(tid) => setSelectedTaskId(tid)}
      />

      <Dialog
        open={Boolean(submitFormModal)}
        onOpenChange={(open) => {
          if (!open) setSubmitFormModal(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Submit Internal Form</DialogTitle>
            <DialogDescription>
              Responses are validated on the backend and recorded directly into
              this workspace.
            </DialogDescription>
          </DialogHeader>
          {submitFormModal && activeWorkspaceId && (
            <FormRenderer
              title={submitFormModal.title}
              description={submitFormModal.description}
              accentColor={submitFormModal.accentColor}
              confirmationMessage={submitFormModal.confirmationMessage}
              fields={submitFormModal.fields}
              onUploadFile={(file) =>
                formService.uploadWorkspaceFormFile(
                  activeWorkspaceId,
                  submitFormModal.id,
                  file
                )
              }
              onSubmit={async (payload) => {
                const res = await formService.submitWorkspaceForm(
                  activeWorkspaceId,
                  submitFormModal.id,
                  payload
                );
                if (res.task) upsertTaskFromSocket(res.task);
                upsertFormFromSocket({
                  ...submitFormModal,
                  submissionCount: submitFormModal.submissionCount + 1,
                });
                return {
                  confirmationMessage: submitFormModal.confirmationMessage,
                  taskKey: res.task?.key,
                };
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <TaskDetailDialog
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />
    </div>
  );
}
