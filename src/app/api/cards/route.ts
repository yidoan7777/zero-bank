import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

function maskCardNumber(num: string): string {
  const n = num.replace(/\D/g, "");
  if (n.length < 12) return "**** **** **** ****";
  return `**** **** **** ${n.slice(-4)}`;
}

function generateCardNumber(): string {
  let s = "41";
  for (let i = 0; i < 14; i++) s += Math.floor(Math.random() * 10);
  return s;
}

export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get("userId");
    if (!userId) {
      return NextResponse.json({ error: "Thiếu userId" }, { status: 400 });
    }
    const uid = parseInt(userId);
    const list = db
      .prepare(
        "SELECT id, card_number_masked, card_type, status, daily_limit, expiry_month, expiry_year, created_at FROM cards WHERE user_id = ? ORDER BY created_at DESC"
      )
      .all(uid) as {
      id: number;
      card_number_masked: string;
      card_type: string;
      status: string;
      daily_limit: number;
      expiry_month: number | null;
      expiry_year: number | null;
      created_at: string;
    }[];
    return NextResponse.json({ cards: list });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi tải danh sách thẻ" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const cardNum = generateCardNumber();
    const masked = maskCardNumber(cardNum);
    const d = new Date();
    const expiryMonth = d.getMonth() + 1;
    const expiryYear = d.getFullYear() + 5;
    db.prepare(
      `INSERT INTO cards (user_id, card_number_masked, card_type, status, daily_limit, expiry_month, expiry_year)
       VALUES (?, ?, 'virtual', 'active', 50000000, ?, ?)`
    ).run(uid, masked, expiryMonth, expiryYear);
    const row = db.prepare("SELECT id, card_number_masked, card_type, status, daily_limit, expiry_month, expiry_year, created_at FROM cards WHERE user_id = ? ORDER BY id DESC LIMIT 1").get(uid) as {
      id: number;
      card_number_masked: string;
      card_type: string;
      status: string;
      daily_limit: number;
      expiry_month: number;
      expiry_year: number;
      created_at: string;
    };
    return NextResponse.json({ success: true, card: row, message: "Phát hành thẻ ảo thành công" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi phát hành thẻ" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const { cardId, status } = await request.json();
    if (!cardId || !status) {
      return NextResponse.json({ error: "Thiếu thông tin" }, { status: 400 });
    }
    db.prepare("UPDATE cards SET status = ? WHERE id = ? AND user_id = ?").run(status, cardId, session!.user_id);
    return NextResponse.json({ success: true, message: status === "blocked" ? "Đã khóa thẻ" : "Đã mở khóa thẻ" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi cập nhật thẻ" }, { status: 500 });
  }
}
