import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUserByAccountNumber } from "@/lib/auth";
import { requireSession, touchSession, requiresStepUp } from "@/lib/session";
import { generateEmailOtp, sendTransferOtpEmail, getTransferOtpExpiryMinutes } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);

    const { toAccountNumber, amount, description } = await request.json();
    const fromUserId = session!.user_id;

    if (!toAccountNumber || !amount || amount < 1000) {
      return NextResponse.json(
        { error: "Thông tin chuyển khoản không đầy đủ hoặc số tiền không hợp lệ" },
        { status: 400 }
      );
    }

    if (requiresStepUp(request, session!)) {
      return NextResponse.json(
        { error: "IP hoặc thiết bị thay đổi. Vui lòng xác thực lại.", code: "STEP_UP_REQUIRED" },
        { status: 403 }
      );
    }

    const fromUser = db.prepare("SELECT id, account_number, balance, full_name, email FROM users WHERE id = ?").get(fromUserId) as {
      id: number;
      account_number: string;
      balance: number;
      full_name: string;
      email: string;
    } | undefined;

    if (!fromUser) return NextResponse.json({ error: "Người gửi không tồn tại" }, { status: 404 });

    const toUser = getUserByAccountNumber(toAccountNumber.toString()) as { id: number; account_number: string; full_name: string } | undefined;
    if (!toUser || toUser.id === fromUser.id) {
      return NextResponse.json({ error: "Số tài khoản người nhận không hợp lệ" }, { status: 400 });
    }
    if (fromUser.balance < amount) {
      return NextResponse.json({ error: "Số dư không đủ để chuyển khoản" }, { status: 400 });
    }

    const code = generateEmailOtp();
    const expiresAt = new Date(Date.now() + getTransferOtpExpiryMinutes() * 60 * 1000).toISOString();
    const toAccStr = String(toAccountNumber).replace(/\D/g, "").slice(-10) || String(toAccountNumber);
    db.prepare("DELETE FROM transfer_otp WHERE user_id = ?").run(fromUserId);
    db.prepare(
      "INSERT INTO transfer_otp (user_id, code, expires_at, to_account_number, amount, description) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(fromUserId, code, expiresAt, toAccStr, amount, description || null);

    const amountStr = `${Number(amount).toLocaleString("vi-VN")} VNĐ`;
    const { sent, devOtp } = await sendTransferOtpEmail(fromUser.email, code, amountStr, toAccStr, toUser.full_name);

    if (!sent) {
      db.prepare("DELETE FROM transfer_otp WHERE user_id = ?").run(fromUserId);
      return NextResponse.json({ error: "Không thể gửi mã OTP. Vui lòng thử lại sau." }, { status: 503 });
    }

    const res: Record<string, unknown> = { success: true, message: "Mã OTP đã gửi đến email.", otpExpiryMinutes: getTransferOtpExpiryMinutes() };
    if (devOtp) res.devOtp = devOtp;
    return NextResponse.json(res);
  } catch (error) {
    console.error("Transfer send-otp error:", error);
    return NextResponse.json({ error: "Lỗi gửi mã OTP" }, { status: 500 });
  }
}
