import type { Metadata } from "next";
import { OnboardingWizard } from "@/features/auth/components/onboarding-wizard";

export const metadata: Metadata = {
  title: "Workspace onboarding — PulseFlow",
  description:
    "Set up your PulseFlow workspace, invite teammates, and create your first space.",
};

export default function OnboardingPage() {
  return <OnboardingWizard />;
}
