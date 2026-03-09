import { NextRequest, NextResponse } from "next/server";
import { createMfaSecret } from "@/lib/mfa";
import { db } from "@/lib/db";
import QRCode from "qrcode";
import { requireSession, touchSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;

    const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(userId) as { id: number; email: string } | undefined;

    if (!user) {
      return NextResponse.json(
        { error: "Người dùng không tồn tại" },
        { status: 404 }
      );
    }

    const { secret, uri } = await createMfaSecret(user.email);
    
    const qrCodeDataUrl = await QRCode.toDataURL(uri, {
      width: 256,
      margin: 2,
      color: { dark: "#0f766e", light: "#f0fdfa" },
    });

    return NextResponse.json({
      secret,
      uri,
      qrCode: qrCodeDataUrl,
      message: "Quét mã QR bằng ứng dụng Google Authenticator hoặc Authy",
    });
  } catch (error) {
    console.error("MFA setup error:", error);
    return NextResponse.json(
      { error: "Lỗi thiết lập MFA" },
      { status: 500 }
    );
  }
}
