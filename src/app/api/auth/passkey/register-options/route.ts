import { NextRequest, NextResponse } from "next/server";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/session";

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
    const { session, response } = requireSession(request);
    if (!session) return response!;

    const { rpID } = getRpConfig(request);

    const user = db
      .prepare("SELECT email, full_name FROM users WHERE id = ?")
      .get(session.user_id) as { email: string; full_name: string } | undefined;

    if (!user) {
      return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
    }

    const existing = db
      .prepare("SELECT credential_id FROM webauthn_credentials WHERE user_id = ?")
      .all(session.user_id) as { credential_id: string }[];

    const options = generateRegistrationOptions({
      rpID,
      rpName: "Zero Bank",
      userID: String(session.user_id),
      userName: user.email,
      userDisplayName: user.full_name,
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      excludeCredentials: existing.map((c) => ({
        id: Buffer.from(c.credential_id, "base64"),
        type: "public-key",
      })),
    });

    db.prepare(
      `INSERT INTO webauthn_challenges (user_id, type, challenge, created_at, expires_at)
       VALUES (?, 'registration', ?, CURRENT_TIMESTAMP, datetime('now', '+5 minutes'))`
    ).run(session.user_id, options.challenge);

    return NextResponse.json(options);
  } catch (error) {
    console.error("Passkey register-options error:", error);
    return NextResponse.json({ error: "Lỗi tạo challenge passkey" }, { status: 500 });
  }
}

