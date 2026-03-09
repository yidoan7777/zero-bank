import { NextRequest, NextResponse } from "next/server";
import { hashPassword, getUserByEmail } from "@/lib/auth";
import { isRateLimited, incrementRateLimit, clearRateLimit, logSecurityEvent, getClientIp } from "@/lib/security";
import { db } from "@/lib/db";
import { generateEmailOtp, sendRegisterOtpEmail, getOtpExpiryMinutes, maskEmail } from "@/lib/email";

function validatePasswordStrength(password: string): { ok: boolean; message?: string } {
  if (password.length < 8) return { ok: false, message: "Mật khẩu phải có ít nhất 8 ký tự" };
  if (!/[A-Z]/.test(password)) return { ok: false, message: "Cần ít nhất 1 chữ in hoa" };
  if (!/[a-z]/.test(password)) return { ok: false, message: "Cần ít nhất 1 chữ thường" };
  if (!/[0-9]/.test(password)) return { ok: false, message: "Cần ít nhất 1 chữ số" };
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) return { ok: false, message: "Cần ít nhất 1 ký tự đặc biệt" };
  return { ok: true };
}

export async function POST(request: NextRequest) {
  try {
    const { email, password, fullName } = await request.json();
    const ip = getClientIp(request);
    const rateLimitKey = `register:${ip}`;

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { error: "Email, mật khẩu và họ tên là bắt buộc" },
        { status: 400 }
      );
    }

    if (isRateLimited(rateLimitKey)) {
      return NextResponse.json(
        { error: "Quá nhiều yêu cầu. Vui lòng đợi 1 phút." },
        { status: 429 }
      );
    }

    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.ok) {
      return NextResponse.json(
        { error: pwdCheck.message },
        { status: 400 }
      );
    }

    const existing = getUserByEmail(email.toLowerCase().trim());
    if (existing) {
      return NextResponse.json(
        { error: "Email đã được đăng ký" },
        { status: 400 }
      );
    }

    const hashedPassword = await hashPassword(password);
    const code = generateEmailOtp();
    const expiresAt = new Date(Date.now() + getOtpExpiryMinutes() * 60 * 1000).toISOString();
    const em = email.toLowerCase().trim();
    const fn = fullName.trim();

    db.prepare("DELETE FROM pending_registrations WHERE email = ?").run(em);
    db.prepare(
      "INSERT INTO pending_registrations (email, password_hash, full_name, otp_code, expires_at) VALUES (?, ?, ?, ?, ?)"
    ).run(em, hashedPassword, fn, code, expiresAt);

    const { sent, devOtp } = await sendRegisterOtpEmail(em, code, fn);
    if (!sent) {
      return NextResponse.json(
        { error: "Không thể gửi email OTP. Vui lòng thử lại sau." },
        { status: 503 }
      );
    }

    const row = db.prepare("SELECT id FROM pending_registrations WHERE email = ?").get(em) as { id: number };
    const tempToken = Buffer.from(JSON.stringify({ pendingId: row.id })).toString("base64");
    clearRateLimit(rateLimitKey);

    const res: Record<string, unknown> = {
      success: true,
      requiresOtp: true,
      tempToken,
      emailMask: maskEmail(em),
      fullName: fn,
      otpExpiryMinutes: getOtpExpiryMinutes(),
    };
    if (devOtp) res.devOtp = devOtp;

    return NextResponse.json(res);
  } catch (error) {
    console.error("Register error:", error);
    return NextResponse.json(
      { error: "Lỗi đăng ký" },
      { status: 500 }
    );
  }
}
