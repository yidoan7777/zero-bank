import { NextRequest, NextResponse } from "next/server";
import { verifyMfaToken } from "@/lib/mfa";
import { getMfaSecret, updateLastLogin } from "@/lib/auth";
import { db } from "@/lib/db";
import { logSecurityEvent, createNotification, formatDeviceFromUA, getClientIp, isPublicIp } from "@/lib/security";
import { createSession, setSessionCookie } from "@/lib/session";
import { sendNewDeviceLoginAlert } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const { token, tempToken, publicIp } = await request.json();

    if (!token || !tempToken) {
      return NextResponse.json(
        { error: "Mã xác thực là bắt buộc" },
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

    const secret = getMfaSecret(userId);
    if (!secret) {
      logSecurityEvent(userId, "MFA_VERIFY_FAIL", "Chưa thiết lập MFA", false);
      return NextResponse.json(
        { error: "Tài khoản chưa thiết lập MFA" },
        { status: 400 }
      );
    }

    const isValid = await verifyMfaToken(secret, token);
    if (!isValid) {
      logSecurityEvent(userId, "MFA_VERIFY_FAIL", "Mã OTP sai hoặc hết hạn", false);
      return NextResponse.json(
        { error: "Mã xác thực không hợp lệ hoặc đã hết hạn" },
        { status: 401 }
      );
    }

    const ip = getClientIp(request);
    const ua = request.headers.get("user-agent") ?? "";
    const deviceStr = formatDeviceFromUA(ua);
    const detail = `IP: ${ip} | Thiết bị: ${deviceStr}`;

    const user = db.prepare(
      "SELECT id, email, full_name, account_number, balance, last_login_at, role, last_login_ip, last_login_user_agent FROM users WHERE id = ?"
    ).get(userId) as {
      id: number;
      email: string;
      full_name: string;
      account_number: string;
      balance: number;
      last_login_at: string | null;
      role: string;
      last_login_ip?: string | null;
      last_login_user_agent?: string | null;
    };

    logSecurityEvent(userId, "MFA_VERIFY_SUCCESS", undefined, true);
    logSecurityEvent(userId, "LOGIN_SUCCESS", detail, true);

    const isNewDeviceOrIp =
      !user.last_login_ip ||
      !user.last_login_user_agent ||
      user.last_login_ip !== ip ||
      user.last_login_user_agent !== ua;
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
      user: { ...user, last_login_at: user?.last_login_at ?? null },
    });
    res.headers.set("Set-Cookie", setSessionCookie(sessionId, expiresAt));
    return res;
  } catch (error) {
    console.error("Verify MFA error:", error);
    return NextResponse.json(
      { error: "Lỗi xác thực" },
      { status: 500 }
    );
  }
}
