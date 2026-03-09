import { NextRequest, NextResponse } from "next/server";
import { updateLastLogin } from "@/lib/auth";
import { db } from "@/lib/db";
import { logSecurityEvent, createNotification, formatDeviceFromUA, getClientIp, isPublicIp } from "@/lib/security";
import { createSession, setSessionCookie } from "@/lib/session";
import { sendNewDeviceLoginAlert } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const { tempToken, code, publicIp } = await request.json();

    if (!tempToken || !code || code.length !== 6) {
      return NextResponse.json(
        { error: "Mã OTP không hợp lệ" },
        { status: 400 }
      );
    }

    let userId: number;
    try {
      const decoded = JSON.parse(Buffer.from(tempToken, "base64").toString());
      userId = decoded.userId;
    } catch {
      return NextResponse.json(
        { error: "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại." },
        { status: 401 }
      );
    }

    const row = db.prepare(
      "SELECT id, code, expires_at FROM email_otp WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
    ).get(userId) as { id: number; code: string; expires_at: string } | undefined;

    if (!row || row.code !== code) {
      logSecurityEvent(userId, "EMAIL_OTP_FAIL", "Mã OTP sai", false);
      return NextResponse.json(
        { error: "Mã OTP không đúng hoặc đã hết hạn." },
        { status: 401 }
      );
    }

    if (new Date(row.expires_at) < new Date()) {
      db.prepare("DELETE FROM email_otp WHERE user_id = ?").run(userId);
      logSecurityEvent(userId, "EMAIL_OTP_FAIL", "Mã OTP hết hạn", false);
      return NextResponse.json(
        { error: "Mã OTP đã hết hạn. Vui lòng đăng nhập lại để nhận mã mới." },
        { status: 401 }
      );
    }

    db.prepare("DELETE FROM email_otp WHERE user_id = ?").run(userId);
    logSecurityEvent(userId, "EMAIL_OTP_SUCCESS", undefined, true);

    const user = db.prepare(
      "SELECT id, email, full_name, account_number, balance, mfa_enabled, last_login_at, role, last_login_ip, last_login_user_agent FROM users WHERE id = ?"
    ).get(userId) as {
      id: number;
      email: string;
      full_name: string;
      account_number: string;
      balance: number;
      mfa_enabled: number;
      last_login_at: string | null;
      role: string;
      last_login_ip?: string | null;
      last_login_user_agent?: string | null;
    };

    if (user.mfa_enabled === 1) {
      return NextResponse.json({
        success: true,
        requiresMfa: true,
        tempToken: Buffer.from(JSON.stringify({ userId: user.id })).toString("base64"),
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
        },
      });
    }

    const ip = getClientIp(request);
    const ua = request.headers.get("user-agent") ?? "";
    const deviceStr = formatDeviceFromUA(ua);
    const detail = `IP: ${ip} | Thiết bị: ${deviceStr}`;

    const isNewDeviceOrIp =
      !user.last_login_ip ||
      !user.last_login_user_agent ||
      user.last_login_ip !== ip ||
      user.last_login_user_agent !== ua;

    logSecurityEvent(userId, "LOGIN_SUCCESS", detail, true);
    if (isNewDeviceOrIp) {
      logSecurityEvent(userId, "LOGIN_NEW_DEVICE", detail, true);
      createNotification(userId, "Đăng nhập từ thiết bị/IP mới", detail, "warning");
      await sendNewDeviceLoginAlert(
        user.email,
        user.full_name,
        ip,
        deviceStr,
        new Date().toLocaleString("vi-VN")
      );
    }

    updateLastLogin(userId, ip, ua);
    const clientPublicIp = publicIp && String(publicIp).trim() !== "" ? publicIp : (isPublicIp(ip) ? ip : null);
    const { sessionId, expiresAt } = createSession(userId, ip, ua, clientPublicIp);

    const res = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        account_number: user.account_number,
        balance: user.balance,
        last_login_at: user.last_login_at,
        role: user.role || "user",
      },
    });
    res.headers.set("Set-Cookie", setSessionCookie(sessionId, expiresAt));
    return res;
  } catch (error) {
    console.error("Verify email OTP error:", error);
    return NextResponse.json(
      { error: "Lỗi xác thực" },
      { status: 500 }
    );
  }
}
