import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { buildGoogleAuthUrl } from "@/lib/auth/google";
import { setOauthStateCookie } from "@/lib/auth/session";

export async function GET(req: Request) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return Response.json({ error: "Google sign-in is not configured on this deployment." }, { status: 503 });
  }
  const origin = new URL(req.url).origin;
  const state = randomBytes(24).toString("hex");
  await setOauthStateCookie(state);
  return NextResponse.redirect(buildGoogleAuthUrl(origin, state));
}
