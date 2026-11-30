import Link from "next/link";
import { ApiStatus } from "@/components/api-status";
import { Logo } from "@/components/brand/logo";
import { buttonClass, ButtonLink } from "@/components/ui/button";

const FEATURES = [
  {
    name: "Live Journey Tracking",
    text: "See where your traveller is on a live map, updated as they move.",
  },
  {
    name: "Smart ETA",
    text: "Distance and arrival time to the place that matters, not just their location.",
  },
  {
    name: "Custom Destinations",
    text: "Measure against a bus stand, station or airport instead of your home.",
  },
  {
    name: "Journey Checkpoints",
    text: "Mark a town on the route and get told the moment they pass it.",
  },
  {
    name: "Smart Departure Reminder",
    text: "WAYORA works out when you should leave so you arrive right on time.",
  },
  {
    name: "Journey Sharing",
    text: "Send a secure link on WhatsApp. They tap, allow location, done. No app to install.",
  },
];

const STEPS = [
  {
    title: "Create the journey",
    text: "Pick where you'll meet them, like the bus stand, and add a checkpoint on the route.",
  },
  {
    title: "Send the link",
    text: "Share the invite on WhatsApp. Your traveller opens it in their browser and taps Allow.",
  },
  {
    title: "Know when to move",
    text: "Watch distance and ETA update, and get an alert when it's time to leave.",
  },
];

export default function Home() {
  return (
    <>
      <header className="border-b border-border bg-surface/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Logo />
          <div className="flex items-center gap-6">
            <nav className="hidden gap-8 text-sm text-muted sm:flex">
              <a href="#features" className="hover:text-foreground">
                Features
              </a>
              <a href="#how-it-works" className="hover:text-foreground">
                How it works
              </a>
            </nav>
            <ButtonLink href="/login" variant="secondary">
              Sign in
            </ButtonLink>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <p className="text-sm font-medium tracking-wide text-accent">
              Every journey. One step ahead.
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-balance sm:text-5xl">
              Know when they arrive. Not just where they are.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted text-pretty">
              Track journeys in real time, calculate arrival times, set smart checkpoints and
              know exactly when it&apos;s time to move.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href="/signup" className="px-5 py-3">
                Start Tracking
              </ButtonLink>
              <a href="#features" className={buttonClass("secondary", "px-5 py-3")}>
                Explore Wayora
              </a>
            </div>
          </div>

          <JourneyPreview />
        </section>

        <section id="features" className="border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="text-2xl font-semibold tracking-tight">Everything you need to time it right</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <div key={feature.name} className="rounded-2xl border border-border p-6">
                  <h3 className="font-semibold">{feature.name}</h3>
                  <p className="mt-2 text-sm text-muted">{feature.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-border">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="rounded-2xl border border-border bg-surface p-6">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-teal/15 text-sm font-semibold text-accent">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm text-muted">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>
            WAYORA · Every journey. One step ahead. ·{" "}
            <Link href="/privacy" className="hover:text-foreground hover:underline">
              Privacy
            </Link>
          </span>
          <ApiStatus />
        </div>
      </footer>
    </>
  );
}

/** Illustration of the journey dashboard. Labelled as an example, not live data. */
function JourneyPreview() {
  return (
    <figure className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted">Example journey</p>
          <p className="mt-1 font-semibold">Relatives arriving by bus</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-teal/15 px-3 py-1 text-xs font-medium text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden />
          Live
        </span>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4">
        <div className="rounded-2xl bg-surface-muted p-4">
          <dt className="text-xs text-muted">To bus stand</dt>
          <dd className="mt-1 text-2xl font-semibold">38 km</dd>
        </div>
        <div className="rounded-2xl bg-surface-muted p-4">
          <dt className="text-xs text-muted">Arrives in</dt>
          <dd className="mt-1 text-2xl font-semibold">~55 min</dd>
        </div>
      </dl>

      <ul className="mt-6 space-y-3 text-sm">
        <li className="flex items-center justify-between">
          <span>Checkpoint · Cuddalore</span>
          <span className="font-medium text-accent">Reached 5:20 PM</span>
        </li>
        <li className="flex items-center justify-between">
          <span>Smart departure reminder</span>
          <span className="font-medium">Leave by 6:15 PM</span>
        </li>
      </ul>
      <figcaption className="sr-only">Example of the WAYORA journey dashboard</figcaption>
    </figure>
  );
}
