import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUserByAccountNumber, getMfaSecret, getTransferBinHash, verifyTransferBin } from "@/lib/auth";
import { verifyMfaToken } from "@/lib/mfa";
import { requiresMfaForTransfer, logSecurityEvent, createNotification } from "@/lib/security";
import { requireSession, touchSession, requiresStepUp } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);

    const { toAccountNumber, amount, description, mfaToken, transferBin, transferOtp } = await request.json();
    const fromUserId = session!.user_id;

    if (!toAccountNumber || !amount || amount <= 0) {
      return NextResponse.json(
        { error: "Thông tin chuyển khoản không đầy đủ" },
        { status: 400 }
      );
    }

    const binHash = getTransferBinHash(fromUserId);
    if (!binHash) {
      return NextResponse.json(
        { error: "Bạn chưa thiết lập mã BIN chuyển khoản. Vui lòng vào Hồ sơ → Mã BIN để thiết lập.", code: "NO_TRANSFER_BIN" },
        { status: 403 }
      );
    }
    if (!transferBin || String(transferBin).replace(/\D/g, "").length !== 6) {
      return NextResponse.json(
        { error: "Vui lòng nhập mã BIN 6 chữ số." },
        { status: 400 }
      );
    }
    const binValid = await verifyTransferBin(String(transferBin).replace(/\D/g, "").slice(0, 6), binHash);
    if (!binValid) {
      logSecurityEvent(fromUserId, "TRANSFER_BIN_FAIL", "Sai mã BIN khi chuyển khoản", false);
      return NextResponse.json(
        { error: "Mã BIN không đúng." },
        { status: 401 }
      );
    }

    const needLargeAuth = requiresMfaForTransfer(amount);
    if (needLargeAuth) {
      const toAccNormalized = String(toAccountNumber).replace(/\D/g, "").slice(-10) || String(toAccountNumber);
      const pending = db.prepare(
        "SELECT code, expires_at, to_account_number, amount FROM transfer_otp WHERE user_id = ?"
      ).get(fromUserId) as { code: string; expires_at: string; to_account_number: string; amount: number } | undefined;

      if (!pending) {
        return NextResponse.json(
          { error: "Giao dịch ≥ 5.000.000 VNĐ cần gửi mã OTP qua email. Vui lòng bấm \"Gửi mã OTP\".", code: "TRANSFER_OTP_REQUIRED" },
          { status: 403 }
        );
      }
      if (new Date(pending.expires_at) < new Date()) {
        db.prepare("DELETE FROM transfer_otp WHERE user_id = ?").run(fromUserId);
        return NextResponse.json(
          { error: "Mã OTP đã hết hạn. Vui lòng gửi lại mã." },
          { status: 403 }
        );
      }
      if (!transferOtp || String(transferOtp).trim() !== pending.code) {
        return NextResponse.json(
          { error: "Mã OTP không đúng." },
          { status: 401 }
        );
      }
      if (pending.to_account_number !== toAccNormalized || Number(pending.amount) !== Number(amount)) {
        return NextResponse.json(
          { error: "Thông tin chuyển khoản không khớp với phiên OTP. Vui lòng gửi lại mã OTP." },
          { status: 400 }
        );
      }
      db.prepare("DELETE FROM transfer_otp WHERE user_id = ?").run(fromUserId);

      const secret = getMfaSecret(fromUserId);
      if (!secret) {
        return NextResponse.json(
          { error: "Giao dịch trên 5.000.000 VNĐ yêu cầu bật 2FA. Vui lòng thiết lập 2FA trước." },
          { status: 403 }
        );
      }
      if (!mfaToken || mfaToken.length !== 6) {
        return NextResponse.json(
          { error: "Giao dịch trên 5.000.000 VNĐ yêu cầu mã xác thực 2FA (app).", requiresMfa: true },
          { status: 403 }
        );
      }
      const validMfa = await verifyMfaToken(secret, mfaToken);
      if (!validMfa) {
        logSecurityEvent(fromUserId, "TRANSFER_MFA_FAIL", `Chuyển ${amount} đến`, false);
        return NextResponse.json(
          { error: "Mã xác thực 2FA không hợp lệ" },
          { status: 401 }
        );
      }
    }

    if (requiresStepUp(request, session!)) {
      return NextResponse.json(
        { error: "IP hoặc thiết bị thay đổi. Vui lòng xác thực lại.", code: "STEP_UP_REQUIRED" },
        { status: 403 }
      );
    }

    const fromUser = db.prepare("SELECT * FROM users WHERE id = ?").get(fromUserId) as {
      id: number;
      account_number: string;
      balance: number;
      full_name: string;
    } | undefined;

    if (!fromUser) {
      return NextResponse.json({ error: "Người gửi không tồn tại" }, { status: 404 });
    }

    const toUser = getUserByAccountNumber(toAccountNumber.toString()) as {
      id: number;
      account_number: string;
      full_name: string;
    } | undefined;

    if (!toUser || toUser.id === fromUser.id) {
      return NextResponse.json(
        { error: "Số tài khoản người nhận không hợp lệ" },
        { status: 400 }
      );
    }

    if (fromUser.balance < amount) {
      return NextResponse.json(
        { error: "Số dư không đủ để chuyển khoản" },
        { status: 400 }
      );
    }

    const limits = db.prepare("SELECT daily_transfer_limit, per_transaction_limit FROM user_limits WHERE user_id = ?").get(fromUserId) as { daily_transfer_limit: number | null; per_transaction_limit: number | null } | undefined;
    const perTxLimit = limits?.per_transaction_limit ?? 100000000;
    const dailyLimit = limits?.daily_transfer_limit ?? 500000000;
    if (amount > perTxLimit) {
      return NextResponse.json(
        { error: `Số tiền vượt giới hạn một giao dịch (tối đa ${perTxLimit.toLocaleString("vi-VN")} VNĐ)` },
        { status: 400 }
      );
    }
    const todayStart = new Date().toISOString().slice(0, 10);
    const dailySum = db.prepare(
      "SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE from_user_id = ? AND type = 'transfer' AND date(created_at) = ?"
    ).get(fromUserId, todayStart) as { total: number };
    if (dailySum.total + amount > dailyLimit) {
      return NextResponse.json(
        { error: `Tổng chuyển trong ngày vượt giới hạn (tối đa ${dailyLimit.toLocaleString("vi-VN")} VNĐ/ngày)` },
        { status: 400 }
      );
    }

    const transfer = db.transaction(() => {
      db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(amount, fromUserId);
      db.prepare("UPDATE users SET balance = balance + ? WHERE id = ?").run(amount, toUser.id);
      db.prepare(
        "INSERT INTO transactions (from_user_id, to_user_id, amount, type, description) VALUES (?, ?, ?, 'transfer', ?)"
      ).run(fromUserId, toUser.id, amount, description || "Chuyển khoản");
    });

    transfer();

    logSecurityEvent(fromUserId, "TRANSFER", `Chuyển ${amount} VNĐ đến ${toUser.account_number}`, true);
    createNotification(
      fromUserId,
      "Chuyển khoản thành công",
      `Bạn đã chuyển ${Number(amount).toLocaleString("vi-VN")} VNĐ đến ${toUser.full_name}.`,
      "success"
    );
    createNotification(
      toUser.id,
      "Nhận tiền",
      `${fromUser.full_name} đã chuyển ${Number(amount).toLocaleString("vi-VN")} VNĐ cho bạn.`,
      "success"
    );

    const updated = db.prepare("SELECT balance FROM users WHERE id = ?").get(fromUserId) as { balance: number };

    return NextResponse.json({
      success: true,
      newBalance: updated.balance,
      message: `Chuyển ${Number(amount).toLocaleString("vi-VN")} VNĐ đến ${toUser.full_name} thành công`,
    });
  } catch (error) {
    console.error("Transfer error:", error);
    return NextResponse.json(
      { error: "Lỗi chuyển khoản" },
      { status: 500 }
    );
  }
}
