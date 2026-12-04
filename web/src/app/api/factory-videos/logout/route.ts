import { NextResponse } from "next/server";
import { methodNotFound } from "@/lib/api-response";
import { factoryAuthClearCookie } from "@/lib/factory-video-auth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", factoryAuthClearCookie());
  return response;
}

/** Write-only: a GET has nothing to read here, so it answers 404 instead of 405. */
export function GET() {
  return methodNotFound();
}
