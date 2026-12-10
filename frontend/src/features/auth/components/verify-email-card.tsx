"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, Mail, RefreshCw } from "lucide-react";
import { toast } from "sonner";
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

export function VerifyEmailCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailFromQuery = searchParams.get("email");

  const user = useAuthStore((s) => s.user);
  const pendingVerificationEmail = useAuthStore(
    (s) => s.pendingVerificationEmail
  );
  const verifyEmail = useAuthStore((s) => s.verifyEmail);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const resolvedEmail =
    emailFromQuery ?? pendingVerificationEmail ?? user?.email ?? "";

  const [emailInput, setEmailInput] = React.useState("");
  const effectiveEmail = resolvedEmail || emailInput;
  const [code, setCode] = React.useState("482910");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [isVerifying, setIsVerifying] = React.useState(false);
  const [isResending, setIsResending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [verified, setVerified] = React.useState(false);

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setFieldError(null);

    const targetEmail = effectiveEmail.trim();
    if (!targetEmail) {
      setFieldError("Enter the email address to verify.");
      return;
    }
    if (code.trim().length < 4) {
      setFieldError("Enter a verification code of at least 4 characters.");
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyEmail({
        email: targetEmail,
        code: code.trim(),
      });

      if (!result.success || !result.user) {
        toast.error(result.error ?? "Verification failed.");
        return;
      }

      setVerified(true);
      toast.success("Email verified", {
        description: "Continuing to workspace setup.",
      });

      router.push(result.user.hasCompletedOnboarding ? "/home" : "/onboarding");
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleResend() {
    setIsResending(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      setCooldown(30);
      toast.success("Verification email resent", {
        description: effectiveEmail
          ? `Fresh 6-digit code prepared for ${effectiveEmail}.`
          : "Fresh 6-digit verification code prepared.",
      });
    } finally {
      setIsResending(false);
    }
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-2">
        <div className="flex size-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
          {verified ? (
            <CheckCircle2 className="size-5" />
          ) : (
            <Mail className="size-5" />
          )}
        </div>
        <CardTitle className="text-xl">Verify your email</CardTitle>
        <CardDescription>
          {resolvedEmail ? (
            <>
              Confirm the verification code sent to{" "}
              <span className="font-medium text-foreground">
                {resolvedEmail}
              </span>
              .
            </>
          ) : (
            "Confirm your email address with the verification code to activate your account."
          )}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <FormErrorAlert message={storeError} />

        <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
          {!resolvedEmail && (
            <div className="space-y-1.5">
              <Label htmlFor="verify-email-address">Email address</Label>
              <Input
                id="verify-email-address"
                type="email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  setFieldError(null);
                }}
                placeholder="name@company.com"
                disabled={isVerifying}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="verify-code">Verification code</Label>
              <span className="font-mono text-[11px] text-muted-foreground">
                Any 4+ chars in dev
              </span>
            </div>
            <Input
              id="verify-code"
              type="text"
              inputMode="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setFieldError(null);
                if (storeError) clearError();
              }}
              placeholder="482910"
              className="font-mono text-base tracking-[0.22em]"
              disabled={isVerifying}
            />
            <FieldError message={fieldError ?? undefined} />
          </div>

          <Button type="submit" className="w-full" disabled={isVerifying}>
            {isVerifying && <Loader2 className="size-4 animate-spin" />}
            <span>{isVerifying ? "Verifying..." : "Verify email"}</span>
          </Button>
        </form>

        <div className="flex items-center justify-between gap-2 border-t border-border pt-3.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isResending || cooldown > 0}
            onClick={() => void handleResend()}
            className="text-xs"
          >
            <RefreshCw
              className={`size-3.5 ${isResending ? "animate-spin" : ""}`}
            />
            <span>
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
            </span>
          </Button>

          <Link
            href="/login"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
