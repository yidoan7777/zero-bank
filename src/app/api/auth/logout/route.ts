import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest, deleteSession, clearSessionCookie } from "@/lib/session";

export async function POST(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (session) {
    deleteSession(session.id);
  }
  const res = NextResponse.json({ success: true });
  res.headers.set("Set-Cookie", clearSessionCookie());
  return res;
}
