import { NextRequest, NextResponse } from "next/server";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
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

    const body = await request.json();
    const { rpID, origin } = getRpConfig(request);

    const challengeRow = db
      .prepare(
        "SELECT id, challenge FROM webauthn_challenges WHERE user_id = ? AND type = 'registration' ORDER BY created_at DESC LIMIT 1"
      )
      .get(session.user_id) as { id: number; challenge: string } | undefined;

    if (!challengeRow) {
      return NextResponse.json({ error: "Không tìm thấy challenge đăng ký" }, { status: 400 });
    }

    const verification = await verifyRegistrationResponse({
      response: body,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json({ error: "Xác thực passkey thất bại" }, { status: 400 });
    }

    const { credentialID, credentialPublicKey, counter, credentialDeviceType, credentialBackedUp } =
      verification.registrationInfo;

    const credentialIdB64 = Buffer.from(credentialID).toString("base64");
    const publicKeyB64 = Buffer.from(credentialPublicKey).toString("base64");

    db.prepare(
      `INSERT OR IGNORE INTO webauthn_credentials (user_id, credential_id, public_key, counter, transports)
       VALUES (?, ?, ?, ?, NULL)`
    ).run(session.user_id, credentialIdB64, publicKeyB64, counter);

    db.prepare("DELETE FROM webauthn_challenges WHERE id = ?").run(challengeRow.id);

    return NextResponse.json({
      success: true,
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
    });
  } catch (error) {
    console.error("Passkey register-verify error:", error);
    return NextResponse.json({ error: "Lỗi xác thực passkey" }, { status: 500 });
  }
}

