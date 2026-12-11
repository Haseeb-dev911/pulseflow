"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  ChevronDown,
  KeyRound,
  LogOut,
  Settings,
  UserPen,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { ROLE_LABELS, useRole } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";

export function UserProfileMenu() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const changePassword = useAuthStore((state) => state.changePassword);
  const resetWorkspaceState = useWorkspaceStore(
    (state) => state.resetWorkspaceState
  );
  const effectiveRole = useRole() ?? user?.role ?? "MEMBER";

  const [profileDialogOpen, setProfileDialogOpen] = React.useState(false);
  const [profileTab, setProfileTab] = React.useState<"profile" | "password">(
    "profile"
  );

  // Profile form state (only name & password)
  const [name, setName] = React.useState("");
  const [savingProfile, setSavingProfile] = React.useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);

  const openProfileDialog = (initialTab: "profile" | "password" = "profile") => {
    if (!user) return;
    setName(user.name ?? "");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setProfileTab(initialTab);
    setProfileDialogOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.error("Name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateProfile({
        name: trimmedName,
      });
      if (!res.success) {
        toast.error(res.error ?? "Could not update profile.");
        return;
      }
      if (res.user) {
        useWorkspaceStore.setState((state) => ({
          members: state.members.map((m) =>
            m.userId === res.user!.id && m.user
              ? {
                  ...m,
                  user: {
                    ...m.user,
                    name: res.user!.name,
                    title: res.user!.title,
                    initials: res.user!.initials,
                    avatarColor: res.user!.avatarColor,
                  },
                }
              : m
          ),
        }));
      }
      toast.success("Profile updated");
      setProfileDialogOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Enter your current password.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changePassword({
        currentPassword,
        newPassword,
      });
      if (!res.success) {
        toast.error(res.error ?? "Could not change password.");
        return;
      }
      toast.success("Password updated successfully");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setProfileDialogOpen(false);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    resetWorkspaceState();
    toast.success("Signed out");
    router.replace("/login");
  };

  if (!user) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-2 rounded-full pl-1 pr-2 hover:bg-muted/80"
            aria-label="Open user profile menu"
          >
            <Avatar className="size-6">
              <AvatarFallback
                className="text-[11px] font-semibold text-white"
                style={{ backgroundColor: user.avatarColor }}
              >
                {user.initials}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-28 truncate text-xs font-medium text-foreground sm:inline">
              {user.name}
            </span>
            <Badge
              variant="outline"
              className="hidden h-4 px-1 font-mono text-[9.5px] md:inline-flex"
            >
              {effectiveRole}
            </Badge>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-72 p-1.5">
          <DropdownMenuLabel className="px-2 py-1.5 font-normal">
            <div className="flex items-center gap-2.5">
              <Avatar className="size-9 shrink-0">
                <AvatarFallback
                  className="text-xs font-semibold text-white"
                  style={{ backgroundColor: user.avatarColor }}
                >
                  {user.initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {user.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {user.email}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-primary">
                  {ROLE_LABELS[effectiveRole]}
                </p>
              </div>
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => openProfileDialog("profile")}
            className="cursor-pointer"
          >
            <UserPen className="size-3.5 text-muted-foreground" />
            <span>Edit profile</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => openProfileDialog("password")}
            className="cursor-pointer"
          >
            <KeyRound className="size-3.5 text-muted-foreground" />
            <span>Change password</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem asChild className="cursor-pointer">
            <Link href="/my-tasks" className="flex items-center gap-2">
              <CheckSquare className="size-3.5 text-muted-foreground" />
              <span>My Tasks</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="cursor-pointer">
            <Link href="/settings" className="flex items-center gap-2">
              <Settings className="size-3.5 text-muted-foreground" />
              <span>Workspace settings</span>
            </Link>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            variant="destructive"
            onClick={handleLogout}
            className="cursor-pointer"
          >
            <LogOut className="size-3.5" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Account &amp; Security</DialogTitle>
            <DialogDescription>
              Update your display name or account password.
            </DialogDescription>
          </DialogHeader>

          <Tabs
            value={profileTab}
            onValueChange={(v) => setProfileTab(v as "profile" | "password")}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="password">Password</TabsTrigger>
            </TabsList>

            <TabsContent value="profile" className="mt-4">
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="account-name">Full name</Label>
                  <Input
                    id="account-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    required
                  />
                </div>

                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setProfileDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={savingProfile}>
                    {savingProfile ? "Saving..." : "Save profile"}
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>

            <TabsContent value="password" className="mt-4">
              <form onSubmit={handleSavePassword} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="account-current-pw">Current password</Label>
                  <Input
                    id="account-current-pw"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="account-new-pw">New password</Label>
                  <Input
                    id="account-new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="account-confirm-pw">
                    Confirm new password
                  </Label>
                  <Input
                    id="account-confirm-pw"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                  />
                </div>

                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setProfileDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={savingPassword}>
                    {savingPassword ? "Updating..." : "Update password"}
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </>
  );
}
