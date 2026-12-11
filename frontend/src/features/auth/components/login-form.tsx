"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Loader2, MailCheck } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FieldError,
  FormErrorAlert,
  PasswordInput,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(1, "Password is required.")
    .min(6, "Password must be at least 6 characters."),
  rememberMe: z.boolean(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function getSafeNextUrl(rawNext: string | null): string | null {
  if (!rawNext) return null;
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return null;
  }
  return trimmed;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const reasonParam = searchParams.get("reason");

  const login = useAuthStore((s) => s.login);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const sessionExpired = useAuthStore((s) => s.sessionExpired);
  const clearSessionExpired = useAuthStore((s) => s.clearSessionExpired);
  const initializeWorkspaces = useWorkspaceStore((s) => s.initializeWorkspaces);

  const [bannerDismissed, setBannerDismissed] = React.useState(false);
  const [wasSessionExpired] = React.useState(
    () => reasonParam === "session_expired" || sessionExpired
  );
  const [unverifiedEmail, setUnverifiedEmail] = React.useState<string | null>(
    null
  );

  const showSessionExpiredBanner =
    !bannerDismissed &&
    (wasSessionExpired || reasonParam === "session_expired" || sessionExpired);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: true,
    },
  });

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  React.useEffect(() => {
    if (sessionExpired) {
      clearSessionExpired();
    }
  }, [sessionExpired, clearSessionExpired]);

  async function onSubmit(values: LoginFormValues) {
    clearError();
    clearSessionExpired();
    setBannerDismissed(true);
    setUnverifiedEmail(null);

    const result = await login({
      email: values.email,
      password: values.password,
    });

    if (!result.success || !result.user) {
      if (result.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(values.email.trim().toLowerCase());
      }
      toast.error(result.error ?? "Unable to sign in.");
      return;
    }

    toast.success(`Welcome back, ${result.user.name}`);
    await bootstrapSession(true);
    await initializeWorkspaces();

    const safeNext = getSafeNextUrl(nextParam);
    const fallbackRoute = result.user.hasCompletedOnboarding
      ? "/home"
      : "/onboarding";
    router.push(safeNext ?? fallbackRoute);
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Sign in to PulseFlow</CardTitle>
        <CardDescription>
          Enter your work email and password to open your workspace.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {showSessionExpiredBanner && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-0.5 leading-snug">
              <p className="font-medium">Session expired</p>
              <p className="text-amber-700/90 dark:text-amber-300/90">
                Your session timed out for security. Please sign in again to
                continue.
              </p>
            </div>
          </div>
        )}

        <FormErrorAlert message={storeError} />

        {unverifiedEmail && (
          <div className="flex flex-col gap-2 rounded-lg border border-primary/25 bg-primary/5 p-3 text-xs">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <MailCheck className="size-4 text-primary" />
              <span>Email verification required</span>
            </div>
            <p className="text-muted-foreground">
              Verify{" "}
              <span className="font-medium text-foreground">
                {unverifiedEmail}
              </span>{" "}
              before signing in.
            </p>
            <Button asChild variant="outline" size="sm" className="w-fit">
              <Link
                href={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
              >
                Verify email now
              </Link>
            </Button>
          </div>
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Work email</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              aria-invalid={Boolean(errors.email)}
              disabled={isSubmitting}
              {...register("email", {
                onChange: () => {
                  if (storeError) clearError();
                  if (unverifiedEmail) setUnverifiedEmail(null);
                },
              })}
            />
            <FieldError message={errors.email?.message} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              disabled={isSubmitting}
              {...register("password", {
                onChange: () => storeError && clearError(),
              })}
            />
            <FieldError message={errors.password?.message} />
          </div>

          <div className="flex items-center gap-2">
            <Controller
              control={control}
              name="rememberMe"
              render={({ field }) => (
                <Checkbox
                  id="login-remember"
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  disabled={isSubmitting}
                />
              )}
            />
            <Label
              htmlFor="login-remember"
              className="cursor-pointer text-xs font-normal text-muted-foreground"
            >
              Keep me signed in on this browser
            </Label>
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            <span>{isSubmitting ? "Signing in..." : "Sign in"}</span>
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Don&apos;t have a workspace account?{" "}
          <Link
            href="/signup"
            className="font-medium text-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
