"use client";

import * as React from "react";
import { CircleDot, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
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
import { usePermission } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { CustomFieldType, Space, StatusCategory } from "@/types";
import { HIERARCHY_COLORS } from "./hierarchy-dialogs";

const STATUS_CATEGORIES: readonly { value: StatusCategory; label: string }[] = [
  { value: "NOT_STARTED", label: "Not Started" },
  { value: "ACTIVE", label: "Active" },
  { value: "REVIEW", label: "Review" },
  { value: "DONE", label: "Done" },
  { value: "CLOSED", label: "Closed" },
];

const FIELD_TYPES: readonly { value: CustomFieldType; label: string }[] = [
  { value: "TEXT", label: "Text" },
  { value: "NUMBER", label: "Number" },
  { value: "DROPDOWN", label: "Dropdown" },
  { value: "DATE", label: "Date" },
  { value: "CHECKBOX", label: "Checkbox" },
  { value: "URL", label: "URL" },
  { value: "CURRENCY", label: "Currency" },
];

export interface SpaceCustomizationPanelProps {
  space: Space;
}

export function SpaceCustomizationPanel({
  space,
}: SpaceCustomizationPanelProps) {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const statuses = useWorkspaceStore((state) => state.statuses);
  const customFields = useWorkspaceStore((state) => state.customFields);

  const createCustomStatus = useWorkspaceStore(
    (state) => state.createCustomStatus
  );
  const updateCustomStatus = useWorkspaceStore(
    (state) => state.updateCustomStatus
  );
  const deleteCustomStatus = useWorkspaceStore(
    (state) => state.deleteCustomStatus
  );

  const createCustomField = useWorkspaceStore(
    (state) => state.createCustomField
  );
  const deleteCustomField = useWorkspaceStore(
    (state) => state.deleteCustomField
  );

  const canUpdateSpace = usePermission("space:update");
  const canManageSettings = usePermission("settings:manage");
  const canManage = canUpdateSpace || canManageSettings;

  // New status form state
  const [statusName, setStatusName] = React.useState("");
  const [statusCategory, setStatusCategory] =
    React.useState<StatusCategory>("ACTIVE");
  const [statusColor, setStatusColor] = React.useState<string>(
    HIERARCHY_COLORS[0]
  );

  // New custom field form state
  const [fieldName, setFieldName] = React.useState("");
  const [fieldType, setFieldType] = React.useState<CustomFieldType>("TEXT");
  const [fieldScope, setFieldScope] = React.useState<"space" | "workspace">(
    "space"
  );
  const [fieldOptionsCsv, setFieldOptionsCsv] = React.useState("");
  const [fieldRequired, setFieldRequired] = React.useState(false);

  const scopedStatuses = React.useMemo(
    () =>
      statuses.filter((s) => !s.spaceId || s.spaceId === space.id),
    [statuses, space.id]
  );

  const scopedFields = React.useMemo(
    () =>
      customFields.filter(
        (cf) => !cf.spaceId || cf.spaceId === space.id
      ),
    [customFields, space.id]
  );

  const handleAddStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activeWorkspaceId || !statusName.trim()) return;
    const created = await createCustomStatus({
      workspaceId: activeWorkspaceId,
      spaceId: space.id,
      name: statusName.trim(),
      color: statusColor,
      category: statusCategory,
    });
    setStatusName("");
    toast.success(`Added status "${created.name}"`);
  };

  const handleAddField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activeWorkspaceId || !fieldName.trim()) return;
    const options =
      fieldType === "DROPDOWN"
        ? fieldOptionsCsv
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((label, idx) => ({
              id: `opt-${Date.now()}-${idx}`,
              label,
              color: HIERARCHY_COLORS[idx % HIERARCHY_COLORS.length],
            }))
        : undefined;

    const created = await createCustomField({
      workspaceId: activeWorkspaceId,
      spaceId: fieldScope === "space" ? space.id : undefined,
      name: fieldName.trim(),
      type: fieldType,
      required: fieldRequired,
      options,
    });
    setFieldName("");
    setFieldOptionsCsv("");
    setFieldRequired(false);
    toast.success(`Added custom field "${created.name}"`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Custom Statuses */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CircleDot className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Workflow statuses ({scopedStatuses.length})
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Workspace &amp; {space.name}
          </span>
        </div>

        <div className="divide-y divide-border rounded-lg border border-border">
          {scopedStatuses.map((status) => (
            <div
              key={status.id}
              className="flex items-center justify-between gap-3 px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: status.color }}
                />
                <span className="truncate text-xs font-medium text-foreground">
                  {status.name}
                </span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {status.category}
                </Badge>
                {status.spaceId === space.id && (
                  <Badge variant="secondary" className="text-[10px]">
                    Space
                  </Badge>
                )}
              </div>

              {canManage && (
                <div className="flex items-center gap-1">
                  <Select
                    value={status.category}
                    onValueChange={async (val) => {
                      await updateCustomStatus(status.id, {
                        category: val as StatusCategory,
                      });
                      toast.success(`Updated "${status.name}" category`);
                    }}
                  >
                    <SelectTrigger className="h-7 w-28 text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={statuses.length <= 1}
                    aria-label={`Delete status ${status.name}`}
                    onClick={async () => {
                      await deleteCustomStatus(status.id);
                      toast.success(`Removed status "${status.name}"`);
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        {canManage && (
          <form
            onSubmit={handleAddStatus}
            className="space-y-3 rounded-lg border border-dashed border-border bg-muted/30 p-3.5"
          >
            <p className="text-xs font-medium text-foreground">
              Add custom status to {space.name}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Input
                value={statusName}
                onChange={(e) => setStatusName(e.target.value)}
                placeholder="e.g. QA Ready"
                className="h-8 text-xs"
              />
              <Select
                value={statusCategory}
                onValueChange={(v) => setStatusCategory(v as StatusCategory)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {HIERARCHY_COLORS.slice(0, 6).map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setStatusColor(color)}
                    aria-label={`Select status color ${color}`}
                    className={cn(
                      "size-5 rounded-full border transition-transform",
                      statusColor === color
                        ? "scale-110 border-foreground"
                        : "border-transparent opacity-75 hover:opacity-100"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
              <Button
                type="submit"
                size="xs"
                disabled={!statusName.trim()}
              >
                <Plus className="size-3.5" />
                <span>Add status</span>
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Custom Fields */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Custom fields ({scopedFields.length})
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Attached to tasks in scope
          </span>
        </div>

        <div className="divide-y divide-border rounded-lg border border-border">
          {scopedFields.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">
              No custom fields configured for this space yet.
            </p>
          ) : (
            scopedFields.map((field) => (
              <div
                key={field.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-medium text-foreground">
                      {field.name}
                    </span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {field.type}
                    </Badge>
                    {field.required && (
                      <Badge variant="secondary" className="text-[10px]">
                        Required
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {field.spaceId ? `Scoped to ${space.name}` : "Workspace-wide"}
                    {field.options?.length
                      ? ` · ${field.options.map((o) => o.label).join(", ")}`
                      : ""}
                  </p>
                </div>

                {canManage && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Delete field ${field.name}`}
                    onClick={async () => {
                      await deleteCustomField(field.id);
                      toast.success(`Deleted field "${field.name}"`);
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            ))
          )}
        </div>

        {canManage && (
          <form
            onSubmit={handleAddField}
            className="space-y-3 rounded-lg border border-dashed border-border bg-muted/30 p-3.5"
          >
            <p className="text-xs font-medium text-foreground">
              Create custom field
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Input
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                placeholder="e.g. Story Estimate"
                className="h-8 text-xs"
              />
              <Select
                value={fieldType}
                onValueChange={(v) => setFieldType(v as CustomFieldType)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FIELD_TYPES.map((ft) => (
                    <SelectItem key={ft.value} value={ft.value}>
                      {ft.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {fieldType === "DROPDOWN" && (
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  Dropdown options (comma-separated)
                </Label>
                <Input
                  value={fieldOptionsCsv}
                  onChange={(e) => setFieldOptionsCsv(e.target.value)}
                  placeholder="Low, Medium, Critical"
                  className="h-8 text-xs"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <Select
                  value={fieldScope}
                  onValueChange={(v) =>
                    setFieldScope(v as "space" | "workspace")
                  }
                >
                  <SelectTrigger className="h-7 w-36 text-[11px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="space">This space only</SelectItem>
                    <SelectItem value="workspace">All workspace</SelectItem>
                  </SelectContent>
                </Select>

                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <Checkbox
                    checked={fieldRequired}
                    onCheckedChange={(checked) =>
                      setFieldRequired(Boolean(checked))
                    }
                  />
                  <span>Required</span>
                </label>
              </div>

              <Button type="submit" size="xs" disabled={!fieldName.trim()}>
                <Plus className="size-3.5" />
                <span>Add field</span>
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
