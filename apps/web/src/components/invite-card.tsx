"use client";

import { useEffect, useState } from "react";
import { api, friendlyMessages } from "@/lib/api";
import { Button, buttonClass } from "./ui/button";
import { FormErrors } from "./ui/field";

interface InviteCardProps {
  journeyId: string;
  pickupLabel: string;
  /** Emphasise the card (e.g. right after creating the journey). */
  highlight?: boolean;
}

export function inviteUrl(token: string): string {
  return `${window.location.origin}/t/${token}`;
}

export function inviteMessage(url: string, pickupLabel: string): string {
  return (
    `Hi! I'll pick you up at ${pickupLabel}. ` +
    `Please open this link and tap "Share my location" so I know when to leave: ${url}`
  );
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** The traveller's invite link with Copy / WhatsApp / Share buttons. */
export function InviteCard({ journeyId, pickupLabel, highlight }: InviteCardProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [regenerating, setRegenerating] = useState(false);
  // This card only renders in the browser (after the session loads), so reading navigator here is safe.
  const [canShare] = useState(() => typeof navigator !== "undefined" && "share" in navigator);

  useEffect(() => {
    api<{ inviteToken: string }>(`/journeys/${journeyId}/invite`)
      .then(({ inviteToken }) => setUrl(inviteUrl(inviteToken)))
      .catch((error: unknown) => setErrors(friendlyMessages(error)));
  }, [journeyId]);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrors(["Couldn't copy automatically. Press and hold the link to copy it."]);
    }
  }

  async function share() {
    if (!url) return;
    try {
      await navigator.share({ title: "WAYORA", text: inviteMessage(url, pickupLabel) });
    } catch {
      // The user closed the share sheet.
    }
  }

  async function regenerate() {
    if (!confirm("Create a new link? The old link will stop working, so you'll need to send the new one.")) return;
    setRegenerating(true);
    setErrors([]);
    try {
      const { inviteToken } = await api<{ inviteToken: string }>(`/journeys/${journeyId}/invite/regenerate`, {
        method: "POST",
      });
      setUrl(inviteUrl(inviteToken));
    } catch (error) {
      setErrors(friendlyMessages(error));
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <section
      className={`rounded-2xl border p-5 ${highlight ? "border-brand-teal bg-brand-teal/5" : "border-border bg-surface"}`}
    >
      <h2 className="font-semibold">Send this link to the traveller</h2>
      <p className="mt-1 text-sm text-muted">
        They open it in their browser and tap &ldquo;Share my location&rdquo;. No app or account needed.
      </p>
      <FormErrors messages={errors} />
      {url ? (
        <>
          <p className="mt-3 rounded-xl bg-surface-muted px-3 py-2 font-mono text-xs break-all select-all">{url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={whatsappUrl(inviteMessage(url, pickupLabel))}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass("primary")}
            >
              Share on WhatsApp
            </a>
            <Button variant="secondary" onClick={() => void copy()}>
              {copied ? "Copied ✓" : "Copy link"}
            </Button>
            {canShare && (
              <Button variant="secondary" onClick={() => void share()}>
                More…
              </Button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void regenerate()}
            disabled={regenerating}
            className="mt-3 text-xs text-muted underline-offset-2 hover:underline disabled:opacity-60"
          >
            {regenerating ? "Creating a new link…" : "Get a new link (stops the old one)"}
          </button>
        </>
      ) : (
        errors.length === 0 && <div className="mt-3 h-10 animate-pulse rounded-xl bg-surface-muted" />
      )}
    </section>
  );
}
