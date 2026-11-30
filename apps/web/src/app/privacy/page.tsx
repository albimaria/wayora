import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How WAYORA handles your account and location data.",
};

const RETENTION_DAYS = 30;

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <Link href="/" aria-label="WAYORA home">
        <Logo />
      </Link>
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">Privacy notice</h1>
      <p className="mt-2 text-sm text-muted">A plain-language summary of what WAYORA stores, who can see it and for how long.</p>

      <div className="mt-10 space-y-8 text-[15px] leading-relaxed">
        <Section title="Sharing your location (travellers)">
          <ul>
            <li>Your location is shared only after you open the invite link and tap &ldquo;Share my location&rdquo;.</li>
            <li>Only the person who invited you can see it, and only for that journey. You never need an account.</li>
            <li>
              Sharing works while the WAYORA page is open. It stops when you tap &ldquo;Stop sharing&rdquo;, when you
              arrive, or when the journey is ended.
            </li>
            <li>You can see the pickup point, but never where the person who invited you is starting from.</li>
          </ul>
        </Section>

        <Section title="Your account (people waiting)">
          <ul>
            <li>We store your name, email and a one-way hash of your password (never the password itself).</li>
            <li>
              For each journey we store the pickup point, where you start from (visible only to you), any checkpoints,
              and the traveller&apos;s shared positions.
            </li>
            <li>You can delete a journey, or your whole account with everything in it, at any time from WAYORA.</li>
          </ul>
        </Section>

        <Section title="How long data is kept">
          <ul>
            <li>
              The detailed location history of a finished journey is deleted automatically {RETENTION_DAYS} days after
              it was recorded. The journey summary stays until you delete it.
            </li>
            <li>Signed-out sessions are removed after 7 days.</li>
          </ul>
        </Section>

        <Section title="Services WAYORA uses">
          <ul>
            <li>
              <strong>Hosting</strong>: when WAYORA runs online, the website is served by Vercel, the server by
              Render and the database by TiDB Cloud. They store and process the data above on WAYORA&apos;s behalf.
            </li>
            <li>
              <strong>OpenStreetMap</strong> map images are loaded by your browser, so their servers see your IP address.
            </li>
            <li>
              <strong>Place search</strong> (Photon, or OpenStreetMap&apos;s Nominatim as a fallback) receives the text you search for from the
              WAYORA server, with a location rounded to about 10 km. Your IP address is not shared.
            </li>
            <li>
              <strong>Travel times</strong>: if enabled, the WAYORA server sends the traveller&apos;s current position and
              the pickup point to OpenRouteService to calculate road travel time.
            </li>
            <li>
              <strong>Notifications</strong> are delivered by your browser&apos;s push service (for Chrome, Google). The
              message content is encrypted.
            </li>
            <li>
              <strong>WhatsApp</strong> is only used if you choose to send an invite link with it.
            </li>
          </ul>
        </Section>

        <Section title="Cookies">
          <p>WAYORA uses cookies only to keep you signed in. There are no advertising or tracking cookies.</p>
        </Section>
      </div>

      <p className="mt-12 text-sm text-muted">
        <Link href="/" className="font-medium text-accent hover:underline">
          ← Back to WAYORA
        </Link>
      </p>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <div className="text-muted [&_li]:mt-1.5 [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </section>
  );
}
