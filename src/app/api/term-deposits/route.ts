import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/security";
import { requireSession, touchSession } from "@/lib/session";

const TERM_OPTIONS: { months: number; rate: number }[] = [
  { months: 1, rate: 3.2 },
  { months: 3, rate: 3.8 },
  { months: 6, rate: 4.5 },
  { months: 12, rate: 5.2 },
  { months: 24, rate: 5.5 },
];

function getRate(termMonths: number): number {
  const opt = TERM_OPTIONS.find((o) => o.months === termMonths);
  return opt ? opt.rate : 4;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const list = db
      .prepare(
        "SELECT id, amount, term_months, interest_rate, interest_amount, status, start_at, maturity_at, created_at FROM term_deposits WHERE user_id = ? ORDER BY created_at DESC"
      )
      .all(uid) as {
      id: number;
      amount: number;
      term_months: number;
      interest_rate: number;
      interest_amount: number;
      status: string;
      start_at: string;
      maturity_at: string;
      created_at: string;
    }[];
    const rates = TERM_OPTIONS;
    return NextResponse.json({ termDeposits: list, rates: rates });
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
    const { amount, termMonths } = await request.json();
    if (!amount || amount < 100000 || !termMonths) {
      return NextResponse.json(
        { error: "Số tiền tối thiểu 100.000 VNĐ và chọn kỳ hạn" },
        { status: 400 }
      );
    }
    const amt = parseFloat(amount);
    const term = parseInt(termMonths);
    const user = db.prepare("SELECT balance FROM users WHERE id = ?").get(uid) as { balance: number } | undefined;
    if (!user || user.balance < amt) {
      return NextResponse.json({ error: "Số dư không đủ" }, { status: 400 });
    }
    const rate = getRate(term);
    const startAt = new Date().toISOString();
    const maturityAt = addMonths(new Date(), term).toISOString();
    const interestAmount = (amt * (rate / 100) * term) / 12;

    db.transaction(() => {
      db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(amt, uid);
      db.prepare(
        `INSERT INTO term_deposits (user_id, amount, term_months, interest_rate, interest_amount, status, start_at, maturity_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
      ).run(uid, amt, term, rate, interestAmount, startAt, maturityAt);
    })();

    createNotification(
      uid,
      "Mở sổ tiền gửi có kỳ hạn",
      `Bạn đã gửi ${amt.toLocaleString("vi-VN")} VNĐ, kỳ hạn ${term} tháng, lãi suất ${rate}%/năm. Đáo hạn: ${new Date(maturityAt).toLocaleDateString("vi-VN")}.`,
      "success"
    );
    const newBalance = db.prepare("SELECT balance FROM users WHERE id = ?").get(uid) as { balance: number };
    return NextResponse.json({
      success: true,
      newBalance: newBalance.balance,
      message: "Mở sổ tiền gửi thành công",
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi mở sổ" }, { status: 500 });
  }
}
