import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

const DEFAULT_DAILY = 500000000; // 500 triệu
const DEFAULT_PER_TX = 100000000; // 100 triệu

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const row = db.prepare("SELECT daily_transfer_limit, per_transaction_limit FROM user_limits WHERE user_id = ?").get(uid) as {
      daily_transfer_limit: number | null;
      per_transaction_limit: number | null;
    } | undefined;
    return NextResponse.json({
      dailyTransferLimit: row?.daily_transfer_limit ?? DEFAULT_DAILY,
      perTransactionLimit: row?.per_transaction_limit ?? DEFAULT_PER_TX,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi tải giới hạn" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const { dailyTransferLimit, perTransactionLimit } = await request.json();
    const daily = dailyTransferLimit != null ? parseFloat(dailyTransferLimit) : DEFAULT_DAILY;
    const perTx = perTransactionLimit != null ? parseFloat(perTransactionLimit) : DEFAULT_PER_TX;
    if (daily < 1000000 || perTx < 1000000) {
      return NextResponse.json(
        { error: "Giới hạn tối thiểu 1.000.000 VNĐ/ngày và 1.000.000 VNĐ/giao dịch" },
        { status: 400 }
      );
    }
    db.prepare(
      `INSERT INTO user_limits (user_id, daily_transfer_limit, per_transaction_limit, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         daily_transfer_limit = excluded.daily_transfer_limit,
         per_transaction_limit = excluded.per_transaction_limit,
         updated_at = CURRENT_TIMESTAMP`
    ).run(uid, daily, perTx);
    return NextResponse.json({
      success: true,
      dailyTransferLimit: daily,
      perTransactionLimit: perTx,
      message: "Đã cập nhật giới hạn",
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi cập nhật" }, { status: 500 });
  }
}
