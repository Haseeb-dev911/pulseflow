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
  const tokenFromQuery = searchParams.get("token")?.trim() ?? "";

  const user = useAuthStore((s) => s.user);
  const pendingVerificationEmail = useAuthStore(
    (s) => s.pendingVerificationEmail
  );
  const verifyEmail = useAuthStore((s) => s.verifyEmail);
  const resendVerification = useAuthStore((s) => s.resendVerification);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const resolvedEmail =
    emailFromQuery ?? pendingVerificationEmail ?? user?.email ?? "";

  const [emailInput, setEmailInput] = React.useState("");
  const effectiveEmail = resolvedEmail || emailInput;
  const [code, setCode] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [isVerifying, setIsVerifying] = React.useState(false);
  const [isAutoVerifying, setIsAutoVerifying] = React.useState(
    Boolean(tokenFromQuery)
  );
  const [isResending, setIsResending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [verified, setVerified] = React.useState(false);

  const attemptedTokenRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  React.useEffect(() => {
    if (!tokenFromQuery || attemptedTokenRef.current === tokenFromQuery) {
      return;
    }
    attemptedTokenRef.current = tokenFromQuery;
    setIsAutoVerifying(true);
    clearError();

    void (async () => {
      try {
        const result = await verifyEmail({ token: tokenFromQuery });
        if (!result.success || !result.user) {
          toast.error(
            result.error ?? "Verification link is invalid or has expired."
          );
          return;
        }

        setVerified(true);
        toast.success("Email verified", {
          description: "Continuing to workspace setup.",
        });
        router.push(
          result.user.hasCompletedOnboarding ? "/home" : "/onboarding"
        );
      } finally {
        setIsAutoVerifying(false);
      }
    })();
  }, [tokenFromQuery, verifyEmail, clearError, router]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setFieldError(null);

    const targetEmail = effectiveEmail.trim();
    if (!targetEmail) {
      setFieldError("Enter the email address to verify.");
      return;
    }

    const trimmedCode = code.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setFieldError("Enter the 6-digit verification code sent to your email.");
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyEmail({
        email: targetEmail,
        code: trimmedCode,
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
    clearError();
    setFieldError(null);

    const targetEmail = effectiveEmail.trim();
    if (!targetEmail) {
      setFieldError("Enter your email address before resending a code.");
      return;
    }

    setIsResending(true);
    try {
      const result = await resendVerification(targetEmail);
      if (!result.success) {
        toast.error(result.error ?? "Failed to resend verification email.");
        return;
      }
      setCooldown(30);
      toast.success("Verification email sent", {
        description: `Check ${targetEmail} for your fresh 6-digit code and link.`,
      });
    } finally {
      setIsResending(false);
    }
  }

  const busy = isVerifying || isAutoVerifying;

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-2">
        <div className="flex size-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
          {verified ? (
            <CheckCircle2 className="size-5" />
          ) : isAutoVerifying ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <Mail className="size-5" />
          )}
        </div>
        <CardTitle className="text-xl">Verify your email</CardTitle>
        <CardDescription>
          {isAutoVerifying ? (
            "Verifying your email link..."
          ) : resolvedEmail ? (
            <>
              Enter the 6-digit verification code sent to{" "}
              <span className="font-medium text-foreground">
                {resolvedEmail}
              </span>
              .
            </>
          ) : (
            "Enter your email address and 6-digit verification code to activate your account."
          )}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <FormErrorAlert message={storeError} />

        {isAutoVerifying ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>Confirming your verification token...</span>
          </div>
        ) : (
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
                  disabled={busy}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="verify-code">Verification code</Label>
                <span className="font-mono text-[11px] text-muted-foreground">
                  6-digit code
                </span>
              </div>
              <Input
                id="verify-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\s+/g, ""));
                  setFieldError(null);
                  if (storeError) clearError();
                }}
                placeholder="123456"
                className="font-mono text-base tracking-[0.22em]"
                disabled={busy}
              />
              <FieldError message={fieldError ?? undefined} />
            </div>

            <Button type="submit" className="w-full" disabled={busy}>
              {isVerifying && <Loader2 className="size-4 animate-spin" />}
              <span>{isVerifying ? "Verifying..." : "Verify email"}</span>
            </Button>
          </form>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-border pt-3.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy || isResending || cooldown > 0}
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
