import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { generateEmailOtp, sendOtpEmail, getOtpExpiryMinutes, maskEmail } from "@/lib/email";

export async function POST(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  const user = db.prepare("SELECT email FROM users WHERE id = ?").get(session!.user_id) as { email: string } | undefined;
  if (!user) {
    return NextResponse.json({ error: "Người dùng không tồn tại" }, { status: 404 });
  }

  const code = generateEmailOtp();
  const expiryMinutes = getOtpExpiryMinutes();
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();

  db.prepare("DELETE FROM email_otp WHERE user_id = ?").run(session!.user_id);
  db.prepare("INSERT INTO email_otp (user_id, code, expires_at) VALUES (?, ?, ?)").run(session!.user_id, code, expiresAt);

  const { sent, devOtp } = await sendOtpEmail(user.email, code);
  if (!sent) {
    return NextResponse.json(
      { error: "Không thể gửi OTP. Thử lại sau." },
      { status: 503 }
    );
  }

  const res: Record<string, unknown> = {
    success: true,
    emailMask: maskEmail(user.email),
    otpExpiryMinutes: expiryMinutes,
  };
  if (devOtp) res.devOtp = devOtp;
  return NextResponse.json(res);
}
