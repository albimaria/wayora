"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormErrors, TextField } from "@/components/ui/field";
import { api, friendlyMessages } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setErrors([]);
    try {
      await api("/auth/register", {
        method: "POST",
        body: { name: form.get("name"), email: form.get("email"), password: form.get("password") },
      });
      router.replace("/dashboard");
    } catch (error) {
      setErrors(friendlyMessages(error));
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Know when they arrive. Not just where they are.</p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormErrors messages={errors} />
        <TextField label="Your name" name="name" autoComplete="name" required autoFocus maxLength={100} />
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          hint="At least 8 characters."
        />
        <Button type="submit" className="w-full" loading={submitting}>
          Start Tracking
        </Button>
      </form>
      <p className="mt-4 text-center text-xs text-muted">
        By creating an account you agree to how WAYORA handles data, described in the{" "}
        <Link href="/privacy" className="underline hover:text-foreground">
          privacy notice
        </Link>
        .
      </p>
      <p className="mt-4 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
