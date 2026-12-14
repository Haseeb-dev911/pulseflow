"use client";

import * as React from "react";
import { Globe, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DocVisibility,
  Document,
  Space,
  WorkspaceMember,
} from "@/types";

interface DocShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: Document;
  spaces: Space[];
  members: WorkspaceMember[];
  onSaveSettings: (updates: {
    visibility: DocVisibility;
    spaceId: string | null;
    collaboratorIds: string[];
    isPublished: boolean;
  }) => Promise<void>;
}

export function DocShareDialog(props: DocShareDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && (
        <DocShareDialogForm
          key={`${props.doc.id}-${props.doc.updatedAt}`}
          {...props}
        />
      )}
    </Dialog>
  );
}

function DocShareDialogForm({
  onOpenChange,
  doc,
  spaces,
  members,
  onSaveSettings,
}: DocShareDialogProps) {
  const [visibility, setVisibility] = React.useState<DocVisibility>(
    doc.visibility ?? "WORKSPACE"
  );
  const [spaceId, setSpaceId] = React.useState<string>(doc.spaceId ?? "NONE");
  const [collaboratorIds, setCollaboratorIds] = React.useState<string[]>(
    doc.collaboratorIds ?? []
  );
  const [isPublished, setIsPublished] = React.useState(doc.isPublished);
  const [saving, setSaving] = React.useState(false);

  const toggleMember = (userId: string) => {
    if (userId === doc.authorId) return;
    setCollaboratorIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings({
        visibility,
        spaceId: spaceId === "NONE" ? null : spaceId,
        collaboratorIds,
        isPublished,
      });
      toast.success("Document sharing and permissions updated.");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not update sharing settings."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" />
          <span>Share &amp; Permissions</span>
        </DialogTitle>
        <DialogDescription>
          Control workspace visibility, space assignment, and authorized
          collaborators for this document.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4 py-2">
        <div className="space-y-1.5">
          <Label>Visibility</Label>
          <Select
            value={visibility}
            onValueChange={(v) => setVisibility(v as DocVisibility)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="WORKSPACE">
                <div className="flex items-center gap-2">
                  <Globe className="size-3.5 text-emerald-500" />
                  <span>Workspace — Members with doc/space access</span>
                </div>
              </SelectItem>
              <SelectItem value="PRIVATE">
                <div className="flex items-center gap-2">
                  <Lock className="size-3.5 text-amber-500" />
                  <span>Private — Author &amp; selected collaborators only</span>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Space Location</Label>
          <Select value={spaceId} onValueChange={setSpaceId}>
            <SelectTrigger>
              <SelectValue placeholder="Workspace-wide (no space)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">Workspace-wide (All spaces)</SelectItem>
              {spaces.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                  {s.isPrivate ? " (Private Space)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Collaborators</Label>
          <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {members.map((member) => {
              const isAuthor = member.userId === doc.authorId;
              const checked =
                isAuthor || collaboratorIds.includes(member.userId);
              return (
                <label
                  key={member.userId}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/50"
                >
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={checked}
                      disabled={isAuthor}
                      onCheckedChange={() => toggleMember(member.userId)}
                    />
                    <Avatar className="size-6">
                      <AvatarFallback
                        style={{
                          backgroundColor: member.user?.avatarColor ?? "#6366f1",
                        }}
                        className="text-[10px] font-semibold text-white"
                      >
                        {member.user?.initials ?? "PF"}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs font-medium">
                      {member.user?.name ?? member.user?.email ?? "Member"}
                    </span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {isAuthor ? "Author" : member.role}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
          <Checkbox
            checked={isPublished}
            onCheckedChange={(v) => setIsPublished(Boolean(v))}
          />
          <span>Published (visible in active workspace library)</span>
        </label>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button type="button" disabled={saving} onClick={handleSave}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
