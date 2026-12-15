"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  Shield,
  UserPlus,
} from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  FieldError,
  FormErrorAlert,
  PasswordInput,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PERMISSION_CATALOG } from "@/features/permissions/permissions";
import {
  acceptInvitation,
  declineInvitation,
  previewInvitation,
} from "@/features/workspace/services/invitation-service";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { ApiError } from "@/lib/api-client";
import type { InvitationPreview } from "@/types/workspace";

const acceptNewUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your full name to join the workspace."),
  password: z
    .string()
    .min(6, "Create a password of at least 6 characters."),
});

type AcceptNewUserValues = z.infer<typeof acceptNewUserSchema>;

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "PF"
  );
}

function getStatusMessage(status: InvitationPreview["status"]): {
  title: string;
  description: string;
} {
  switch (status) {
    case "EXPIRED":
      return {
        title: "Invitation expired",
        description:
          "This workspace invitation has passed its expiration date. Ask a workspace admin to resend a fresh invitation.",
      };
    case "REVOKED":
      return {
        title: "Invitation revoked",
        description:
          "A workspace administrator revoked this invitation before it was accepted.",
      };
    case "ACCEPTED":
      return {
        title: "Invitation already accepted",
        description:
          "This invitation has already been used. Sign in to open your workspace.",
      };
    case "DECLINED":
      return {
        title: "Invitation already declined",
        description:
          "This invitation was declined previously. Ask a workspace admin to send a new invitation if needed.",
      };
    default:
      return {
        title: "Invitation unavailable",
        description: "This invitation is no longer active.",
      };
  }
}

export function AcceptInvitationCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);
  const logout = useAuthStore((s) => s.logout);
  const initializeWorkspaces = useWorkspaceStore((s) => s.initializeWorkspaces);

  const [previewState, setPreviewState] = React.useState<{
    token: string;
    preview: InvitationPreview | null;
    error: string | null;
  } | null>(null);
  const preview = previewState?.token === token ? previewState.preview : null;
  const previewError =
    previewState?.token === token ? previewState.error : null;
  const isLoadingPreview = Boolean(token) && previewState?.token !== token;
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [isAccountMismatch, setIsAccountMismatch] = React.useState(false);
  const [isActionPending, setIsActionPending] = React.useState(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = React.useState(false);
  const [declined, setDeclined] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptNewUserValues>({
    resolver: zodResolver(acceptNewUserSchema),
    defaultValues: {
      name: "",
      password: "",
    },
  });

  React.useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  React.useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const data = await previewInvitation(token);
        if (!cancelled) {
          setPreviewState({ token, preview: data, error: null });
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error
              ? err.message
              : "Could not load invitation details.";
          setPreviewState({ token, preview: null, error: message });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleNewUserAccept(values: AcceptNewUserValues) {
    if (!token) return;
    setActionError(null);
    setIsAccountMismatch(false);
    try {
      const res = await acceptInvitation({
        token,
        name: values.name,
        password: values.password,
      });
      await bootstrapSession(true);
      await initializeWorkspaces(res.workspace.id);
      toast.success(`Joined ${res.workspace.name}`, {
        description: `Signed in as ${res.user.name}`,
      });
      router.push("/home");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not accept invitation.";
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleAuthenticatedAccept() {
    if (!token) return;
    setActionError(null);
    setIsAccountMismatch(false);
    setIsActionPending(true);
    try {
      const res = await acceptInvitation({ token });
      await bootstrapSession(true);
      await initializeWorkspaces(res.workspace.id);
      toast.success(`Joined ${res.workspace.name}`, {
        description: `Welcome to ${res.workspace.name}.`,
      });
      router.push("/home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setIsAccountMismatch(true);
      }
      const message =
        err instanceof Error ? err.message : "Could not accept invitation.";
      setActionError(message);
      toast.error(message);
    } finally {
      setIsActionPending(false);
    }
  }

  async function handleDecline() {
    if (!token) return;
    setActionError(null);
    setIsAccountMismatch(false);
    setIsActionPending(true);
    try {
      await declineInvitation({ token });
      setDeclined(true);
      toast.info("Invitation declined", {
        description: preview
          ? `You declined the invite to ${preview.workspaceName}.`
          : "You declined this workspace invitation.",
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setIsAccountMismatch(true);
      }
      const message =
        err instanceof Error ? err.message : "Could not decline invitation.";
      setActionError(message);
      toast.error(message);
    } finally {
      setIsActionPending(false);
    }
  }

  async function handleSignOutAndSwitch(redirectToLogin: boolean) {
    setIsSwitchingAccount(true);
    try {
      await logout();
      setActionError(null);
      setIsAccountMismatch(false);
      if (redirectToLogin) {
        const nextUrl = `/accept-invitation?token=${encodeURIComponent(token)}`;
        router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
      }
    } finally {
      setIsSwitchingAccount(false);
    }
  }

  if (!token) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex size-10 items-center justify-center rounded-lg border border-destructive/25 bg-destructive/10 text-destructive">
            <AlertCircle className="size-5" />
          </div>
          <CardTitle className="text-xl">Invalid invitation link</CardTitle>
          <CardDescription>
            This invitation URL is missing a valid token. Open the link directly
            from your invitation email or ask a workspace admin to resend it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isLoadingPreview || !hasHydrated || isBootstrapping) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-lg" />
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (previewError || !preview) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex size-10 items-center justify-center rounded-lg border border-destructive/25 bg-destructive/10 text-destructive">
            <AlertCircle className="size-5" />
          </div>
          <CardTitle className="text-xl">Invitation not found</CardTitle>
          <CardDescription>
            {previewError ??
              "This invitation link is invalid or may have been removed."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href={isAuthenticated ? "/home" : "/login"}>
              {isAuthenticated ? "Return to workspace" : "Go to sign in"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (preview.status !== "PENDING") {
    const statusInfo = getStatusMessage(preview.status);
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
            <Clock className="size-5" />
          </div>
          <CardTitle className="text-xl">{statusInfo.title}</CardTitle>
          <CardDescription>{statusInfo.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Button asChild className="w-full">
            <Link href={isAuthenticated ? "/home" : "/login"}>
              {isAuthenticated ? "Open workspace" : "Go to sign in"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (declined) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-1.5">
          <CardTitle className="text-xl">Invitation declined</CardTitle>
          <CardDescription>
            You won&apos;t be added to {preview.workspaceName}. You can ask{" "}
            {preview.inviterName} for a new invitation later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href={isAuthenticated ? "/home" : "/login"}>
              {isAuthenticated ? "Return to workspace" : "Go to sign in"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const workspaceInitials = getInitials(preview.workspaceName);
  const inviterInitials = getInitials(preview.inviterName);
  const loginHref = `/login?next=${encodeURIComponent(
    `/accept-invitation?token=${token}`
  )}`;
  const busy = isSubmitting || isActionPending || isSwitchingAccount;

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary font-heading text-sm font-semibold text-primary-foreground">
            {workspaceInitials}
          </div>
          <div className="min-w-0">
            <CardTitle className="truncate text-lg">
              {preview.workspaceName}
            </CardTitle>
            <CardDescription className="text-xs">
              Workspace invitation for{" "}
              <span className="font-mono text-foreground">
                {preview.maskedEmail}
              </span>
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
                  {inviterInitials}
                </AvatarFallback>
              </Avatar>
              <div className="leading-tight">
                <p className="text-xs font-medium text-foreground">
                  Invited by {preview.inviterName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {preview.inviterTitle}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="font-mono text-[10px]">
                <Shield className="size-3" />
                {preview.role}
              </Badge>
              {preview.customTag && (
                <Badge variant="secondary" className="gap-1.5 text-[10.5px]">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: preview.customTag.color }}
                  />
                  <span>{preview.customTag.name}</span>
                </Badge>
              )}
            </div>
          </div>

          {((preview.customPermissions?.grant?.length ?? 0) > 0 ||
            (preview.customPermissions?.deny?.length ?? 0) > 0) && (
            <div className="space-y-1.5 border-t border-border pt-2 text-[11px]">
              {preview.customPermissions?.grant &&
                preview.customPermissions.grant.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">
                      Extra access:
                    </span>
                    {preview.customPermissions.grant.map((perm) => {
                      const label =
                        PERMISSION_CATALOG.find((p) => p.permission === perm)
                          ?.label ?? perm;
                      return (
                        <Badge
                          key={`grant-${perm}`}
                          variant="secondary"
                          className="border border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                        >
                          +{label}
                        </Badge>
                      );
                    })}
                  </div>
                )}
              {preview.customPermissions?.deny &&
                preview.customPermissions.deny.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-medium text-amber-700 dark:text-amber-300">
                      Restricted:
                    </span>
                    {preview.customPermissions.deny.map((perm) => {
                      const label =
                        PERMISSION_CATALOG.find((p) => p.permission === perm)
                          ?.label ?? perm;
                      return (
                        <Badge
                          key={`deny-${perm}`}
                          variant="secondary"
                          className="border border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                        >
                          -{label}
                        </Badge>
                      );
                    })}
                  </div>
                )}
            </div>
          )}

          <div className="flex items-center gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
            <Building2 className="size-3.5 shrink-0" />
            <span>
              Instant access to shared spaces, lists, and team collaboration.
            </span>
          </div>
        </div>

        <FormErrorAlert message={actionError} />

        {isAccountMismatch && isAuthenticated && user && (
          <div className="space-y-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
            <p className="font-medium text-foreground">
              Signed in as {user.email}
            </p>
            <p className="text-muted-foreground">
              This invitation was sent to{" "}
              <span className="font-mono text-foreground">
                {preview.maskedEmail}
              </span>
              . Sign out to continue with the invited account.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                void handleSignOutAndSwitch(preview.hasExistingAccount)
              }
            >
              {isSwitchingAccount ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <LogOut className="size-3.5" />
              )}
              <span>
                {preview.hasExistingAccount
                  ? "Sign out & sign in with invited account"
                  : "Sign out to create account"}
              </span>
            </Button>
          </div>
        )}

        {/* Scenario (b): Existing or authenticated user already logged in */}
        {isAuthenticated && user ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
              Accepting as{" "}
              <span className="font-medium text-foreground">{user.name}</span> (
              {user.email})
            </div>

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                className="w-full"
                disabled={busy}
                onClick={() => void handleAuthenticatedAccept()}
              >
                {isActionPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UserPlus className="size-4" />
                )}
                <span>
                  {isActionPending ? "Joining workspace..." : "Accept & Join"}
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void handleDecline()}
                className="w-full text-xs text-muted-foreground"
              >
                Decline invitation
              </Button>
            </div>
          </div>
        ) : preview.hasExistingAccount ? (
          /* Scenario (c): Existing user not logged in */
          <div className="space-y-2.5 pt-1">
            <p className="text-xs leading-relaxed text-muted-foreground">
              An account already exists for{" "}
              <span className="font-mono text-foreground">
                {preview.maskedEmail}
              </span>
              . Sign in to accept this workspace invitation.
            </p>
            <Button asChild className="w-full" disabled={busy}>
              <Link href={loginHref}>
                <LogIn className="size-4" />
                <span>Sign in to accept invitation</span>
              </Link>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void handleDecline()}
              className="w-full text-xs text-muted-foreground"
            >
              {isActionPending ? "Declining..." : "Decline invitation"}
            </Button>
          </div>
        ) : (
          /* Scenario (a): New user registration + acceptance */
          <form
            onSubmit={handleSubmit(handleNewUserAccept)}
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
                disabled={busy}
                {...register("name", {
                  onChange: () => actionError && setActionError(null),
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
                disabled={busy}
                {...register("password", {
                  onChange: () => actionError && setActionError(null),
                })}
              />
              <FieldError message={errors.password?.message} />
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <Button type="submit" className="w-full" disabled={busy}>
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
                disabled={busy}
                onClick={() => void handleDecline()}
                className="w-full text-xs text-muted-foreground"
              >
                Decline invitation
              </Button>
            </div>
          </form>
        )}

        <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            Invite active
          </span>
          {!isAuthenticated && (
            <Link
              href={loginHref}
              className="font-medium text-primary hover:underline"
            >
              Sign in instead
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
