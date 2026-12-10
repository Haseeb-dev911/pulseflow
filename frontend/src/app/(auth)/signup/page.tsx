import type { Metadata } from "next";
import { SignupForm } from "@/features/auth/components/signup-form";

export const metadata: Metadata = {
  title: "Create account — PulseFlow",
  description: "Create your PulseFlow account and set up a new workspace.",
};

export default function SignupPage() {
  return <SignupForm />;
}
