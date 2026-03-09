import { NextRequest, NextResponse } from "next/server";
import { verifyMfaToken } from "@/lib/mfa";
import { db } from "@/lib/db";
import { logSecurityEvent, createNotification } from "@/lib/security";
import { requireSession, touchSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;
    const { secret, token } = await request.json();

    if (!secret || !token) {
      return NextResponse.json(
        { error: "Thiếu thông tin xác thực" },
        { status: 400 }
      );
    }

    const isValid = await verifyMfaToken(secret, token);
    if (!isValid) {
      return NextResponse.json(
        { error: "Mã xác thực không hợp lệ. Vui lòng thử lại." },
        { status: 401 }
      );
    }

    db.prepare("UPDATE users SET mfa_enabled = 1, mfa_secret = ? WHERE id = ?").run(secret, userId);
    logSecurityEvent(userId, "MFA_ENABLED", undefined, true);
    createNotification(userId, "Bảo mật 2FA đã bật", "Xác thực hai yếu tố đã được kích hoạt cho tài khoản.", "info");

    return NextResponse.json({
      success: true,
      message: "Xác thực hai yếu tố đã được bật thành công",
    });
  } catch (error) {
    console.error("MFA enable error:", error);
    return NextResponse.json(
      { error: "Lỗi kích hoạt MFA" },
      { status: 500 }
    );
  }
}
