import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password — PulseFlow",
  description: "Request a password reset link for your PulseFlow account.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
