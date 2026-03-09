import { NextRequest, NextResponse } from "next/server";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { db } from "@/lib/db";
import {
  createNotification,
  formatDeviceFromUA,
  getClientIp,
  isPublicIp,
  logSecurityEvent,
} from "@/lib/security";
import { updateLastLogin } from "@/lib/auth";
import { createSession, setSessionCookie } from "@/lib/session";
import { sendNewDeviceLoginAlert } from "@/lib/email";

function getRpConfig(req: NextRequest) {
  const rpID = process.env.WEBAUTHN_RP_ID || (req.headers.get("host") || "localhost").split(":")[0];
  const originEnv = process.env.WEBAUTHN_ORIGIN;
  const scheme = req.nextUrl.protocol || "https:";
  const origin =
    originEnv ||
    `${scheme}//${rpID}`;
  return { rpID, origin };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const credentialId = body?.id as string | undefined;

    if (!credentialId) {
      return NextResponse.json({ error: "Thiếu credential id" }, { status: 400 });
    }

    const credRow = db
      .prepare(
        "SELECT id, user_id, credential_id, public_key, counter FROM webauthn_credentials WHERE credential_id = ?"
      )
      .get(credentialId) as
      | {
          id: number;
          user_id: number;
          credential_id: string;
          public_key: string;
          counter: number;
        }
      | undefined;

    if (!credRow) {
      logSecurityEvent(null, "PASSKEY_LOGIN_UNKNOWN_CREDENTIAL", `credId: ${credentialId}`, false);
      return NextResponse.json({ error: "Passkey không hợp lệ" }, { status: 400 });
    }

    const challengeRow = db
      .prepare(
        "SELECT id, challenge FROM webauthn_challenges WHERE user_id = ? AND type = 'login' ORDER BY created_at DESC LIMIT 1"
      )
      .get(credRow.user_id) as { id: number; challenge: string } | undefined;

    if (!challengeRow) {
      return NextResponse.json({ error: "Không tìm thấy challenge đăng nhập" }, { status: 400 });
    }

    const { rpID, origin } = getRpConfig(request);

    const verification = await verifyAuthenticationResponse({
      response: body,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      authenticator: {
        credentialID: Buffer.from(credRow.credential_id, "base64"),
        credentialPublicKey: Buffer.from(credRow.public_key, "base64"),
        counter: credRow.counter ?? 0,
      },
    });

    if (!verification.verified || !verification.authenticationInfo) {
      logSecurityEvent(credRow.user_id, "PASSKEY_LOGIN_FAIL", "Xác thực WebAuthn thất bại", false);
      return NextResponse.json({ error: "Đăng nhập passkey không thành công" }, { status: 401 });
    }

    const { newCounter } = verification.authenticationInfo;

    db.prepare("UPDATE webauthn_credentials SET counter = ? WHERE id = ?").run(
      newCounter,
      credRow.id
    );
    db.prepare("DELETE FROM webauthn_challenges WHERE id = ?").run(challengeRow.id);

    const user = db
      .prepare(
        "SELECT id, email, full_name, account_number, balance, last_login_at, role, last_login_ip, last_login_user_agent FROM users WHERE id = ?"
      )
      .get(credRow.user_id) as {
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

    const ip = getClientIp(request);
    const ua = request.headers.get("user-agent") ?? "";
    const deviceStr = formatDeviceFromUA(ua);
    const detail = `IP: ${ip} | Thiết bị: ${deviceStr}`;

    logSecurityEvent(user.id, "PASSKEY_LOGIN_SUCCESS", detail, true);
    logSecurityEvent(user.id, "LOGIN_SUCCESS", detail, true);

    const isNewDeviceOrIp =
      !user.last_login_ip ||
      !user.last_login_user_agent ||
      user.last_login_ip !== ip ||
      user.last_login_user_agent !== ua;
    if (isNewDeviceOrIp) {
      logSecurityEvent(user.id, "LOGIN_NEW_DEVICE", detail, true);
      createNotification(user.id, "Đăng nhập từ thiết bị/IP mới (passkey)", detail, "warning");
      await sendNewDeviceLoginAlert(
        user.email,
        user.full_name,
        ip,
        deviceStr,
        new Date().toLocaleString("vi-VN")
      );
    }

    updateLastLogin(user.id, ip, ua);
    const clientPublicIp = isPublicIp(ip) ? ip : null;
    const { sessionId, expiresAt } = createSession(user.id, ip, ua, clientPublicIp);

    const res = NextResponse.json({
      success: true,
      user: { ...user, last_login_at: user?.last_login_at ?? null },
    });
    res.headers.set("Set-Cookie", setSessionCookie(sessionId, expiresAt));
    return res;
  } catch (error) {
    console.error("Passkey login-verify error:", error);
    return NextResponse.json({ error: "Lỗi xác thực passkey" }, { status: 500 });
  }
}

