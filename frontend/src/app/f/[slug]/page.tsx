"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { AlertCircle, Layers } from "lucide-react";
import { FormRenderer } from "@/features/forms/components/form-renderer";
import * as formService from "@/features/forms/services/form-service";
import type { PublicFormSchema } from "@/types";

function PublicFormPageInner() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const [form, setForm] = React.useState<PublicFormSchema | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!slug) return;
    let active = true;
    formService
      .fetchPublicForm(slug)
      .then((res) => {
        if (active) setForm(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "This form is unavailable or not published."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-center gap-2 text-sm font-semibold text-muted-foreground">
          <Layers className="size-4 text-primary" />
          <span>PulseFlow Intake</span>
        </div>

        {loading ? (
          <div className="h-96 animate-pulse rounded-2xl border border-border bg-card" />
        ) : error || !form ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center space-y-3">
            <AlertCircle className="mx-auto size-8 text-muted-foreground" />
            <h1 className="font-heading text-lg font-semibold">
              Form Unavailable
            </h1>
            <p className="text-sm text-muted-foreground">
              {error ?? "This form could not be found or is no longer active."}
            </p>
          </div>
        ) : (
          <FormRenderer
            title={form.title}
            description={form.description}
            accentColor={form.accentColor}
            confirmationMessage={form.confirmationMessage}
            fields={form.fields}
            onUploadFile={(file) =>
              formService.uploadPublicFormFile(form.publicSlug, file)
            }
            onSubmit={(payload) =>
              formService.submitPublicForm(form.publicSlug, payload)
            }
          />
        )}
      </div>
    </div>
  );
}

export default function PublicFormPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-muted/30 px-4 py-10">
          <div className="mx-auto max-w-2xl h-96 animate-pulse rounded-2xl border border-border bg-card" />
        </div>
      }
    >
      <PublicFormPageInner />
    </React.Suspense>
  );
}
