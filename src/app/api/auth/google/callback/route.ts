import { NextResponse } from "next/server";
import { exchangeCodeForTokens, fetchGoogleProfile, getGoogleRedirectUri } from "@/lib/auth/google";
import { clearOauthStateCookie, createSessionCookie, makeSessionCookieOptions, readOauthStateCookie, AUTH_COOKIE } from "@/lib/auth/session";
import { upsertGoogleUser } from "@/app/api/_lib/authUser";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  let origin: string;
  try { origin = new URL(getGoogleRedirectUri(url.origin)).origin; }
  catch { return Response.json({ error: "Google sign-in configuration is unavailable." }, { status: 503 }); }
  const flow = await readOauthStateCookie();
  await clearOauthStateCookie();

  if (error) {
    return NextResponse.redirect(`${origin}/dashboard?authError=${"google_login_cancelled"}`);
  }

  const [expectedState, verifier] = (flow || "").split(".");
  if (!code || !state || !expectedState || state !== expectedState || !/^[A-Za-z0-9_-]{43}$/.test(verifier || "")) {
    return NextResponse.redirect(`${origin}/dashboard?authError=state_mismatch`);
  }

  try {
    const tokens = await exchangeCodeForTokens(code, origin, verifier);
    const profile = await fetchGoogleProfile(tokens.access_token);

    if (profile.email_verified !== true || !profile.email || !profile.sub) {
      throw new Error("Google profile is missing email or subject");
    }

    const sessionUser = {
      id: `google:${profile.sub}`,
      email: profile.email,
      name: profile.name || profile.email,
      picture: profile.picture ?? null,
    };

    await upsertGoogleUser(sessionUser);

    const response = NextResponse.redirect(`${origin}/dashboard`);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(AUTH_COOKIE, createSessionCookie(sessionUser), makeSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.redirect(`${origin}/dashboard?authError=google_login_failed`);
  }
}
