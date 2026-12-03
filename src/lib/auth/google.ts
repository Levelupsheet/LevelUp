import { createHash } from "node:crypto";
export type GoogleTokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type: string;
  id_token?: string;
};

export type GoogleUserProfile = {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
};

export function getGoogleRedirectUri(origin?: string) {
  const configured = process.env.GOOGLE_REDIRECT_URI;
  if (process.env.NODE_ENV === "production" && !configured) throw new Error("Missing GOOGLE_REDIRECT_URI");
  const callback = new URL(configured || `${origin ?? ""}/api/auth/google/callback`);
  if (callback.pathname !== "/api/auth/google/callback" || callback.search || callback.hash || callback.username || callback.password ||
      (callback.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(callback.hostname)))) {
    throw new Error("Invalid Google callback configuration");
  }
  return callback.toString();
}

export function buildGoogleAuthUrl(origin?: string, state?: string, verifier?: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("Missing GOOGLE_CLIENT_ID");

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", getGoogleRedirectUri(origin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("access_type", "online");
  if (verifier) {
    url.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
    url.searchParams.set("code_challenge_method", "S256");
  }
  url.searchParams.set("prompt", "select_account");
  if (state) url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeCodeForTokens(code: string, origin?: string, verifier?: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET");

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: getGoogleRedirectUri(origin),
    grant_type: "authorization_code",
  });

  if (verifier) body.set("code_verifier", verifier);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error("Google token exchange failed");
  }

  return (await res.json()) as GoogleTokenResponse;
}

export async function fetchGoogleProfile(accessToken: string) {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error("Google userinfo failed");
  }

  return (await res.json()) as GoogleUserProfile;
}
