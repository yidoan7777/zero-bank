import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const list = db
      .prepare(
        "SELECT id, name, target_amount, current_amount, deadline, created_at FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC"
      )
      .all(uid) as {
      id: number;
      name: string;
      target_amount: number;
      current_amount: number;
      deadline: string | null;
      created_at: string;
    }[];
    return NextResponse.json({ savingsGoals: list });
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
    const body = await request.json();
    const { name, targetAmount, deadline } = body;
    if (!name || !targetAmount || targetAmount < 10000) {
      return NextResponse.json(
        { error: "Nhập tên mục tiêu và số tiền mục tiêu (tối thiểu 10.000 VNĐ)" },
        { status: 400 }
      );
    }
    const target = parseFloat(targetAmount);
    db.prepare(
      "INSERT INTO savings_goals (user_id, name, target_amount, deadline) VALUES (?, ?, ?, ?)"
    ).run(uid, String(name).trim(), target, deadline || null);
    return NextResponse.json({ success: true, message: "Tạo mục tiêu thành công" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi tạo mục tiêu" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const { goalId, amount } = await request.json();
    if (!goalId || amount == null || amount < 1000) {
      return NextResponse.json(
        { error: "Số tiền góp tối thiểu 1.000 VNĐ" },
        { status: 400 }
      );
    }
    const amt = parseFloat(amount);
    const goal = db.prepare("SELECT * FROM savings_goals WHERE id = ? AND user_id = ?").get(goalId, uid) as {
      id: number;
      current_amount: number;
      target_amount: number;
    } | undefined;
    if (!goal) {
      return NextResponse.json({ error: "Mục tiêu không tồn tại" }, { status: 404 });
    }
    const user = db.prepare("SELECT balance FROM users WHERE id = ?").get(uid) as { balance: number } | undefined;
    if (!user || user.balance < amt) {
      return NextResponse.json({ error: "Số dư không đủ" }, { status: 400 });
    }
    db.transaction(() => {
      db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(amt, uid);
      db.prepare("UPDATE savings_goals SET current_amount = current_amount + ? WHERE id = ?").run(amt, goalId);
    })();
    const updated = db.prepare("SELECT current_amount, target_amount FROM savings_goals WHERE id = ?").get(goalId) as {
      current_amount: number;
      target_amount: number;
    };
    const newBalance = db.prepare("SELECT balance FROM users WHERE id = ?").get(uid) as { balance: number };
    return NextResponse.json({
      success: true,
      newBalance: newBalance.balance,
      currentAmount: updated.current_amount,
      targetAmount: updated.target_amount,
      message: "Góp tiền thành công",
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi góp tiền" }, { status: 500 });
  }
}
