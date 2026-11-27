import { ApiError, type ApiErrorBody, type ApiSuccess } from "@/types/api";
import { API_BASE_URL } from "@/utils/config";
import { readJSON, removeKey, writeJSON } from "@/utils/storage";

/**
 * Thin fetch client for the Laravel API.
 * Auth: Laravel Sanctum personal access token sent as `Authorization: Bearer`.
 * (If the frontend and API share a top-level domain you can switch to Sanctum's
 * cookie-based SPA auth: call `/sanctum/csrf-cookie` first and send credentials.)
 */

let memoryToken: string | null = null;

/** One session for the whole site (students and the super admin). */
const tokenKey = () => "ss_token";

export const tokenStore = {
  get(): string | null {
    if (memoryToken) return memoryToken;
    memoryToken = readJSON<string | null>(tokenKey(), null) ?? readJSON<string | null>(tokenKey(), null, "session");
    return memoryToken;
  },
  set(token: string, remember: boolean) {
    memoryToken = token;
    writeJSON(tokenKey(), token, remember ? "local" : "session");
  },
  clear() {
    memoryToken = null;
    removeKey(tokenKey());
    removeKey(tokenKey(), "session");
  },
};

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
  /** Request timeout in ms (default 15s). */
  timeout?: number;
  /** Return the whole body ({ data, meta }) instead of just data. */
  raw?: boolean;
  /** Let the request finish even if the page is hidden or closed right after. */
  keepalive?: boolean;
}

async function request<T>(method: Method, path: string, opts: RequestOptions = {}): Promise<T> {
  const url = new URL(API_BASE_URL + path);
  Object.entries(opts.query ?? {}).forEach(([k, v]) => {
    if (v !== undefined) url.searchParams.set(k, String(v));
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeout ?? 15000);
  opts.signal?.addEventListener("abort", () => controller.abort());

  const headers: Record<string, string> = { Accept: "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method,
      headers,
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
      signal: controller.signal,
      keepalive: opts.keepalive,
    });
  } catch (err) {
    throw new ApiError(0, {
      message: controller.signal.aborted ? "The request timed out. Check your connection." : "Network error. Check your connection.",
      code: "network_error",
    });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON body */
  }

  if (!res.ok) {
    if (res.status === 401) tokenStore.clear();
    const body = (json as ApiErrorBody | null) ?? { message: res.statusText || "Request failed" };
    throw new ApiError(res.status, body);
  }

  return opts.raw ? (json as T) : (json as ApiSuccess<T>).data;
}

export const http = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, opts),
  /** GET a paginated list: { data, meta: { page, perPage, total } }. */
  page: <T>(path: string, opts?: RequestOptions) => request<{ data: T[]; meta: { page: number; perPage: number; total: number } }>("GET", path, { ...opts, raw: true }),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PUT", path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
};
