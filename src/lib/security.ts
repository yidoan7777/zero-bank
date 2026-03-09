import { db } from "./db";
import type { NextRequest } from "next/server";

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 phút

/**
 * Lấy địa chỉ IP thật của client từ request.
 * Hỗ trợ: X-Forwarded-For (client thường ở đầu), X-Real-IP, CF-Connecting-IP, True-Client-IP.
 * Fallback: req.socket.remoteAddress (Node.js) khi chạy localhost.
 */
export function getClientIp(request: NextRequest): string {
  const candidates: string[] = [];

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim());
    for (const p of parts) {
      const ip = extractIp(p);
      if (ip) candidates.push(ip);
    }
  }
  const fallbackHeaders = ["x-real-ip", "cf-connecting-ip", "true-client-ip", "x-client-ip"];
  for (const name of fallbackHeaders) {
    const v = request.headers.get(name);
    if (v) {
      const ip = extractIp(v.trim());
      if (ip) candidates.push(ip);
    }
  }
  const ip = candidates[0];
  if (ip) return ip;

  const req = request as NextRequest & { socket?: { remoteAddress?: string } };
  const sock = req.socket?.remoteAddress;
  if (sock) {
    const ip = extractIp(sock);
    if (ip) return ip;
  }
  return "Không xác định";
}

function extractIp(raw: string): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/^["']|["']$/g, "");
  if (s.toLowerCase().startsWith("for=")) s = s.slice(4).trim().replace(/^["']|["']$/g, "");
  if (s.startsWith("[")) {
    const end = s.indexOf("]");
    if (end > 0) {
      s = s.slice(1, end);
      const after = raw.slice(end + 1).trim();
      if (after.startsWith(":") && /^:\d+$/.test(after)) s = s;
    }
  } else if (/^(\d{1,3}\.){3}\d{1,3}:\d+$/.test(s)) {
    s = s.replace(/:\d+$/, "");
  }
  return isValidIp(s) ? s : null;
}

function isValidIp(s: string): boolean {
  if (!s || s.length > 45) return false;
  if (s === "::1") return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s)) return true;
  const v4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  const v6 = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
  const v4mapped = /^::ffff:(\d{1,3}\.){3}\d{1,3}$/;
  return v4.test(s) || v6.test(s) || v4mapped.test(s);
}

/** IP có phải public (không phải loopback/private) dùng để lưu hiển thị. */
export function isPublicIp(ip: string): boolean {
  if (!ip || ip === "Không xác định") return false;
  const s = ip.trim();
  if (s === "::1" || s.startsWith("127.")) return false;
  if (s.startsWith("10.")) return false;
  if (s.startsWith("192.168.")) return false;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(s)) return false;
  return true;
}
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const LOCKOUT_AFTER_FAILED = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 phút
const LARGE_TRANSFER_THRESHOLD = 5000000; // 5 triệu VNĐ - yêu cầu MFA

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry) return false;
  if (now > entry.resetAt) {
    rateLimitMap.delete(key);
    return false;
  }
  return entry.count >= RATE_LIMIT_MAX_ATTEMPTS;
}

export function incrementRateLimit(key: string): void {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count++;
  }
}

export function clearRateLimit(key: string): void {
  rateLimitMap.delete(key);
}

export function isAccountLocked(lockedUntil: string | null): boolean {
  if (!lockedUntil) return false;
  return new Date(lockedUntil).getTime() > Date.now();
}

export function getLockoutRemainingMs(lockedUntil: string | null): number {
  if (!lockedUntil) return 0;
  const remaining = new Date(lockedUntil).getTime() - Date.now();
  return Math.max(0, remaining);
}

export const LOCKOUT_AFTER_FAILED_ATTEMPTS = LOCKOUT_AFTER_FAILED;
export const LARGE_TRANSFER_VND = LARGE_TRANSFER_THRESHOLD;

/** Rút gọn User-Agent thành chuỗi thiết bị dễ đọc (trình duyệt, hệ điều hành). */
/** Hiển thị IP thân thiện: ::1/127.0.0.1 → "Localhost" */
export function formatIpForDisplay(ip: string): string {
  if (!ip || ip === "Không xác định") return ip;
  const s = ip.trim();
  if (s === "::1" || s === "127.0.0.1" || s.startsWith("::ffff:127.")) {
    return "Localhost (máy cục bộ)";
  }
  return s;
}

export function formatDeviceFromUA(ua: string): string {
  if (!ua || ua.length < 2) return "Không xác định";
  const u = ua.toLowerCase();
  let browser = "Trình duyệt";
  if (u.includes("edg/")) browser = "Edge";
  else if (u.includes("chrome") && !u.includes("chromium")) browser = "Chrome";
  else if (u.includes("firefox")) browser = "Firefox";
  else if (u.includes("safari") && !u.includes("chrome")) browser = "Safari";
  else if (u.includes("opera") || u.includes("opr/")) browser = "Opera";
  let os = "HĐH";
  if (u.includes("windows")) os = "Windows";
  else if (u.includes("mac os") || u.includes("macintosh")) os = "macOS";
  else if (u.includes("linux")) os = "Linux";
  else if (u.includes("android")) os = "Android";
  else if (u.includes("iphone") || u.includes("ipad")) os = "iOS";
  return `${browser}, ${os}`;
}

export function requiresMfaForTransfer(amount: number): boolean {
  return amount >= LARGE_TRANSFER_THRESHOLD;
}

export function logSecurityEvent(
  userId: number | null,
  action: string,
  detail?: string,
  success = true
): void {
  try {
    db.prepare(
      "INSERT INTO security_log (user_id, action, detail, success) VALUES (?, ?, ?, ?)"
    ).run(userId, action, detail ?? null, success ? 1 : 0);
  } catch (e) {
    console.error("Security log error:", e);
  }
}

export function createNotification(
  userId: number,
  title: string,
  message?: string,
  type = "info"
): void {
  try {
    db.prepare(
      "INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)"
    ).run(userId, title, message ?? null, type);
  } catch (e) {
    console.error("Notification error:", e);
  }
}
