import { NextRequest, NextResponse } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { db } from "@/lib/db";
import { getClientIp, isRateLimited, incrementRateLimit, logSecurityEvent } from "@/lib/security";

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
    const { email } = await request.json();
    const ip = getClientIp(request);
    const rateKey = `passkey-login:${ip}`;

    if (!email) {
      return NextResponse.json({ error: "Email là bắt buộc" }, { status: 400 });
    }

    if (isRateLimited(rateKey)) {
      logSecurityEvent(null, "PASSKEY_LOGIN_RATE_LIMIT", `IP: ${ip}`, false);
      return NextResponse.json(
        { error: "Quá nhiều lần thử. Vui lòng đợi rồi thử lại." },
        { status: 429 }
      );
    }

    const user = db
      .prepare("SELECT id, email FROM users WHERE email = ?")
      .get(email.toLowerCase()) as { id: number; email: string } | undefined;

    if (!user) {
      incrementRateLimit(rateKey);
      logSecurityEvent(null, "PASSKEY_LOGIN_NO_USER", `Email: ${email}`, false);
      return NextResponse.json({ error: "Người dùng chưa đăng ký passkey" }, { status: 400 });
    }

    const creds = db
      .prepare("SELECT credential_id FROM webauthn_credentials WHERE user_id = ?")
      .all(user.id) as { credential_id: string }[];

    if (creds.length === 0) {
      return NextResponse.json({ error: "Tài khoản này chưa đăng ký passkey" }, { status: 400 });
    }

    const { rpID } = getRpConfig(request);

    const options = generateAuthenticationOptions({
      rpID,
      userVerification: "preferred",
      allowCredentials: creds.map((c) => ({
        id: Buffer.from(c.credential_id, "base64"),
        type: "public-key",
      })),
    });

    db.prepare(
      `INSERT INTO webauthn_challenges (user_id, type, challenge, created_at, expires_at)
       VALUES (?, 'login', ?, CURRENT_TIMESTAMP, datetime('now', '+5 minutes'))`
    ).run(user.id, options.challenge);

    return NextResponse.json(options);
  } catch (error) {
    console.error("Passkey login-options error:", error);
    return NextResponse.json({ error: "Lỗi tạo challenge đăng nhập passkey" }, { status: 500 });
  }
}

