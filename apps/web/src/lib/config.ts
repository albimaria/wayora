/** Base URL of the WAYORA API, including the /api/v1 prefix. */
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/$/, "");
