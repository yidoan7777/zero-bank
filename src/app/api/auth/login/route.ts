import { NextRequest, NextResponse } from "next/server";
import { getUserByEmail, verifyPassword, resetLoginAttempts, incrementLoginAttempts } from "@/lib/auth";
import { isRateLimited, incrementRateLimit, isAccountLocked, logSecurityEvent, getLockoutRemainingMs, getClientIp } from "@/lib/security";
import { db } from "@/lib/db";
import { generateEmailOtp, sendOtpEmail, getOtpExpiryMinutes, maskEmail, sendFailedLoginAlert, sendAccountLockedAlert } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();
    const ip = getClientIp(request);
    const rateLimitKey = `login:${ip}`;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email và mật khẩu là bắt buộc" },
        { status: 400 }
      );
    }

    if (isRateLimited(rateLimitKey)) {
      logSecurityEvent(null, "LOGIN_RATE_LIMIT", `IP: ${ip}`, false);
      return NextResponse.json(
        { error: "Quá nhiều lần thử. Vui lòng đợi 1 phút rồi thử lại." },
        { status: 429 }
      );
    }

    const user = getUserByEmail(email.toLowerCase()) as {
      id: number;
      email: string;
      password: string;
      full_name: string;
      account_number: string;
      balance: number;
      mfa_enabled: number;
      locked_until: string | null;
      last_login_at: string | null;
    } | undefined;

    if (!user) {
      incrementRateLimit(rateLimitKey);
      logSecurityEvent(null, "LOGIN_FAIL", `Email không tồn tại: ${email}`, false);
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không đúng" },
        { status: 401 }
      );
    }

    if (isAccountLocked(user.locked_until)) {
      const remaining = Math.ceil(getLockoutRemainingMs(user.locked_until) / 60000);
      return NextResponse.json(
        { error: `Tài khoản tạm khóa. Thử lại sau ${remaining} phút.`, lockedUntil: user.locked_until },
        { status: 423 }
      );
    }

    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      const { attempts, lockedUntil } = incrementLoginAttempts(user.id);
      incrementRateLimit(rateLimitKey);
      logSecurityEvent(user.id, "LOGIN_FAIL", "Mật khẩu sai", false);
      const attemptsRemaining = 5 - attempts;
      if (lockedUntil) {
        await sendAccountLockedAlert(user.email, user.full_name, ip, 15);
        return NextResponse.json(
          { error: "Đăng nhập sai 5 lần. Tài khoản bị khóa 15 phút.", lockedUntil },
          { status: 423 }
        );
      }
      await sendFailedLoginAlert(user.email, user.full_name, ip, attemptsRemaining);
      return NextResponse.json(
        { error: `Email hoặc mật khẩu không đúng. Còn ${attemptsRemaining} lần thử trước khi khóa.` },
        { status: 401 }
      );
    }

    resetLoginAttempts(user.id);

    // Gửi OTP qua email (bước xác thực thứ 2)
    const code = generateEmailOtp();
    const expiresAt = new Date(Date.now() + getOtpExpiryMinutes() * 60 * 1000).toISOString();
    db.prepare("DELETE FROM email_otp WHERE user_id = ?").run(user.id);
    db.prepare("INSERT INTO email_otp (user_id, code, expires_at) VALUES (?, ?, ?)").run(user.id, code, expiresAt);

    const { sent, devOtp } = await sendOtpEmail(user.email, code);
    if (!sent) {
      return NextResponse.json(
        { error: "Không thể gửi email OTP. Vui lòng thử lại sau." },
        { status: 503 }
      );
    }

    const tempToken = Buffer.from(JSON.stringify({ userId: user.id })).toString("base64");
    const res: Record<string, unknown> = {
      success: true,
      requiresEmailOtp: true,
      tempToken,
      emailMask: maskEmail(user.email),
      otpExpiryMinutes: getOtpExpiryMinutes(),
    };
    if (devOtp) res.devOtp = devOtp;

    return NextResponse.json(res);
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Lỗi đăng nhập" },
      { status: 500 }
    );
  }
}
