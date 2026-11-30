"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { FormErrors, TextField } from "@/components/ui/field";
import { api, friendlyMessages } from "@/lib/api";
import type { User } from "@/lib/types";

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
        <p className="mt-1 text-sm text-muted">
          Manage your details. Read how WAYORA handles location data in the{" "}
          <Link href="/privacy" className="font-medium text-accent hover:underline">
            privacy notice
          </Link>
          .
        </p>
      </div>
      <ProfileSection />
      <PasswordSection />
      <DeleteSection />
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-6">
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function ProfileSection() {
  const { user, setUser } = useSession();
  const [name, setName] = useState(user.name);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors([]);
    setSaved(false);
    try {
      const { user: updated } = await api<{ user: User }>("/me", { method: "PATCH", body: { name: name.trim() } });
      setUser(updated);
      setSaved(true);
    } catch (error) {
      setErrors(friendlyMessages(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Your details">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormErrors messages={errors} />
        <TextField label="Email" value={user.email} disabled hint="Your sign-in email can't be changed yet." />
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          hint="Shown to the people you invite, e.g. “Albi is waiting for you”."
          required
        />
        <div className="flex items-center gap-3">
          <Button type="submit" loading={saving} disabled={!name.trim() || name.trim() === user.name}>
            Save
          </Button>
          {saved && <span className="text-sm text-muted">Saved ✓</span>}
        </div>
      </form>
    </Card>
  );
}

function PasswordSection() {
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (form.get("newPassword") !== form.get("confirmPassword")) {
      setErrors(["The new passwords don't match."]);
      return;
    }
    setSaving(true);
    setErrors([]);
    setDone(false);
    try {
      await api("/me/password", {
        method: "POST",
        body: { currentPassword: form.get("currentPassword"), newPassword: form.get("newPassword") },
      });
      formElement.reset();
      setDone(true);
    } catch (error) {
      setErrors(friendlyMessages(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Change password">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormErrors messages={errors} />
        <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
        <TextField
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          hint="At least 8 characters."
          required
        />
        <TextField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" required />
        <div className="flex items-center gap-3">
          <Button type="submit" loading={saving}>
            Change password
          </Button>
          {done && <span className="text-sm text-muted">Password changed. Other devices were signed out.</span>}
        </div>
      </form>
    </Card>
  );
}

function DeleteSection() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    if (!confirm("Delete your account and all journeys, places and location history permanently?")) return;
    setDeleting(true);
    setErrors([]);
    try {
      await api("/me", { method: "DELETE", body: { password } });
      router.replace("/");
    } catch (error) {
      setErrors(friendlyMessages(error));
      setDeleting(false);
    }
  }

  return (
    <Card title="Delete account">
      <p className="text-sm text-muted">
        Permanently deletes your account with all journeys, saved places, invite links and location history. This
        can&apos;t be undone.
      </p>
      {open ? (
        <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          <FormErrors messages={errors} />
          <TextField label="Enter your password to confirm" name="password" type="password" autoComplete="current-password" required />
          <div className="flex gap-3">
            <Button type="submit" variant="danger" loading={deleting}>
              Delete my account
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={deleting}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="danger" className="mt-4" onClick={() => setOpen(true)}>
          Delete account…
        </Button>
      )}
    </Card>
  );
}
