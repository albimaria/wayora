"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { JourneyForm } from "@/components/journey-form";
import { api } from "@/lib/api";
import type { Journey } from "@/lib/types";

export default function NewJourneyPage() {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Journeys
      </Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">New journey</h1>
      <p className="mt-1 mb-8 text-sm text-muted">
        Two quick steps. Then you&apos;ll get a link to send to the person travelling.
      </p>
      <JourneyForm
        submitLabel="Create journey & get link"
        allowSaveDestination
        onCancel={() => router.push("/dashboard")}
        onSubmit={async (values) => {
          const { journey } = await api<{ journey: Journey; inviteToken: string }>("/journeys", {
            method: "POST",
            body: values,
          });
          router.replace(`/journeys/${journey.id}?created=1`);
        }}
      />
    </div>
  );
}
