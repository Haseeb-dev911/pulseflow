"use client";

import * as React from "react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Eye,
  GripVertical,
  Palette,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { Form, FormField, FormFieldType, List, Space } from "@/types";
import type { CreateFormInput } from "../services/form-service";
import { FormRenderer } from "./form-renderer";

const FIELD_PALETTE: Array<{ type: FormFieldType; label: string }> = [
  { type: "SHORT_TEXT", label: "Short Text" },
  { type: "LONG_TEXT", label: "Long Text" },
  { type: "EMAIL", label: "Email" },
  { type: "NUMBER", label: "Number" },
  { type: "PHONE", label: "Phone" },
  { type: "URL", label: "URL" },
  { type: "DATE", label: "Date" },
  { type: "DROPDOWN", label: "Dropdown" },
  { type: "MULTI_SELECT", label: "Multi-Select" },
  { type: "RADIO", label: "Radio Group" },
  { type: "CHECKBOX", label: "Checkbox" },
  { type: "YES_NO", label: "Yes / No" },
  { type: "PRIORITY", label: "Priority" },
  { type: "FILE_UPLOAD", label: "File Upload" },
];

const ACCENT_PRESETS = [
  "#6366f1",
  "#4f46e5",
  "#059669",
  "#0ea5e9",
  "#d97706",
  "#e11d48",
];

interface FormBuilderSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form?: Form | null;
  spaces: Space[];
  lists: List[];
  onSave: (payload: CreateFormInput, existingId?: string) => Promise<void>;
}

export function FormBuilderSheet(props: FormBuilderSheetProps) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && (
        <FormBuilderInner
          key={`${props.form?.id ?? "new"}-${props.form?.updatedAt ?? "0"}`}
          {...props}
        />
      )}
    </Sheet>
  );
}

function FormBuilderInner({
  onOpenChange,
  form,
  spaces,
  lists,
  onSave,
}: FormBuilderSheetProps) {
  const defaultSpaceId = form?.spaceId ?? spaces[0]?.id ?? "";
  const defaultListId =
    form?.targetListId ??
    lists.find((l) => l.spaceId === defaultSpaceId)?.id ??
    lists[0]?.id ??
    "";

  const [mode, setMode] = React.useState<"BUILD" | "PREVIEW">("BUILD");
  const [title, setTitle] = React.useState(form?.title ?? "");
  const [description, setDescription] = React.useState(form?.description ?? "");
  const [spaceId, setSpaceId] = React.useState(defaultSpaceId);
  const [targetListId, setTargetListId] = React.useState(defaultListId);
  const [publicSlug, setPublicSlug] = React.useState(form?.publicSlug ?? "");
  const [accentColor, setAccentColor] = React.useState(
    form?.accentColor ?? "#6366f1"
  );
  const [confirmationMessage, setConfirmationMessage] = React.useState(
    form?.confirmationMessage ?? "Thank you! Your submission has been received."
  );
  const [isActive, setIsActive] = React.useState(form?.isActive ?? true);
  const [isPublished, setIsPublished] = React.useState(
    form?.isPublished ?? false
  );
  const [autoCreateTask, setAutoCreateTask] = React.useState(
    form?.autoCreateTask ?? true
  );
  const [fields, setFields] = React.useState<FormField[]>(form?.fields ?? []);
  const [selectedFieldId, setSelectedFieldId] = React.useState<string | null>(
    form?.fields[0]?.id ?? null
  );
  const [saving, setSaving] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const spaceLists = React.useMemo(
    () => lists.filter((l) => l.spaceId === spaceId),
    [lists, spaceId]
  );

  const selectedField = React.useMemo(
    () => fields.find((f) => f.id === selectedFieldId) ?? null,
    [fields, selectedFieldId]
  );

  const addField = (type: FormFieldType) => {
    const id = `fld-${crypto.randomUUID().slice(0, 8)}`;
    const needsOptions =
      type === "SELECT" ||
      type === "DROPDOWN" ||
      type === "MULTI_SELECT" ||
      type === "RADIO";
    const meta = FIELD_PALETTE.find((p) => p.type === type);
    const nextField: FormField = {
      id,
      label: meta?.label ?? "New Field",
      type,
      required: false,
      placeholder: "",
      ...(needsOptions ? { options: ["Option 1", "Option 2"] } : {}),
    };
    setFields((prev) => [...prev, nextField]);
    setSelectedFieldId(id);
  };

  const updateField = (id: string, patch: Partial<FormField>) => {
    setFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
    );
  };

  const removeField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (selectedFieldId === id) setSelectedFieldId(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setFields((prev) => {
      const oldIdx = prev.findIndex((f) => f.id === active.id);
      const newIdx = prev.findIndex((f) => f.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error("Form title must be at least 2 characters.");
      return;
    }
    if (!spaceId || !targetListId) {
      toast.error("Please select a target Space and List.");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          spaceId,
          targetListId,
          title: title.trim(),
          description: description.trim(),
          ...(publicSlug.trim() ? { publicSlug: publicSlug.trim() } : {}),
          accentColor,
          confirmationMessage: confirmationMessage.trim(),
          isActive,
          isPublished,
          autoCreateTask,
          fields,
        },
        form?.id
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not save this form."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetContent className="sm:max-w-5xl w-full overflow-y-auto">
      <SheetHeader>
        <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
          <div>
            <SheetTitle>
              {form ? `Edit Form: ${form.title}` : "Dynamic Form Builder"}
            </SheetTitle>
            <SheetDescription>
              Drag fields to reorder, map properties to PulseFlow tasks, and
              preview before publishing.
            </SheetDescription>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode("BUILD")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium",
                mode === "BUILD"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground"
              )}
            >
              <Settings2 className="size-3.5" />
              <span>Builder</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("PREVIEW")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium",
                mode === "PREVIEW"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground"
              )}
            >
              <Eye className="size-3.5" />
              <span>Live Preview</span>
            </button>
          </div>
        </div>
      </SheetHeader>

      {mode === "PREVIEW" ? (
        <div className="mx-auto mt-6 max-w-2xl pb-8">
          <FormRenderer
            title={title}
            description={description}
            accentColor={accentColor}
            confirmationMessage={confirmationMessage}
            fields={fields}
            previewMode
          />
        </div>
      ) : (
        <form onSubmit={handleSave} className="mt-5 space-y-5 pb-6">
          {/* Metadata & Routing */}
          <div className="grid gap-3 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Form Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Bug Intake & Triage"
                className="h-8 text-xs"
                required
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Space</Label>
              <Select
                value={spaceId}
                onValueChange={(v) => {
                  setSpaceId(v);
                  const first = lists.find((l) => l.spaceId === v);
                  if (first) setTargetListId(first.id);
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {spaces.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Target List</Label>
              <Select value={targetListId} onValueChange={setTargetListId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {spaceLists.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Description</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Instructions shown to submitters"
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Public URL Slug (optional)</Label>
              <Input
                value={publicSlug}
                onChange={(e) =>
                  setPublicSlug(
                    e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")
                  )
                }
                placeholder="bug-intake"
                className="h-8 font-mono text-xs"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Confirmation Message</Label>
              <Input
                value={confirmationMessage}
                onChange={(e) => setConfirmationMessage(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="flex items-center gap-1 text-xs">
                <Palette className="size-3" /> Accent Color
              </Label>
              <div className="flex items-center gap-1.5 pt-1">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAccentColor(hex)}
                    className={cn(
                      "size-6 rounded-full border-2 transition-transform",
                      accentColor === hex
                        ? "scale-110 border-foreground"
                        : "border-transparent"
                    )}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 sm:col-span-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={isActive}
                  onCheckedChange={(v) => setIsActive(Boolean(v))}
                />
                <span>Accepting submissions (Active)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={isPublished}
                  onCheckedChange={(v) => setIsPublished(Boolean(v))}
                />
                <span>Published publicly (/f/slug)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={autoCreateTask}
                  onCheckedChange={(v) => setAutoCreateTask(Boolean(v))}
                />
                <span>Auto-create PulseFlow task on submit</span>
              </label>
            </div>
          </div>

          {/* 3-Column Drag-and-Drop Builder */}
          <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)_270px]">
            {/* Palette */}
            <div className="rounded-xl border border-border bg-card p-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Add Fields
              </p>
              <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
                {FIELD_PALETTE.map((item) => (
                  <Button
                    key={item.type}
                    type="button"
                    variant="outline"
                    size="xs"
                    className="justify-start text-xs"
                    onClick={() => addField(item.type)}
                  >
                    <Plus className="size-3 text-primary" />
                    <span className="truncate">{item.label}</span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Sortable Field List */}
            <div className="rounded-xl border border-border bg-card p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Form Canvas ({fields.length} fields)
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Drag handle to reorder
                </span>
              </div>

              {fields.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-14 text-center text-xs text-muted-foreground">
                  Click any field type on the left to add it to your form.
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={fields.map((f) => f.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {fields.map((field) => (
                        <SortableFieldRow
                          key={field.id}
                          field={field}
                          selected={field.id === selectedFieldId}
                          onSelect={() => setSelectedFieldId(field.id)}
                          onDelete={() => removeField(field.id)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>

            {/* Field Settings Inspector */}
            <div className="rounded-xl border border-border bg-card p-3 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Field Inspector
              </p>
              {!selectedField ? (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  Select a field on the canvas to configure labels, validation,
                  and task mapping.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Label</Label>
                    <Input
                      value={selectedField.label}
                      onChange={(e) =>
                        updateField(selectedField.id, { label: e.target.value })
                      }
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Helper Text</Label>
                    <Input
                      value={selectedField.description ?? ""}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          description: e.target.value,
                        })
                      }
                      placeholder="Optional hint"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Placeholder</Label>
                    <Input
                      value={selectedField.placeholder ?? ""}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          placeholder: e.target.value,
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={selectedField.required}
                      onCheckedChange={(v) =>
                        updateField(selectedField.id, { required: Boolean(v) })
                      }
                    />
                    <span>Required field</span>
                  </label>

                  {(selectedField.type === "SELECT" ||
                    selectedField.type === "DROPDOWN" ||
                    selectedField.type === "MULTI_SELECT" ||
                    selectedField.type === "RADIO") && (
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        Options (one per line)
                      </Label>
                      <Textarea
                        value={(selectedField.options ?? []).join("\n")}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            options: e.target.value
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        rows={4}
                        className="text-xs"
                      />
                    </div>
                  )}

                  {(selectedField.type === "SHORT_TEXT" ||
                    selectedField.type === "LONG_TEXT") && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Min Len</Label>
                        <Input
                          type="number"
                          value={selectedField.validation?.minLength ?? ""}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              validation: {
                                ...selectedField.validation,
                                minLength: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              },
                            })
                          }
                          className="h-7 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Max Len</Label>
                        <Input
                          type="number"
                          value={selectedField.validation?.maxLength ?? ""}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              validation: {
                                ...selectedField.validation,
                                maxLength: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              },
                            })
                          }
                          className="h-7 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {selectedField.type === "NUMBER" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Min Value</Label>
                        <Input
                          type="number"
                          value={selectedField.validation?.min ?? ""}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              validation: {
                                ...selectedField.validation,
                                min: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              },
                            })
                          }
                          className="h-7 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Max Value</Label>
                        <Input
                          type="number"
                          value={selectedField.validation?.max ?? ""}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              validation: {
                                ...selectedField.validation,
                                max: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              },
                            })
                          }
                          className="h-7 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-[11px]">Map to Task Field</Label>
                    <Select
                      value={selectedField.mapsToTaskProperty ?? "NONE"}
                      onValueChange={(v) =>
                        updateField(selectedField.id, {
                          mapsToTaskProperty:
                            v === "NONE"
                              ? undefined
                              : (v as FormField["mapsToTaskProperty"]),
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">Do not map</SelectItem>
                        <SelectItem value="title">Task Title</SelectItem>
                        <SelectItem value="description">
                          Task Description
                        </SelectItem>
                        <SelectItem value="priority">Task Priority</SelectItem>
                        <SelectItem value="dueDate">Task Due Date</SelectItem>
                        <SelectItem value="tags">Task Tags</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : form ? "Update form" : "Create form"}
            </Button>
          </div>
        </form>
      )}
    </SheetContent>
  );
}

function SortableFieldRow({
  field,
  selected,
  onSelect,
  onDelete,
}: {
  field: FormField;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: field.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 transition-colors",
        selected
          ? "border-primary/60 bg-accent/50"
          : "border-border bg-background hover:bg-muted/40"
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="cursor-grab text-muted-foreground hover:text-foreground"
          title="Drag to reorder"
        >
          <GripVertical className="size-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-medium text-foreground">
              {field.label}
            </span>
            {field.required && (
              <span className="text-xs font-bold text-destructive">*</span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <Badge variant="outline" className="text-[10px]">
              {field.type}
            </Badge>
            {field.mapsToTaskProperty && (
              <Badge variant="secondary" className="text-[10px]">
                → {field.mapsToTaskProperty}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="text-muted-foreground hover:text-destructive"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
      >
        <Trash2 className="size-3.5" />
      </Button>
    </div>
  );
}
