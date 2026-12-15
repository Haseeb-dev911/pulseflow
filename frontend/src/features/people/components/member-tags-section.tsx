"use client";

import * as React from "react";
import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HIERARCHY_COLORS } from "@/features/spaces/components/hierarchy-dialogs";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { MemberTag } from "@/types/workspace";

const SUGGESTED_TAGS: ReadonlyArray<{ name: string; color: string; description: string }> = [
  { name: "Developer", color: "#6366F1", description: "Engineering and technical implementation" },
  { name: "Designer", color: "#EC4899", description: "Product design, UX, and brand assets" },
  { name: "QA Engineer", color: "#10B981", description: "Quality assurance and release verification" },
  { name: "Project Lead", color: "#F59E0B", description: "Delivery planning and milestone coordination" },
  { name: "Finance", color: "#0EA5E9", description: "Budgeting, billing, and financial ops" },
  { name: "Marketing", color: "#8B5CF6", description: "Campaigns, growth, and launch comms" },
];

export interface MemberTagsSectionProps {
  canManageMembers: boolean;
}

export function MemberTagsSection({ canManageMembers }: MemberTagsSectionProps) {
  const memberTags = useWorkspaceStore((s) => s.memberTags);
  const members = useWorkspaceStore((s) => s.members);
  const createMemberTag = useWorkspaceStore((s) => s.createMemberTag);
  const updateMemberTag = useWorkspaceStore((s) => s.updateMemberTag);
  const deleteMemberTag = useWorkspaceStore((s) => s.deleteMemberTag);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingTag, setEditingTag] = React.useState<MemberTag | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [color, setColor] = React.useState<string>(HIERARCHY_COLORS[0]);
  const [isSaving, setIsSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<MemberTag | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [addingPreset, setAddingPreset] = React.useState<string | null>(null);

  const memberCountByTagId = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of members) {
      if (m.customTagId) {
        counts.set(m.customTagId, (counts.get(m.customTagId) ?? 0) + 1);
      }
    }
    return counts;
  }, [members]);

  const existingTagSlugs = React.useMemo(
    () => new Set(memberTags.map((t) => t.name.trim().toLowerCase())),
    [memberTags]
  );

  const openModal = (tag: MemberTag | null) => {
    setEditingTag(tag);
    if (tag) {
      setName(tag.name);
      setDescription(tag.description ?? "");
      setColor(tag.color || HIERARCHY_COLORS[0]);
    } else {
      setName("");
      setDescription("");
      setColor(HIERARCHY_COLORS[0]);
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast.error("Tag name must be at least 2 characters.");
      return;
    }

    setIsSaving(true);
    try {
      if (editingTag) {
        await updateMemberTag(editingTag.id, {
          name: trimmed,
          description: description.trim(),
          color,
        });
        toast.success(`Updated tag "${trimmed}"`);
      } else {
        await createMemberTag({
          name: trimmed,
          description: description.trim(),
          color,
        });
        toast.success(`Created tag "${trimmed}"`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save member tag.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickCreatePreset = async (preset: (typeof SUGGESTED_TAGS)[number]) => {
    setAddingPreset(preset.name);
    try {
      await createMemberTag(preset);
      toast.success(`Added "${preset.name}" tag`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add tag.");
    } finally {
      setAddingPreset(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteMemberTag(deleteTarget.id);
      toast.success(`Deleted tag "${deleteTarget.name}"`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete tag.");
    } finally {
      setIsDeleting(false);
    }
  };

  const missingPresets = SUGGESTED_TAGS.filter(
    (p) => !existingTagSlugs.has(p.name.toLowerCase())
  );

  return (
    <section className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Tag className="size-4 text-primary" />
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Custom Member Tags ({memberTags.length})
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Organizational labels for specialties and departments. Tags never grant permissions on their own.
          </p>
        </div>

        {canManageMembers && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openModal(null)}
          >
            <Plus className="size-3.5" />
            <span>New tag</span>
          </Button>
        )}
      </div>

      <div className="space-y-3 p-4">
        {memberTags.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-5 text-center text-xs text-muted-foreground">
            No custom tags defined yet. Create workspace tags or add recommended presets below.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {memberTags.map((tag) => {
              const count = memberCountByTagId.get(tag.id) ?? 0;
              return (
                <div
                  key={tag.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                >
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  <span className="font-medium text-foreground">{tag.name}</span>
                  <Badge variant="secondary" className="px-1.5 py-0 text-[10px] tabular-nums">
                    {count}
                  </Badge>
                  {canManageMembers && (
                    <div className="flex items-center gap-0.5 border-l border-border pl-1.5">
                      <button
                        type="button"
                        onClick={() => openModal(tag)}
                        aria-label={`Edit tag ${tag.name}`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tag)}
                        aria-label={`Delete tag ${tag.name}`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {canManageMembers && missingPresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
            <span className="mr-1 text-[11.5px] text-muted-foreground">
              Quick add:
            </span>
            {missingPresets.map((preset) => (
              <button
                key={preset.name}
                type="button"
                disabled={addingPreset === preset.name}
                onClick={() => handleQuickCreatePreset(preset)}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border bg-muted/30 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-50"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: preset.color }}
                />
                <span>+ {preset.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Tag Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingTag ? "Edit member tag" : "Create member tag"}</DialogTitle>
            <DialogDescription>
              Use custom tags to identify roles like Developer, QA Engineer, or Finance across your workspace.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="tag-name">Tag name</Label>
              <Input
                id="tag-name"
                placeholder="e.g. QA Engineer"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tag-desc">Description (optional)</Label>
              <Input
                id="tag-desc"
                placeholder="What specialty does this tag represent?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tag color</Label>
              <div className="flex flex-wrap gap-2">
                {HIERARCHY_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Select tag color ${c}`}
                    className={cn(
                      "size-6 rounded-md border transition-transform",
                      color === c
                        ? "scale-110 border-foreground ring-2 ring-ring/40"
                        : "border-transparent opacity-80 hover:opacity-100"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : editingTag ? "Save changes" : "Create tag"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Tag Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete custom tag</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `Delete "${deleteTarget.name}"? Any members or pending invitations using this tag will simply have their tag cleared.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting ? "Deleting..." : "Delete tag"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
