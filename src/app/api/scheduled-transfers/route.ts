import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUserByAccountNumber } from "@/lib/auth";
import { requireSession, touchSession } from "@/lib/session";

function nextRun(frequency: string): string {
  const d = new Date();
  if (frequency === "daily") {
    d.setDate(d.getDate() + 1);
  } else if (frequency === "weekly") {
    d.setDate(d.getDate() + 7);
  } else if (frequency === "monthly") {
    d.setMonth(d.getMonth() + 1);
  } else {
    d.setDate(d.getDate() + 1);
  }
  return d.toISOString();
}

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const list = db
      .prepare(
        "SELECT id, to_account_number, amount, description, frequency, next_run_at, last_run_at, active, created_at FROM scheduled_transfers WHERE user_id = ? ORDER BY next_run_at ASC"
      )
      .all(uid) as {
      id: number;
      to_account_number: string;
      amount: number;
      description: string | null;
      frequency: string;
      next_run_at: string;
      last_run_at: string | null;
      active: number;
      created_at: string;
    }[];
    return NextResponse.json({ scheduledTransfers: list });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi tải dữ liệu" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const { toAccountNumber, amount, description, frequency } = await request.json();
    if (!toAccountNumber || !amount || amount < 1000 || !frequency) {
      return NextResponse.json(
        { error: "Nhập đầy đủ số TK, số tiền (≥ 1.000) và tần suất" },
        { status: 400 }
      );
    }
    const amt = parseFloat(amount);
    const toUser = getUserByAccountNumber(String(toAccountNumber).replace(/\D/g, ""));
    if (!toUser || (toUser as { id: number }).id === uid) {
      return NextResponse.json({ error: "Số tài khoản nhận không hợp lệ" }, { status: 400 });
    }
    const nextRunAt = nextRun(frequency);
    db.prepare(
      `INSERT INTO scheduled_transfers (user_id, to_account_number, amount, description, frequency, next_run_at, active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run(uid, String(toAccountNumber).replace(/\D/g, ""), amt, description || null, frequency, nextRunAt);
    return NextResponse.json({ success: true, message: "Tạo lịch chuyển khoản thành công" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi tạo lịch" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const { id, active } = await request.json();
    if (id == null) {
      return NextResponse.json({ error: "Thiếu thông tin" }, { status: 400 });
    }
    db.prepare("UPDATE scheduled_transfers SET active = ? WHERE id = ? AND user_id = ?").run(active ? 1 : 0, id, session!.user_id);
    return NextResponse.json({ success: true, message: active ? "Đã bật" : "Đã tắt lịch chuyển" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi cập nhật" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu thông tin" }, { status: 400 });
    }
    db.prepare("DELETE FROM scheduled_transfers WHERE id = ? AND user_id = ?").run(id, session!.user_id);
    return NextResponse.json({ success: true, message: "Đã xóa lịch chuyển" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi xóa" }, { status: 500 });
  }
}
