import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = {
  title: "Sign in — PulseFlow",
  description: "Sign in to your PulseFlow workspace.",
};

export default function LoginPage() {
  return <LoginForm />;
}
