import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getClientIp } from "@/lib/security";
import crypto from "crypto";

const COOKIE_NAME = "zb_session";
const SESSION_TTL_MINUTES = 15;
const STEP_UP_TTL_MINUTES = 5;

export type Session = {
  id: string;
  user_id: number;
  expires_at: string;
  ip: string | null;
  user_agent: string | null;
  step_up_verified_at: string | null;
};

function generateId(): string {
  return crypto.randomBytes(24).toString("hex");
}

function getExpiresAt(minutes: number): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() + minutes);
  return d.toISOString();
}

export function createSession(
  userId: number,
  ip: string,
  userAgent: string,
  clientPublicIp?: string | null
): { sessionId: string; expiresAt: string } {
  const id = generateId();
  const expiresAt = getExpiresAt(SESSION_TTL_MINUTES);
  db.prepare(
    "INSERT INTO sessions (id, user_id, expires_at, ip, user_agent, client_public_ip) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, userId, expiresAt, ip, userAgent, clientPublicIp ?? null);
  return { sessionId: id, expiresAt };
}

export function getSessionFromRequest(request: NextRequest): Session | null {
  const cookie = request.cookies.get(COOKIE_NAME)?.value;
  if (!cookie) return null;
  const row = db.prepare(
    "SELECT id, user_id, expires_at, ip, user_agent, step_up_verified_at FROM sessions WHERE id = ?"
  ).get(cookie) as Session | undefined;
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(cookie);
    return null;
  }
  return row;
}

/** Trả về session nếu hợp lệ; 401 nếu hết hạn/không có. */
export function requireSession(request: NextRequest): { session: Session | null; response?: NextResponse } {
  const session = getSessionFromRequest(request);
  if (!session) {
    return {
      session: null,
      response: NextResponse.json(
        { error: "Phiên đăng nhập hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.", code: "SESSION_EXPIRED" },
        { status: 401 }
      ),
    };
  }
  return { session };
}

/** Gia hạn session (sliding). */
export function touchSession(sessionId: string): void {
  const expiresAt = getExpiresAt(SESSION_TTL_MINUTES);
  db.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").run(expiresAt, sessionId);
}

export function deleteSession(sessionId: string): void {
  db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
}

export function setSessionCookie(sessionId: string, expiresAt: string): string {
  const maxAge = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  return `${COOKIE_NAME}=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Kiểm tra step-up: IP hoặc User-Agent thay đổi so với session. */
export function requiresStepUp(request: NextRequest, session: Session): boolean {
  const ip = getClientIp(request);
  const ua = request.headers.get("user-agent") ?? "";
  if (session.step_up_verified_at) {
    const verifiedAt = new Date(session.step_up_verified_at).getTime();
    if (Date.now() - verifiedAt < STEP_UP_TTL_MINUTES * 60 * 1000) return false;
  }
  return session.ip !== ip || session.user_agent !== ua;
}

/** Đánh dấu đã xác thực step-up và cập nhật IP/UA. */
export function markStepUpVerified(sessionId: string, ip: string, userAgent: string): void {
  const now = new Date().toISOString();
  db.prepare(
    "UPDATE sessions SET step_up_verified_at = ?, ip = ?, user_agent = ? WHERE id = ?"
  ).run(now, ip, userAgent, sessionId);
}

export function isAdmin(userId: number): boolean {
  const row = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as { role: string } | undefined;
  return row?.role === "admin";
}
