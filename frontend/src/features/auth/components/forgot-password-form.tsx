"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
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
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid account email address."),
});

type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordForm() {
  const forgotPassword = useAuthStore((s) => s.forgotPassword);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const [sentEmail, setSentEmail] = React.useState<string | null>(null);
  const [isResending, setIsResending] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  async function onSubmit(values: ForgotPasswordValues) {
    clearError();
    const result = await forgotPassword({ email: values.email });
    if (!result.success) {
      toast.error(result.error ?? "Unable to send reset link.");
      return;
    }

    setSentEmail(values.email.trim());
    toast.success("Reset instructions sent", {
      description: `If an account exists for ${values.email.trim()}, a reset link has been emailed.`,
    });
  }

  async function handleResend() {
    if (!sentEmail) return;
    setIsResending(true);
    try {
      const result = await forgotPassword({ email: sentEmail });
      if (!result.success) {
        toast.error(result.error ?? "Could not resend reset link.");
        return;
      }
      toast.success("Reset link resent", {
        description: `Sent fresh instructions to ${sentEmail}.`,
      });
    } finally {
      setIsResending(false);
    }
  }

  if (sentEmail) {
    return (
      <Card className="shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex size-10 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <MailCheck className="size-5" />
          </div>
          <CardTitle className="text-xl">Check your inbox</CardTitle>
          <CardDescription>
            If an account matches{" "}
            <span className="font-medium text-foreground">{sentEmail}</span>, we
            sent a password reset link that expires in 30 minutes.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={isResending}
            onClick={() => void handleResend()}
          >
            {isResending && <Loader2 className="size-4 animate-spin" />}
            <span>{isResending ? "Resending..." : "Resend reset link"}</span>
          </Button>

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={() => setSentEmail(null)}
              className="font-medium text-muted-foreground hover:text-foreground"
            >
              Use another email
            </button>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" />
              Back to sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Reset your password</CardTitle>
        <CardDescription>
          Enter your workspace email and we&apos;ll send you a password reset
          link.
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
            <Label htmlFor="forgot-email">Work email</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              aria-invalid={Boolean(errors.email)}
              disabled={isSubmitting}
              {...register("email", {
                onChange: () => storeError && clearError(),
              })}
            />
            <FieldError message={errors.email?.message} />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            <span>
              {isSubmitting ? "Sending link..." : "Send reset link"}
            </span>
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
