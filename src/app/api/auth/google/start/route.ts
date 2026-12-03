import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { buildGoogleAuthUrl, getGoogleRedirectUri } from "@/lib/auth/google";
import { setOauthStateCookie } from "@/lib/auth/session";

export async function GET(req: Request) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return Response.json({ error: "Google sign-in is not configured on this deployment." }, { status: 503 });
  }
  try {
    const origin = new URL(getGoogleRedirectUri(new URL(req.url).origin)).origin;
    const state = randomBytes(24).toString("hex");
    const verifier = randomBytes(32).toString("base64url");
    await setOauthStateCookie(state + "." + verifier);
    const response = NextResponse.redirect(buildGoogleAuthUrl(origin, state, verifier));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return Response.json({ error: "Google sign-in configuration is unavailable." }, { status: 503 });
  }
}
