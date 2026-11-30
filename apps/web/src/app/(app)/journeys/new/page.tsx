import NewJourneyPage from "./page-client";

/**
 * This page renders in the browser after the session loads, so Next.js can't
 * validate it for instant navigation. Route segment config must be exported
 * from a server module, so the client UI lives in ./page-client.tsx.
 * https://nextjs.org/docs/app/guides/instant-navigation#opting-out
 */
export const instant = false;

export default function Page() {
  return <NewJourneyPage />;
}
