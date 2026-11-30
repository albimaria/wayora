"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { API_BASE } from "./config";
import { FINISHED_STATUSES, type Journey } from "./types";

export type StreamState = "connecting" | "live" | "reconnecting" | "closed";

/**
 * Subscribes to a journey's live updates (Server-Sent Events). If the
 * connection drops (e.g. the sign-in token expired), it renews the session and
 * reconnects with a growing delay. Stops once the journey has finished.
 */
export function useJourneyStream(journeyId: string, onUpdate: (journey: Journey) => void): StreamState {
  const [state, setState] = useState<StreamState>("connecting");
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      source = new EventSource(`${API_BASE}/journeys/${journeyId}/stream`);
      source.addEventListener("open", () => {
        attempts = 0;
        setState("live");
      });
      source.addEventListener("journey", (event) => {
        const journey = JSON.parse((event as MessageEvent<string>).data) as Journey;
        onUpdateRef.current(journey);
        if (FINISHED_STATUSES.includes(journey.status)) {
          stopped = true;
          source?.close();
          setState("closed");
        }
      });
      source.addEventListener("error", () => {
        source?.close();
        if (stopped) return;
        setState("reconnecting");
        attempts += 1;
        const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempts, 5));
        retryTimer = setTimeout(() => {
          // A cheap authenticated call renews the session if the token expired.
          api("/me")
            .catch(() => undefined)
            .finally(connect);
        }, delay);
      });
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      source?.close();
    };
  }, [journeyId]);

  return state;
}
