"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, CheckCircle2, Loader2, Shield, UserPlus } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FieldError,
  FormErrorAlert,
  PasswordInput,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Role } from "@/types";

const acceptInvitationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your full name to join the workspace."),
  password: z
    .string()
    .min(6, "Create a password of at least 6 characters."),
});

type AcceptInvitationValues = z.infer<typeof acceptInvitationSchema>;

const VALID_ROLES: Role[] = ["OWNER", "ADMIN", "MANAGER", "MEMBER", "GUEST"];

export function AcceptInvitationCard() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const workspaceName =
    searchParams.get("workspace") ?? "PulseFlow Product Studio";
  const inviterName = searchParams.get("inviter") ?? "Maya Chen";
  const inviterTitle =
    searchParams.get("inviterTitle") ?? "VP of Engineering";
  const token = searchParams.get("token") ?? "pf-invite-2026";
  const rawRole = searchParams.get("role")?.toUpperCase() as Role | undefined;
  const invitedRole: Role =
    rawRole && VALID_ROLES.includes(rawRole) ? rawRole : "MEMBER";

  const acceptInvitation = useAuthStore((s) => s.acceptInvitation);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const initializeWorkspaces = useWorkspaceStore((s) => s.initializeWorkspaces);

  const [declined, setDeclined] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInvitationValues>({
    resolver: zodResolver(acceptInvitationSchema),
    defaultValues: {
      name: "",
      password: "",
    },
  });

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  async function onSubmit(values: AcceptInvitationValues) {
    clearError();
    const result = await acceptInvitation({
      token,
      name: values.name,
      password: values.password,
      role: invitedRole,
    });

    if (!result.success || !result.user) {
      toast.error(result.error ?? "Could not accept invitation.");
      return;
    }

    toast.success(`Joined ${workspaceName}`, {
      description: `Signed in as ${result.user.name} (${invitedRole})`,
    });
    await initializeWorkspaces();
    router.push("/home");
  }

  function handleDecline() {
    setDeclined(true);
    toast.info("Invitation declined", {
      description: `You declined the invite to ${workspaceName}.`,
    });
  }

  if (declined) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-1.5">
          <CardTitle className="text-xl">Invitation declined</CardTitle>
          <CardDescription>
            You won&apos;t be added to {workspaceName}. You can ask{" "}
            {inviterName} for a new invitation later.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => setDeclined(false)}
          >
            Reconsider invite
          </Button>
          <Button asChild className="flex-1">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const workspaceInitials = workspaceName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary font-heading text-sm font-semibold text-primary-foreground">
            {workspaceInitials || "PF"}
          </div>
          <div className="min-w-0">
            <CardTitle className="truncate text-lg">{workspaceName}</CardTitle>
            <CardDescription className="text-xs">
              Workspace invitation
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Inviter & role summary */}
        <div className="space-y-2.5 rounded-lg border border-border bg-muted/35 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Avatar size="sm">
                <AvatarFallback className="bg-primary/15 text-primary">
                  {inviterName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="leading-tight">
                <p className="text-xs font-medium text-foreground">
                  Invited by {inviterName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {inviterTitle}
                </p>
              </div>
            </div>
            <Badge variant="outline" className="font-mono text-[10px]">
              <Shield className="size-3" />
              {invitedRole}
            </Badge>
          </div>

          <div className="flex items-center gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
            <Building2 className="size-3.5 shrink-0" />
            <span>Instant access to shared spaces, lists, and team docs.</span>
          </div>
        </div>

        <FormErrorAlert message={storeError} />

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="invite-name">Your full name</Label>
            <Input
              id="invite-name"
              type="text"
              autoComplete="name"
              placeholder="Jordan Kim"
              aria-invalid={Boolean(errors.name)}
              disabled={isSubmitting}
              {...register("name", {
                onChange: () => storeError && clearError(),
              })}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-password">Set account password</Label>
            <PasswordInput
              id="invite-password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              aria-invalid={Boolean(errors.password)}
              disabled={isSubmitting}
              {...register("password")}
            />
            <FieldError message={errors.password?.message} />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              <span>
                {isSubmitting ? "Joining workspace..." : "Accept & Join"}
              </span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={handleDecline}
              className="w-full text-xs text-muted-foreground"
            >
              Decline invitation
            </Button>
          </div>
        </form>

        <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            Invite token valid
          </span>
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in instead
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
