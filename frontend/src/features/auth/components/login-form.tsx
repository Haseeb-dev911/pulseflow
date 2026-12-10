"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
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
import { Separator } from "@/components/ui/separator";
import {
  FieldError,
  FormErrorAlert,
  PasswordInput,
} from "@/features/auth/components/auth-ui-primitives";
import { DevUserSwitcher } from "@/features/auth/components/dev-user-switcher";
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

export function LoginForm() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const initializeWorkspaces = useWorkspaceStore((s) => s.initializeWorkspaces);

  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);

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

  async function onSubmit(values: LoginFormValues) {
    clearError();
    const result = await login({
      email: values.email,
      password: values.password,
    });

    if (!result.success || !result.user) {
      toast.error(result.error ?? "Unable to sign in.");
      return;
    }

    toast.success(`Welcome back, ${result.user.name}`);
    await initializeWorkspaces();
    router.push(result.user.hasCompletedOnboarding ? "/home" : "/onboarding");
  }

  async function handleGoogleSignIn() {
    clearError();
    setIsGoogleLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      const result = await login({
        email: "maya.chen@pulseflow.dev",
        password: "mock-google-sso-session",
      });

      if (!result.success || !result.user) {
        toast.error(result.error ?? "Google sign-in failed.");
        return;
      }

      toast.success("Signed in with Google (mock SSO)", {
        description: `Session active for ${result.user.email}`,
      });
      await initializeWorkspaces();
      router.push(result.user.hasCompletedOnboarding ? "/home" : "/onboarding");
    } finally {
      setIsGoogleLoading(false);
    }
  }

  const busy = isSubmitting || isGoogleLoading;

  return (
    <div className="space-y-4">
      <Card className="shadow-xs">
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl">Sign in to PulseFlow</CardTitle>
          <CardDescription>
            Enter your work email and password to open your workspace.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <FormErrorAlert message={storeError} />

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
          >
            {isGoogleLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-4"
              >
                <path
                  d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51Z"
                  fill="#4285F4"
                />
                <path
                  d="M12 22c2.76 0 5.07-.91 6.76-2.46l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.92-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
                  fill="#34A853"
                />
                <path
                  d="M6.28 13.75A6.01 6.01 0 0 1 5.96 12c0-.61.11-1.2.32-1.75V7.61H2.87A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.39l3.21-2.64Z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 6.04c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.98 14.75 2 12 2A10 10 0 0 0 2.87 7.61l3.41 2.64c.8-2.41 3.06-4.21 5.72-4.21Z"
                  fill="#EA4335"
                />
              </svg>
            )}
            <span>
              {isGoogleLoading ? "Connecting Google..." : "Continue with Google"}
            </span>
          </Button>

          <div className="relative flex items-center py-0.5">
            <Separator className="flex-1" />
            <span className="px-2.5 text-xs text-muted-foreground">
              or continue with email
            </span>
            <Separator className="flex-1" />
          </div>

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
                disabled={busy}
                {...register("email", {
                  onChange: () => storeError && clearError(),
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
                disabled={busy}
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
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                    disabled={busy}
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

            <Button type="submit" className="w-full" disabled={busy}>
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

      <DevUserSwitcher />
    </div>
  );
}
