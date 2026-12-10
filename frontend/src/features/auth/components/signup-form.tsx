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
import {
  FieldError,
  FormErrorAlert,
  PasswordInput,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";

const signupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Accept the terms and privacy notice to continue.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export function SignupForm() {
  const router = useRouter();
  const signup = useAuthStore((s) => s.signup);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  React.useEffect(() => {
    clearError();
  }, [clearError]);

  async function onSubmit(values: SignupFormValues) {
    clearError();
    const result = await signup({
      name: values.name,
      email: values.email,
      password: values.password,
    });

    if (!result.success || !result.user) {
      toast.error(result.error ?? "Unable to create account.");
      return;
    }

    toast.success("Account created", {
      description: `Verification instructions prepared for ${result.user.email}`,
    });
    router.push(
      `/verify-email?email=${encodeURIComponent(result.user.email)}`
    );
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Create your PulseFlow account</CardTitle>
        <CardDescription>
          Set up your profile first, then configure your workspace and spaces.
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
            <Label htmlFor="signup-name">Full name</Label>
            <Input
              id="signup-name"
              type="text"
              autoComplete="name"
              placeholder="Alex Rivera"
              aria-invalid={Boolean(errors.name)}
              disabled={isSubmitting}
              {...register("name", {
                onChange: () => storeError && clearError(),
              })}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-email">Work email</Label>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder="alex@company.com"
              aria-invalid={Boolean(errors.email)}
              disabled={isSubmitting}
              {...register("email", {
                onChange: () => storeError && clearError(),
              })}
            />
            <FieldError message={errors.email?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-password">Password</Label>
            <PasswordInput
              id="signup-password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              aria-invalid={Boolean(errors.password)}
              disabled={isSubmitting}
              {...register("password")}
            />
            <FieldError message={errors.password?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-confirm-password">Confirm password</Label>
            <PasswordInput
              id="signup-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              aria-invalid={Boolean(errors.confirmPassword)}
              disabled={isSubmitting}
              {...register("confirmPassword")}
            />
            <FieldError message={errors.confirmPassword?.message} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-start gap-2.5">
              <Controller
                control={control}
                name="acceptTerms"
                render={({ field }) => (
                  <Checkbox
                    id="signup-terms"
                    checked={field.value}
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                    aria-invalid={Boolean(errors.acceptTerms)}
                    disabled={isSubmitting}
                    className="mt-0.5"
                  />
                )}
              />
              <Label
                htmlFor="signup-terms"
                className="cursor-pointer text-xs leading-relaxed font-normal text-muted-foreground"
              >
                I agree to the PulseFlow Workspace Terms of Service and Privacy
                Policy.
              </Label>
            </div>
            <FieldError message={errors.acceptTerms?.message} />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            <span>
              {isSubmitting ? "Creating account..." : "Create account"}
            </span>
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
