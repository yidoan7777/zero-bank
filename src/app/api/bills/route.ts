import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/security";
import { requireSession, touchSession } from "@/lib/session";

export async function GET() {
  try {
    const providers = db
      .prepare("SELECT id, code, name, min_amount, max_amount FROM bill_providers ORDER BY code")
      .all() as { id: number; code: string; name: string; min_amount: number; max_amount: number }[];
    return NextResponse.json({ providers });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi tải danh sách" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const { providerCode, customerCode, amount } = await request.json();
    if (!providerCode || !customerCode || !amount || amount <= 0) {
      return NextResponse.json(
        { error: "Nhập đầy đủ loại hóa đơn, mã khách hàng và số tiền" },
        { status: 400 }
      );
    }
    const amt = parseFloat(amount);
    const provider = db.prepare("SELECT id, code, name, min_amount, max_amount FROM bill_providers WHERE code = ?").get(providerCode) as {
      id: number;
      code: string;
      name: string;
      min_amount: number;
      max_amount: number;
    } | undefined;
    if (!provider) {
      return NextResponse.json({ error: "Nhà cung cấp không tồn tại" }, { status: 400 });
    }
    if (amt < provider.min_amount || amt > provider.max_amount) {
      return NextResponse.json(
        { error: `Số tiền phải từ ${provider.min_amount.toLocaleString("vi-VN")} đến ${provider.max_amount.toLocaleString("vi-VN")} VNĐ` },
        { status: 400 }
      );
    }
    const user = db.prepare("SELECT balance FROM users WHERE id = ?").get(uid) as { balance: number } | undefined;
    if (!user || user.balance < amt) {
      return NextResponse.json({ error: "Số dư không đủ" }, { status: 400 });
    }
    db.transaction(() => {
      db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(amt, uid);
      db.prepare(
        "INSERT INTO transactions (from_user_id, to_user_id, amount, type, description) VALUES (?, NULL, ?, 'bill', ?)"
      ).run(uid, amt, `Thanh toán ${provider.name} - Mã KH: ${customerCode}`);
    })();
    createNotification(
      uid,
      "Thanh toán hóa đơn thành công",
      `Bạn đã thanh toán ${amt.toLocaleString("vi-VN")} VNĐ cho ${provider.name} - Mã ${customerCode}.`,
      "success"
    );
    const newBalance = db.prepare("SELECT balance FROM users WHERE id = ?").get(uid) as { balance: number };
    return NextResponse.json({
      success: true,
      newBalance: newBalance.balance,
      message: `Thanh toán ${provider.name} thành công`,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi thanh toán" }, { status: 500 });
  }
}
