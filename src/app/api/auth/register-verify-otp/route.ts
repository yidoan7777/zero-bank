import { NextRequest, NextResponse } from "next/server";
import { generateAccountNumber } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/security";
import { db } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const { tempToken, code } = await request.json();

    if (!tempToken || !code || code.length !== 6) {
      return NextResponse.json(
        { error: "Mã OTP không hợp lệ" },
        { status: 400 }
      );
    }

    let pendingId: number;
    try {
      const decoded = JSON.parse(Buffer.from(tempToken, "base64").toString());
      pendingId = decoded.pendingId;
    } catch {
      return NextResponse.json(
        { error: "Phiên hết hạn. Vui lòng đăng ký lại." },
        { status: 401 }
      );
    }

    const pending = db.prepare(
      "SELECT id, email, password_hash, full_name, otp_code, expires_at FROM pending_registrations WHERE id = ?"
    ).get(pendingId) as {
      id: number;
      email: string;
      password_hash: string;
      full_name: string;
      otp_code: string;
      expires_at: string;
    } | undefined;

    if (!pending || pending.otp_code !== code) {
      return NextResponse.json(
        { error: "Mã OTP không đúng." },
        { status: 401 }
      );
    }

    if (new Date(pending.expires_at) < new Date()) {
      db.prepare("DELETE FROM pending_registrations WHERE id = ?").run(pendingId);
      return NextResponse.json(
        { error: "Mã OTP đã hết hạn. Vui lòng đăng ký lại." },
        { status: 401 }
      );
    }

    let accountNumber = generateAccountNumber();
    while (db.prepare("SELECT id FROM users WHERE account_number = ?").get(accountNumber)) {
      accountNumber = generateAccountNumber();
    }

    db.prepare(
      "INSERT INTO users (email, password, full_name, account_number, balance) VALUES (?, ?, ?, ?, 1000000)"
    ).run(pending.email, pending.password_hash, pending.full_name, accountNumber);
    db.prepare("DELETE FROM pending_registrations WHERE id = ?").run(pendingId);

    const user = db.prepare("SELECT id, email, full_name, account_number FROM users WHERE email = ?").get(pending.email) as { id: number; email: string; full_name: string; account_number: string };
    logSecurityEvent(user.id, "REGISTER_SUCCESS", undefined, true);

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        account_number: user.account_number,
      },
    });
  } catch (error) {
    console.error("Register verify OTP error:", error);
    return NextResponse.json(
      { error: "Lỗi xác thực" },
      { status: 500 }
    );
  }
}
