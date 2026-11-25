import { API_BASE } from "./config";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly messages: string[],
  ) {
    super(messages[0] ?? "Something went wrong");
    this.name = "ApiError";
  }
}

let refreshInFlight: Promise<boolean> | null = null;

/** Renews the session once, even if several requests ask at the same time. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    credentials: "same-origin",
  })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
}

/**
 * Calls the WAYORA API. When the short-lived sign-in token has expired, it
 * renews the session and retries once. If the retry is still rejected, the
 * caller gets an ApiError with status 401 (signed out).
 */
export async function api<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const { method = "GET", body } = options;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, ["Can't reach WAYORA. Check your connection and try again."]);
  }

  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    // Retry even if this tab's refresh lost a race with another tab:
    // the browser may already hold the new cookies.
    await refreshSession();
    return api<T>(path, options, false);
  }

  if (!res.ok) {
    let messages = [`Request failed (${res.status})`];
    try {
      const data = (await res.json()) as { message?: string | string[] };
      if (data.message) messages = Array.isArray(data.message) ? data.message : [data.message];
    } catch {
      // keep the generic message
    }
    if (res.status === 429) messages = ["Too many attempts. Please wait a minute and try again."];
    throw new ApiError(res.status, messages);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Turns API validation messages like "email: Enter a valid email" into friendly text. */
export function friendlyMessages(error: unknown): string[] {
  if (error instanceof ApiError) {
    return error.messages.map((message) => message.replace(/^[\w.]+: /, ""));
  }
  return ["Something went wrong. Please try again."];
}
