"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Code2,
  Compass,
  Cpu,
  FolderKanban,
  Globe,
  Layers,
  Loader2,
  Lock,
  Mail,
  Plus,
  Rocket,
  Shield,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FieldError,
  FormErrorAlert,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Role } from "@/types";

const COLOR_SWATCHES = [
  { label: "Indigo", hex: "#5B52F0" },
  { label: "Sky", hex: "#0EA5E9" },
  { label: "Emerald", hex: "#10B981" },
  { label: "Amber", hex: "#F59E0B" },
  { label: "Rose", hex: "#EC4899" },
  { label: "Slate", hex: "#475569" },
] as const;

const SPACE_ICONS = [
  { id: "Layers", label: "Layers", Icon: Layers },
  { id: "FolderKanban", label: "Board", Icon: FolderKanban },
  { id: "Rocket", label: "Launch", Icon: Rocket },
  { id: "Code2", label: "Code", Icon: Code2 },
  { id: "Compass", label: "Product", Icon: Compass },
  { id: "Sparkles", label: "Design", Icon: Sparkles },
  { id: "Shield", label: "Security", Icon: Shield },
  { id: "Cpu", label: "Platform", Icon: Cpu },
] as const;

type InvitableRole = Exclude<Role, "OWNER">;

const INVITE_ROLES: { value: InvitableRole; label: string; hint: string }[] = [
  { value: "ADMIN", label: "Admin", hint: "Full workspace & member settings" },
  { value: "MANAGER", label: "Manager", hint: "Manage spaces, lists & sprints" },
  { value: "MEMBER", label: "Member", hint: "Create & update assigned tasks" },
  { value: "GUEST", label: "Guest", hint: "Comment & view shared items" },
];

const STEPS = [
  { id: 1, label: "Workspace" },
  { id: 2, label: "Members" },
  { id: 3, label: "First Space" },
  { id: 4, label: "Ready" },
] as const;

const workspaceStepSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters.")
    .max(48, "Keep workspace name under 48 characters."),
  initials: z
    .string()
    .trim()
    .min(1, "Enter 1 to 3 initials.")
    .max(3, "Use up to 3 characters."),
  logoColor: z.string().min(4, "Select a workspace color."),
  description: z
    .string()
    .trim()
    .max(160, "Description must be 160 characters or fewer.")
    .optional(),
});

const inviteMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid teammate email address."),
  role: z.enum(["ADMIN", "MANAGER", "MEMBER", "GUEST"]),
});

const spaceStepSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Space name must be at least 2 characters.")
    .max(40, "Keep space name under 40 characters."),
  icon: z.string().min(1, "Select an icon."),
  color: z.string().min(4, "Select a space color."),
  isPrivate: z.boolean(),
});

type WorkspaceStepValues = z.infer<typeof workspaceStepSchema>;
type InviteMemberValues = z.infer<typeof inviteMemberSchema>;
type SpaceStepValues = z.infer<typeof spaceStepSchema>;

interface PendingInvite {
  email: string;
  role: InvitableRole;
}

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function OnboardingWizard() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);

  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
  const updateSpace = useWorkspaceStore((s) => s.updateSpace);
  const setActiveSpace = useWorkspaceStore((s) => s.setActiveSpace);
  const initializeWorkspaces = useWorkspaceStore((s) => s.initializeWorkspaces);
  const pendingInvitations = useWorkspaceStore((s) => s.pendingInvitations);
  const fetchPendingInvitations = useWorkspaceStore(
    (s) => s.fetchPendingInvitations
  );
  const acceptPendingInvitation = useWorkspaceStore(
    (s) => s.acceptPendingInvitation
  );
  const declinePendingInvitation = useWorkspaceStore(
    (s) => s.declinePendingInvitation
  );

  const [processingInvite, setProcessingInvite] = React.useState<{
    id: string;
    action: "accept" | "decline";
  } | null>(null);

  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [initialsEdited, setInitialsEdited] = React.useState(false);
  const [workspaceData, setWorkspaceData] = React.useState<WorkspaceStepValues>(
    {
      name: "Acme Product Studio",
      initials: "AP",
      logoColor: "#5B52F0",
      description: "Cross-functional product, engineering, and delivery tracking.",
    }
  );
  const [invites, setInvites] = React.useState<PendingInvite[]>([]);
  const [spaceData, setSpaceData] = React.useState<SpaceStepValues>({
    name: "Core Engineering",
    icon: "Layers",
    color: "#10B981",
    isPrivate: false,
  });
  const [launchError, setLaunchError] = React.useState<string | null>(null);
  const [isLaunching, setIsLaunching] = React.useState(false);

  // Step 1 form
  const workspaceForm = useForm<WorkspaceStepValues>({
    resolver: zodResolver(workspaceStepSchema),
    defaultValues: workspaceData,
  });

  // Step 2 form
  const inviteForm = useForm<InviteMemberValues>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: {
      email: "",
      role: "MEMBER",
    },
  });

  // Step 3 form
  const spaceForm = useForm<SpaceStepValues>({
    resolver: zodResolver(spaceStepSchema),
    defaultValues: spaceData,
  });

  const watchedWsName = useWatch({
    control: workspaceForm.control,
    name: "name",
  });
  const watchedWsInitials = useWatch({
    control: workspaceForm.control,
    name: "initials",
  });
  const watchedWsColor = useWatch({
    control: workspaceForm.control,
    name: "logoColor",
  });
  const activeSpaceColor = useWatch({
    control: spaceForm.control,
    name: "color",
  });

  React.useEffect(() => {
    void fetchPendingInvitations().catch(() => {});
  }, [fetchPendingInvitations]);

  React.useEffect(() => {
    if (!initialsEdited) {
      workspaceForm.setValue("initials", deriveInitials(watchedWsName), {
        shouldValidate: false,
      });
    }
  }, [watchedWsName, initialsEdited, workspaceForm]);

  function handleWorkspaceNext(values: WorkspaceStepValues) {
    setWorkspaceData(values);
    setStep(2);
  }

  function handleAddInvite(values: InviteMemberValues) {
    const normalized = values.email.trim().toLowerCase();
    if (invites.some((inv) => inv.email.toLowerCase() === normalized)) {
      inviteForm.setError("email", {
        message: "This email is already in your invite list.",
      });
      return;
    }
    if (user?.email.toLowerCase() === normalized) {
      inviteForm.setError("email", {
        message: "You are already the workspace owner.",
      });
      return;
    }

    setInvites((prev) => [...prev, { email: normalized, role: values.role }]);
    inviteForm.reset({ email: "", role: values.role });
    toast.success(`Added ${normalized}`, {
      description: `Role: ${values.role}`,
    });
  }

  function handleRemoveInvite(email: string) {
    setInvites((prev) => prev.filter((item) => item.email !== email));
  }

  function handleSkipInvites() {
    setInvites([]);
    setStep(3);
  }

  function handleSpaceNext(values: SpaceStepValues) {
    setSpaceData(values);
    setStep(4);
  }

  async function handleAcceptPendingInvitation(
    invitationId: string,
    workspaceId: string,
    workspaceName: string
  ) {
    setProcessingInvite({ id: invitationId, action: "accept" });
    try {
      await acceptPendingInvitation(invitationId);
      completeOnboarding();
      await initializeWorkspaces(workspaceId);
      toast.success(`Joined ${workspaceName}`);
      router.push("/home");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not accept invitation.";
      toast.error(message);
    } finally {
      setProcessingInvite(null);
    }
  }

  async function handleDeclinePendingInvitation(
    invitationId: string,
    workspaceName: string
  ) {
    setProcessingInvite({ id: invitationId, action: "decline" });
    try {
      await declinePendingInvitation(invitationId);
      toast.info(`Declined invitation to ${workspaceName}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not decline invitation.";
      toast.error(message);
    } finally {
      setProcessingInvite(null);
    }
  }

  async function handleLaunchWorkspace() {
    if (!user) {
      router.replace("/login");
      return;
    }

    setLaunchError(null);
    setIsLaunching(true);

    try {
      const createdWorkspace = await createWorkspace(
        {
          name: workspaceData.name,
          description: workspaceData.description,
          logoColor: workspaceData.logoColor,
          plan: "PRO",
          initialSpace: {
            name: spaceData.name,
            color: spaceData.color,
            icon: spaceData.icon,
          },
          initialList: {
            name: "Sprint Backlog",
          },
        },
        user.id
      );

      const createdSpace =
        useWorkspaceStore
          .getState()
          .spaces.find((s) => s.name === spaceData.name) ??
        useWorkspaceStore.getState().spaces[0];

      if (createdSpace) {
        if (spaceData.isPrivate) {
          await updateSpace(createdSpace.id, { isPrivate: true });
        }
        setActiveSpace(createdSpace.id);
      }

      let failedInvites = 0;
      for (const invite of invites) {
        try {
          await useWorkspaceStore.getState().inviteMember(
            {
              email: invite.email,
              role: invite.role,
            },
            createdWorkspace.id
          );
        } catch {
          failedInvites += 1;
        }
      }

      completeOnboarding();

      const spaceLabel = createdSpace?.name ?? spaceData.name;
      const sentInvites = invites.length - failedInvites;

      if (failedInvites > 0) {
        toast.warning(`${createdWorkspace.name} is ready`, {
          description: `Sent ${sentInvites} of ${invites.length} invitations. You can resend failed invites in People.`,
        });
      } else {
        toast.success(`${createdWorkspace.name} is ready`, {
          description:
            invites.length > 0
              ? `Created ${spaceLabel} and sent ${invites.length} member invite${invites.length === 1 ? "" : "s"}.`
              : `Created ${spaceLabel} space.`,
        });
      }

      router.push("/home");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to complete workspace setup.";
      setLaunchError(message);
      toast.error(message);
    } finally {
      setIsLaunching(false);
    }
  }

  const SelectedSpaceIcon =
    SPACE_ICONS.find((item) => item.id === spaceData.icon)?.Icon ?? Layers;

  return (
    <div className="space-y-6">
      {pendingInvitations.length > 0 && (
        <Card className="border-primary/30 bg-primary/5 shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Mail className="size-4 text-primary" />
              <CardTitle className="text-base">
                Pending Workspace Invitations
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Join an existing team workspace right away, or create a new
              workspace below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pendingInvitations.map((inv) => {
              const isAccepting =
                processingInvite?.id === inv.id &&
                processingInvite.action === "accept";
              const isDeclining =
                processingInvite?.id === inv.id &&
                processingInvite.action === "decline";
              const isRowBusy = processingInvite !== null || isLaunching;

              return (
                <div
                  key={inv.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg font-heading text-xs font-semibold text-white"
                      style={{ backgroundColor: inv.workspaceLogoColor }}
                    >
                      {inv.workspaceLogoInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {inv.workspaceName}
                        </p>
                        <Badge
                          variant="outline"
                          className="h-4 px-1.5 font-mono text-[10px]"
                        >
                          {inv.role}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        <Building2 className="mr-1 inline size-3" />
                        Invited by {inv.inviterName} ({inv.inviterTitle})
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isRowBusy}
                      onClick={() =>
                        void handleDeclinePendingInvitation(
                          inv.id,
                          inv.workspaceName
                        )
                      }
                    >
                      {isDeclining && (
                        <Loader2 className="size-3.5 animate-spin" />
                      )}
                      <span>Decline</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isRowBusy}
                      onClick={() =>
                        void handleAcceptPendingInvitation(
                          inv.id,
                          inv.workspaceId,
                          inv.workspaceName
                        )
                      }
                    >
                      {isAccepting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Check className="size-3.5" />
                      )}
                      <span>{isAccepting ? "Joining..." : "Accept"}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Step indicator rail */}
      <nav aria-label="Onboarding progress" className="px-1">
        <ol className="grid grid-cols-4 gap-2 sm:gap-3">
          {STEPS.map((item) => {
            const isCompleted = step > item.id;
            const isCurrent = step === item.id;
            return (
              <li key={item.id} className="space-y-1.5">
                <div
                  className={cn(
                    "h-1.5 w-full rounded-full transition-colors",
                    isCompleted || isCurrent ? "bg-primary" : "bg-border"
                  )}
                />
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex size-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold",
                      isCompleted
                        ? "bg-primary text-primary-foreground"
                        : isCurrent
                          ? "border border-primary text-primary"
                          : "border border-border text-muted-foreground"
                    )}
                  >
                    {isCompleted ? <Check className="size-2.5" /> : item.id}
                  </span>
                  <span
                    className={cn(
                      "truncate text-xs font-medium",
                      isCurrent ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {item.label}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Step 1: Create Workspace */}
      {step === 1 && (
        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle className="text-xl">Create your workspace</CardTitle>
            <CardDescription>
              Your workspace holds spaces, sprints, docs, and team permissions.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={workspaceForm.handleSubmit(handleWorkspaceNext)}
              noValidate
              className="space-y-5"
            >
              {/* Live workspace identity preview */}
              <div className="flex items-center gap-3.5 rounded-xl border border-border bg-muted/35 p-3.5">
                <div
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl font-heading text-base font-semibold text-white shadow-xs transition-colors"
                  style={{ backgroundColor: watchedWsColor }}
                >
                  {(watchedWsInitials || "PF").toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-heading text-sm font-semibold text-foreground">
                    {watchedWsName.trim() || "Workspace Name"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Pro trial · Owner: {user?.name ?? "You"}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
                <div className="space-y-1.5">
                  <Label htmlFor="ws-name">Workspace name</Label>
                  <Input
                    id="ws-name"
                    placeholder="Acme Product Studio"
                    aria-invalid={Boolean(workspaceForm.formState.errors.name)}
                    {...workspaceForm.register("name")}
                  />
                  <FieldError
                    message={workspaceForm.formState.errors.name?.message}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ws-initials">Initials</Label>
                  <Input
                    id="ws-initials"
                    maxLength={3}
                    className="font-heading text-center uppercase"
                    aria-invalid={Boolean(
                      workspaceForm.formState.errors.initials
                    )}
                    {...workspaceForm.register("initials", {
                      onChange: () => setInitialsEdited(true),
                    })}
                  />
                  <FieldError
                    message={workspaceForm.formState.errors.initials?.message}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Workspace accent color</Label>
                <Controller
                  control={workspaceForm.control}
                  name="logoColor"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-2">
                      {COLOR_SWATCHES.map((swatch) => {
                        const selected = field.value === swatch.hex;
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => field.onChange(swatch.hex)}
                            aria-label={`Select ${swatch.label} color`}
                            aria-pressed={selected}
                            className={cn(
                              "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                              selected
                                ? "border-foreground bg-muted/60 text-foreground"
                                : "border-border bg-background text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <span
                              className="size-3.5 rounded-full"
                              style={{ backgroundColor: swatch.hex }}
                            />
                            <span>{swatch.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ws-description">
                  Description{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Input
                  id="ws-description"
                  placeholder="What will your team coordinate here?"
                  aria-invalid={Boolean(
                    workspaceForm.formState.errors.description
                  )}
                  {...workspaceForm.register("description")}
                />
                <FieldError
                  message={workspaceForm.formState.errors.description?.message}
                />
              </div>

              <div className="flex justify-end border-t border-border pt-4">
                <Button type="submit">
                  <span>Continue</span>
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Invite Members */}
      {step === 2 && (
        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle className="text-xl">Invite your teammates</CardTitle>
            <CardDescription>
              Add collaborators with an assigned workspace role, or skip and
              invite them later.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <form
              onSubmit={inviteForm.handleSubmit(handleAddInvite)}
              noValidate
              className="space-y-3"
            >
              <div className="grid gap-2.5 sm:grid-cols-[1fr_140px_auto]">
                <div className="space-y-1">
                  <Label htmlFor="invite-email" className="sr-only">
                    Teammate email
                  </Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="teammate@company.com"
                    aria-invalid={Boolean(inviteForm.formState.errors.email)}
                    {...inviteForm.register("email")}
                  />
                </div>

                <Controller
                  control={inviteForm.control}
                  name="role"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full" aria-label="Select role">
                        <SelectValue placeholder="Role" />
                      </SelectTrigger>
                      <SelectContent>
                        {INVITE_ROLES.map((roleOpt) => (
                          <SelectItem key={roleOpt.value} value={roleOpt.value}>
                            {roleOpt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />

                <Button type="submit" variant="outline">
                  <Plus className="size-4" />
                  <span>Add</span>
                </Button>
              </div>
              <FieldError
                message={inviteForm.formState.errors.email?.message}
              />
            </form>

            {/* Invitee chips */}
            <div className="min-h-[108px] rounded-xl border border-border bg-muted/25 p-3.5">
              {invites.length === 0 ? (
                <div className="flex h-[78px] flex-col items-center justify-center gap-1 text-center">
                  <Users className="size-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    No invitations queued yet. Add emails above or skip this
                    step.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Pending invitations ({invites.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {invites.map((invite) => (
                      <span
                        key={invite.email}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card py-1 pr-1.5 pl-2.5 text-xs shadow-2xs"
                      >
                        <span className="font-medium text-foreground">
                          {invite.email}
                        </span>
                        <Badge
                          variant="secondary"
                          className="h-4 rounded px-1 font-mono text-[10px]"
                        >
                          {invite.role}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => handleRemoveInvite(invite.email)}
                          aria-label={`Remove ${invite.email}`}
                          className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep(1)}
              >
                <ArrowLeft className="size-4" />
                <span>Back</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSkipInvites}
                >
                  Skip
                </Button>
                <Button type="button" onClick={() => setStep(3)}>
                  <span>Continue</span>
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Create First Space */}
      {step === 3 && (
        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle className="text-xl">Create your first space</CardTitle>
            <CardDescription>
              Spaces group related folders, lists, and team workflows inside{" "}
              <span className="font-medium text-foreground">
                {workspaceData.name}
              </span>
              .
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={spaceForm.handleSubmit(handleSpaceNext)}
              noValidate
              className="space-y-5"
            >
              <div className="space-y-1.5">
                <Label htmlFor="space-name">Space name</Label>
                <Input
                  id="space-name"
                  placeholder="Core Engineering"
                  aria-invalid={Boolean(spaceForm.formState.errors.name)}
                  {...spaceForm.register("name")}
                />
                <FieldError
                  message={spaceForm.formState.errors.name?.message}
                />
              </div>

              <div className="space-y-2">
                <Label>Space icon</Label>
                <Controller
                  control={spaceForm.control}
                  name="icon"
                  render={({ field }) => {
                    return (
                      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                        {SPACE_ICONS.map(({ id, label, Icon }) => {
                          const selected = field.value === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => field.onChange(id)}
                              aria-label={`${label} icon`}
                              aria-pressed={selected}
                              className={cn(
                                "flex flex-col items-center justify-center gap-1 rounded-lg border py-2 text-[11px] transition-colors",
                                selected
                                  ? "border-foreground bg-muted/70 font-medium text-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Icon
                                className="size-4"
                                style={
                                  selected
                                    ? { color: activeSpaceColor }
                                    : undefined
                                }
                              />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label>Space color</Label>
                <Controller
                  control={spaceForm.control}
                  name="color"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-2">
                      {COLOR_SWATCHES.map((swatch) => {
                        const selected = field.value === swatch.hex;
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => field.onChange(swatch.hex)}
                            aria-label={`Select ${swatch.label} space color`}
                            aria-pressed={selected}
                            className={cn(
                              "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                              selected
                                ? "border-foreground bg-muted/60 text-foreground"
                                : "border-border bg-background text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <span
                              className="size-3.5 rounded-full"
                              style={{ backgroundColor: swatch.hex }}
                            />
                            <span>{swatch.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
              </div>

              <div className="space-y-2">
                <Label>Space visibility</Label>
                <Controller
                  control={spaceForm.control}
                  name="isPrivate"
                  render={({ field }) => (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => field.onChange(false)}
                        aria-pressed={!field.value}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
                          !field.value
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background hover:bg-muted/40"
                        )}
                      >
                        <Globe className="mt-0.5 size-4 shrink-0 text-primary" />
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            Public to workspace
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            All workspace members can view and join.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => field.onChange(true)}
                        aria-pressed={field.value}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
                          field.value
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background hover:bg-muted/40"
                        )}
                      >
                        <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            Private space
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Restricted to you and explicitly invited members.
                          </p>
                        </div>
                      </button>
                    </div>
                  )}
                />
              </div>

              <div className="flex items-center justify-between border-t border-border pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(2)}
                >
                  <ArrowLeft className="size-4" />
                  <span>Back</span>
                </Button>
                <Button type="submit">
                  <span>Review setup</span>
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Setup Complete Summary */}
      {step === 4 && (
        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle className="text-xl">Setup complete</CardTitle>
            <CardDescription>
              Review your workspace configuration before entering PulseFlow.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <FormErrorAlert message={launchError} />

            <div className="space-y-3">
              {/* Workspace Summary */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg font-heading text-sm font-semibold text-white"
                    style={{ backgroundColor: workspaceData.logoColor }}
                  >
                    {workspaceData.initials.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {workspaceData.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {workspaceData.description || "Default workspace settings"}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setStep(1)}
                  disabled={isLaunching}
                >
                  Edit
                </Button>
              </div>

              {/* Space Summary */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: spaceData.color }}
                  >
                    <SelectedSpaceIcon className="size-4.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {spaceData.name}
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {spaceData.isPrivate ? "Private" : "Public"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      First space · Includes Sprint Backlog list
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setStep(3)}
                  disabled={isLaunching}
                >
                  Edit
                </Button>
              </div>

              {/* Invitations Summary */}
              <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3.5">
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-foreground">
                    Team invitations ({invites.length})
                  </p>
                  {invites.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No pending invitations. You can invite teammates anytime.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {invites.map((invite) => (
                        <Badge
                          key={invite.email}
                          variant="secondary"
                          className="font-normal"
                        >
                          {invite.email} ({invite.role})
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setStep(2)}
                  disabled={isLaunching}
                >
                  Edit
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-border pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={isLaunching}
                onClick={() => setStep(3)}
              >
                <ArrowLeft className="size-4" />
                <span>Back</span>
              </Button>

              <Button
                type="button"
                disabled={isLaunching}
                onClick={() => void handleLaunchWorkspace()}
              >
                {isLaunching ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                <span>
                  {isLaunching ? "Preparing workspace..." : "Launch workspace"}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
