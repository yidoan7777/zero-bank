import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, markStepUpVerified } from "@/lib/session";
import { getClientIp } from "@/lib/security";
import { logSecurityEvent } from "@/lib/security";

export async function POST(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  const { code } = await request.json();
  if (!code || code.length !== 6) {
    return NextResponse.json(
      { error: "Nhập mã OTP 6 chữ số" },
      { status: 400 }
    );
  }

  const row = db.prepare(
    "SELECT id, code, expires_at FROM email_otp WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
  ).get(session!.user_id) as { id: number; code: string; expires_at: string } | undefined;

  if (!row || row.code !== code) {
    logSecurityEvent(session!.user_id, "STEP_UP_FAIL", "Mã OTP sai", false);
    return NextResponse.json(
      { error: "Mã OTP không đúng hoặc đã hết hạn." },
      { status: 401 }
    );
  }

  if (new Date(row.expires_at) < new Date()) {
    db.prepare("DELETE FROM email_otp WHERE user_id = ?").run(session!.user_id);
    return NextResponse.json(
      { error: "Mã OTP đã hết hạn. Vui lòng yêu cầu gửi lại." },
      { status: 401 }
    );
  }

  db.prepare("DELETE FROM email_otp WHERE user_id = ?").run(session!.user_id);
  const ip = getClientIp(request);
  const ua = request.headers.get("user-agent") ?? "";
  markStepUpVerified(session!.id, ip, ua);
  logSecurityEvent(session!.user_id, "STEP_UP_SUCCESS", undefined, true);

  return NextResponse.json({ success: true, message: "Xác thực thành công" });
}
