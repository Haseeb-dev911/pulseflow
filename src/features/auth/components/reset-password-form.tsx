"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FieldError,
  FormErrorAlert,
  PasswordInput,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(4, "Enter the reset token from your link."),
    newPassword: z
      .string()
      .min(6, "New password must be at least 6 characters."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenParam = searchParams.get("token") ?? "pf-reset-demo";
  const emailParam = searchParams.get("email");

  const resetPassword = useAuthStore((s) => s.resetPassword);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const [isCompleted, setIsCompleted] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: tokenParam,
      newPassword: "",
      confirmPassword: "",
    },
  });

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  async function onSubmit(values: ResetPasswordValues) {
    clearError();
    const result = await resetPassword({
      token: values.token,
      newPassword: values.newPassword,
    });

    if (!result.success) {
      toast.error(result.error ?? "Unable to reset password.");
      return;
    }

    setIsCompleted(true);
    toast.success("Password updated", {
      description: "Sign in with your new credentials.",
    });
  }

  if (isCompleted) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex size-10 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-5" />
          </div>
          <CardTitle className="text-xl">Password updated</CardTitle>
          <CardDescription>
            Your password has been updated
            {emailParam ? ` for ${emailParam}` : ""}. You can now sign in.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Button
            type="button"
            className="w-full"
            onClick={() => router.push("/login")}
          >
            Continue to sign in
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Choose a new password</CardTitle>
        <CardDescription>
          {emailParam
            ? `Updating credentials for ${emailParam}.`
            : "Enter a new password for your PulseFlow account."}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <FormErrorAlert message={storeError} />

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="reset-token">Reset token</Label>
            <Input
              id="reset-token"
              type="text"
              className="font-mono text-xs"
              aria-invalid={Boolean(errors.token)}
              disabled={isSubmitting}
              {...register("token", {
                onChange: () => storeError && clearError(),
              })}
            />
            <FieldError message={errors.token?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">New password</Label>
            <PasswordInput
              id="reset-new-password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              aria-invalid={Boolean(errors.newPassword)}
              disabled={isSubmitting}
              {...register("newPassword")}
            />
            <FieldError message={errors.newPassword?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password">Confirm new password</Label>
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              aria-invalid={Boolean(errors.confirmPassword)}
              disabled={isSubmitting}
              {...register("confirmPassword")}
            />
            <FieldError message={errors.confirmPassword?.message} />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            <span>{isSubmitting ? "Updating..." : "Update password"}</span>
          </Button>
        </form>

        <div className="text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
