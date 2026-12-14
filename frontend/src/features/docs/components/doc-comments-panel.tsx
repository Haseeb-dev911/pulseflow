"use client";

import * as React from "react";
import { CheckCircle2, MessageSquare, RotateCcw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DocumentComment, WorkspaceMember } from "@/types";
import { cn } from "@/lib/utils";

interface DocCommentsPanelProps {
  comments: DocumentComment[];
  members: WorkspaceMember[];
  currentUserId: string;
  canComment: boolean;
  canManageWorkspace: boolean;
  isLoading: boolean;
  onCreateComment: (body: string) => Promise<void>;
  onToggleResolve: (comment: DocumentComment) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

export function DocCommentsPanel({
  comments,
  members,
  currentUserId,
  canComment,
  canManageWorkspace,
  isLoading,
  onCreateComment,
  onToggleResolve,
  onDeleteComment,
}: DocCommentsPanelProps) {
  const [body, setBody] = React.useState("");
  const [showResolved, setShowResolved] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.userId, m.user])),
    [members]
  );

  const visibleComments = React.useMemo(
    () =>
      showResolved ? comments : comments.filter((c) => !c.resolved),
    [comments, showResolved]
  );

  const resolvedCount = comments.filter((c) => c.resolved).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onCreateComment(trimmed);
      setBody("");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not post your comment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="flex h-full flex-col rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-primary" />
          <h3 className="text-sm font-semibold">Comments</h3>
          <Badge variant="secondary" className="text-[11px]">
            {comments.length}
          </Badge>
        </div>
        {resolvedCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-[11px] text-muted-foreground"
            onClick={() => setShowResolved((v) => !v)}
          >
            {showResolved ? "Hide resolved" : `Show resolved (${resolvedCount})`}
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 max-h-[460px]">
        {isLoading ? (
          <div className="space-y-2">
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : visibleComments.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            {comments.length === 0
              ? "No discussions on this doc yet."
              : "All comments are resolved."}
          </p>
        ) : (
          visibleComments.map((comment) => {
            const author = memberMap.get(comment.authorId);
            const canDelete =
              comment.authorId === currentUserId || canManageWorkspace;

            return (
              <div
                key={comment.id}
                className={cn(
                  "rounded-lg border p-3 text-xs transition-colors",
                  comment.resolved
                    ? "border-border/60 bg-muted/30 opacity-75"
                    : "border-border bg-background"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Avatar className="size-6">
                      <AvatarFallback
                        style={{
                          backgroundColor: author?.avatarColor ?? "#6366f1",
                        }}
                        className="text-[10px] font-semibold text-white"
                      >
                        {author?.initials ?? "PF"}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium text-foreground">
                        {author?.name ?? "Workspace Member"}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {new Date(comment.createdAt).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      title={
                        comment.resolved ? "Reopen discussion" : "Mark resolved"
                      }
                      onClick={() => void onToggleResolve(comment)}
                    >
                      {comment.resolved ? (
                        <RotateCcw className="size-3.5 text-muted-foreground" />
                      ) : (
                        <CheckCircle2 className="size-3.5 text-emerald-500" />
                      )}
                    </Button>
                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="text-muted-foreground hover:text-destructive"
                        title="Delete comment"
                        onClick={() => void onDeleteComment(comment.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {comment.quote && (
                  <blockquote className="mt-2 border-l-2 border-primary/50 pl-2 text-[11px] italic text-muted-foreground">
                    {comment.quote}
                  </blockquote>
                )}

                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                  {comment.body}
                </p>
              </div>
            );
          })
        )}
      </div>

      {canComment && (
        <form
          onSubmit={handleSubmit}
          className="border-t border-border p-3 space-y-2"
        >
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a comment or feedback…"
            rows={2}
            className="resize-none text-xs"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              size="xs"
              disabled={submitting || !body.trim()}
            >
              <Send className="size-3" />
              <span>{submitting ? "Posting…" : "Post comment"}</span>
            </Button>
          </div>
        </form>
      )}
    </aside>
  );
}
