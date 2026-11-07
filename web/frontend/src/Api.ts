import { API_HOST } from "./config/config";

/**
 * Wrapper around fetch() for the API.
 *  - Prefixes path with API_HOST
 *  - Adds optional query params (undefined/null values are skipped)
 *  - Attaches the stored token as a Bearer header
 *  - On 401: clears the token, redirects to /login, and throws
 *
 * Returns the raw Response. The caller checks res.ok and parses the body.
 *
 * Usage:
 *   await fetchApi("/transactions", {}, { account: "checking", limit: 50 });
 *   await fetchApi("/transactions", { method: "POST", body: JSON.stringify(row),
 *                                     headers: { "Content-Type": "application/json" } });
 */
export async function fetchApi(
  path: string,
  init: RequestInit = {},
  params: Record<string, string | number | boolean | null | undefined> = {}
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) query.set(key, String(value));
  }
  const qs = query.toString();
  const url = `${API_HOST}${path}${qs ? `?${qs}` : ""}`;

  const token = localStorage.getItem("token");
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    localStorage.removeItem("token");
    window.location.href = "/user/login";
    throw new Error("Unauthorized");
  }

  return res;
}

/**
 * The API's error message from a failed response: its `detail`, or the status when there isn't one.
 */
export async function apiError(res: Response): Promise<string> {
  const detail = (await res.json().catch(() => null))?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d: { msg: string }) => d.msg).join("; ");
  return `${res.status} ${res.statusText}`;
}

/**
 * fetchApi() for JSON GETs: throws on a non-ok response, so an error body is
 * never treated as data, and returns the parsed body.
 */
export async function fetchJson<T>(...args: Parameters<typeof fetchApi>): Promise<T> {
  const res = await fetchApi(...args);
  if (!res.ok) throw new Error(`${args[0]} failed: ${res.status}`);
  return res.json();
}