import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Share your journey",
  // Invite links are private: keep them out of search engines.
  robots: { index: false, follow: false },
};

export default function TravellerLayout({ children }: { children: ReactNode }) {
  return children;
}
