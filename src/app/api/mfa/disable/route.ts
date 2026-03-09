import { NextRequest, NextResponse } from "next/server";
import { verifyMfaToken } from "@/lib/mfa";
import { getMfaSecret } from "@/lib/auth";
import { db } from "@/lib/db";
import { logSecurityEvent, createNotification } from "@/lib/security";
import { requireSession, touchSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;
    const { token } = await request.json();

    if (!token) {
      return NextResponse.json(
        { error: "Thiếu thông tin xác thực" },
        { status: 400 }
      );
    }

    const secret = getMfaSecret(userId);
    if (!secret) {
      return NextResponse.json(
        { error: "Tài khoản chưa bật MFA" },
        { status: 400 }
      );
    }

    const isValid = await verifyMfaToken(secret, token);
    if (!isValid) {
      return NextResponse.json(
        { error: "Mã xác thực không hợp lệ" },
        { status: 401 }
      );
    }

    db.prepare("UPDATE users SET mfa_enabled = 0, mfa_secret = NULL WHERE id = ?").run(userId);
    logSecurityEvent(userId, "MFA_DISABLED", undefined, true);
    createNotification(userId, "Bảo mật 2FA đã tắt", "Xác thực hai yếu tố đã bị tắt.", "warning");

    return NextResponse.json({
      success: true,
      message: "Xác thực hai yếu tố đã được tắt",
    });
  } catch (error) {
    console.error("MFA disable error:", error);
    return NextResponse.json(
      { error: "Lỗi tắt MFA" },
      { status: 500 }
    );
  }
}
