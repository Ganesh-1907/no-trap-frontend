const API_BASE =
  (import.meta.env["VITE_API_URL"] as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:4000/api";

export type Role = "provider" | "client";

export type SessionUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  isProvider: boolean;
  isClient: boolean;
};

export type AuthResponse = {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
};

export type SignupPayload = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string | undefined;
  businessName?: string | undefined;
  company?: string | undefined;
};

export type PresignPayload = {
  filename: string;
  mimeType: string;
  kind?: "document" | "audio" | "video" | "image" | "other";
  agreementId?: string | undefined;
  sizeBytes?: number;
  durationSec?: number;
};

export type UploadResult = {
  assetId: string;
  publicUrl?: string | undefined;
  r2Key: string;
};

const ACCESS_KEY = "notrap_access";
const REFRESH_KEY = "notrap_refresh";
const USER_KEY = "notrap_user";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function getStoredUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function saveSession(res: AuthResponse): void {
  localStorage.setItem(ACCESS_KEY, res.accessToken);
  localStorage.setItem(REFRESH_KEY, res.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(res.user));
}

export function clearSession(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  /** The parsed response body, for callers that need more than the message (e.g. the current scope on a 409). */
  body: unknown;
  constructor(status: number, code: string, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = getRefreshToken();
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as AuthResponse;
        saveSession(data);
        return true;
      } catch {
        return false;
      } finally {
        setTimeout(() => {
          refreshPromise = null;
        }, 0);
      }
    })();
  }
  return refreshPromise;
}

/** Seconds until a JWT expires (negative if it already has); 0 if it can't be read. */
function secondsLeft(token: string): number {
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")),
    ) as { exp?: number };
    return payload.exp ? payload.exp - Date.now() / 1000 : 0;
  } catch {
    return 0;
  }
}

/** An access token that stays valid for at least the next 30s, refreshing it first if needed (null = signed out). */
export async function freshAccessToken(): Promise<string | null> {
  const token = getAccessToken();
  if (token && secondsLeft(token) > 30) return token;
  return (await tryRefresh()) ? getAccessToken() : null;
}

export async function api<T = unknown>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const doFetch = async (token?: string) =>
    fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers as Record<string, string> | undefined),
      },
    });

  let token: string | undefined = auth ? (getAccessToken() ?? undefined) : undefined;
  let res = await doFetch(token);

  if (res.status === 401 && auth) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      token = getAccessToken() ?? undefined;
      res = await doFetch(token);
    } else {
      clearSession();
    }
  }

  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(
      res.status,
      err?.code ?? "error",
      err?.message ?? res.statusText,
      data,
    );
  }
  return data as T;
}

// ─── Auth helpers ────────────────────────────────────────────────────────────

export async function signin(email: string, password: string): Promise<AuthResponse> {
  const data = await api<AuthResponse>("/auth/signin", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ email, password }),
  });
  saveSession(data);
  return data;
}

export type SignupResult = { requiresVerification: true; email: string };

/** Step 1 of signup: creates the account and emails a 6-digit code. No session yet. */
export async function signup(payload: SignupPayload): Promise<SignupResult> {
  return api<SignupResult>("/auth/signup", {
    method: "POST",
    auth: false,
    body: JSON.stringify(payload),
  });
}

/** Step 2 of signup: confirm the emailed code and start a session. */
export async function verifyOtp(email: string, otp: string): Promise<AuthResponse> {
  const data = await api<AuthResponse>("/auth/verify-otp", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ email, otp }),
  });
  saveSession(data);
  return data;
}

export async function resendOtp(email: string): Promise<void> {
  await api("/auth/resend-otp", { method: "POST", auth: false, body: JSON.stringify({ email }) });
}

export async function forgotPassword(email: string): Promise<void> {
  await api("/auth/forgot-password", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await api("/auth/reset-password", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ token, password }),
  });
}

export async function logout(): Promise<void> {
  const refreshToken = getRefreshToken();
  try {
    await api("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
  } catch {
    // ignore
  }
  clearSession();
}

// ─── Files (R2) ──────────────────────────────────────────────────────────────

export type PresignResponse = {
  assetId: string;
  r2Key: string;
  uploadUrl: string;
  publicUrl?: string;
  expiresInSec: number;
};

export async function presignUpload(payload: PresignPayload): Promise<PresignResponse> {
  return api<PresignResponse>("/files/presign", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function uploadFileToR2(
  file: File,
  opts: {
    kind?: "document" | "audio" | "video" | "image" | "other";
    agreementId?: string | undefined;
  } = {},
): Promise<UploadResult> {
  // Sent through the API (which stores it in Cloudflare R2), so no bucket CORS setup is needed.
  const kind = opts.kind ?? kindFromFile(file);
  return api<UploadResult>("/files/upload", {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-filename": encodeURIComponent(file.name),
      "x-kind": kind,
      ...(opts.agreementId ? { "x-agreement-id": opts.agreementId } : {}),
    },
    body: file,
  });
}

export function kindFromFile(file: File): "document" | "audio" | "video" | "image" | "other" {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  return "document";
}

/** Store picked files in R2 when signed in; otherwise keep only the names (demo mode). */
export async function storeFiles(files: File[]): Promise<{ name: string; assetId?: string }[]> {
  const signedIn = isSignedIn();
  const out: { name: string; assetId?: string }[] = [];
  for (const f of files) {
    if (!signedIn) {
      out.push({ name: f.name });
      continue;
    }
    const up = await uploadFileToR2(f);
    out.push({ name: f.name, assetId: up.assetId });
  }
  return out;
}

export function isSignedIn(): boolean {
  return typeof window !== "undefined" && !!getAccessToken();
}

/** Where "start a project" buttons go: the project wizard, or sign-in first (which then returns to the wizard). */
export const NEW_PROJECT_PATH = "/projects/new";
export const SIGN_IN_THEN_NEW_PROJECT = `/auth/signin?next=${encodeURIComponent(NEW_PROJECT_PATH)}`;

/**
 * Click handler for a `<Link to="/projects/new">`: signed-in users follow the link; everyone else goes to the sign-in
 * page instead of the "Sign in to continue" screen.
 */
export function startProjectClick(e: { preventDefault: () => void }): void {
  if (isSignedIn()) return;
  e.preventDefault();
  window.location.assign(SIGN_IN_THEN_NEW_PROJECT);
}

/** A same-site path from `?next=` to return to after signing in, or null. Rejects other sites (`//x`, `https:`). */
export function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}

/**
 * Fetch a short-lived signed link from R2 and open it.
 * The tab is opened synchronously (inside the click) so popup blockers allow it.
 */
async function openSignedAsset(assetId: string, mode: "view" | "download"): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const { url } = await api<{ url: string }>(`/files/${assetId}/${mode}`);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (err) {
    tab?.close();
    throw err;
  }
}

/** Download the file (the browser saves it). */
export const openAsset = (assetId: string) => openSignedAsset(assetId, "download");

/** Open the file in a new tab; PDFs, images, audio and video are shown instead of downloaded. */
export const viewAsset = (assetId: string) => openSignedAsset(assetId, "view");

// ─── User lookup (exact email only) ──────────────────────────────────────────

/** What the server reveals about someone whose whole email was typed. Nothing more (no phone, no company). */
export type LookedUpUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  accountStatus: string;
  isMe: boolean;
  isMyClient: boolean;
  isMyProvider: boolean;
};

/**
 * Find a person by their whole email address. The server matches the email exactly (trimmed, any letter case) and
 * never partially, so nobody can browse the user list. Sent as a POST so the address stays out of URLs and logs.
 */
export async function lookupUser(email: string): Promise<LookedUpUser | null> {
  const res = await api<{ user: LookedUpUser | null }>("/users/lookup", {
    method: "POST",
    body: JSON.stringify({ email: email.trim() }),
  });
  return res.user ?? null;
}

export { API_BASE };
