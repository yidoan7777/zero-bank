import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUserByAccountNumber } from "@/lib/auth";
import { createNotification } from "@/lib/security";
import { requireSession, touchSession } from "@/lib/session";

function nextRun(frequency: string, fromDate: Date): string {
  const d = new Date(fromDate);
  if (frequency === "daily") d.setDate(d.getDate() + 1);
  else if (frequency === "weekly") d.setDate(d.getDate() + 7);
  else if (frequency === "monthly") d.setMonth(d.getMonth() + 1);
  else d.setDate(d.getDate() + 1);
  return d.toISOString();
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;
    const now = new Date().toISOString();
    const pending = db
      .prepare(
        `SELECT id, to_account_number, amount, description, frequency FROM scheduled_transfers
         WHERE user_id = ? AND active = 1 AND next_run_at <= ?`
      )
      .all(uid, now) as {
      id: number;
      to_account_number: string;
      amount: number;
      description: string | null;
      frequency: string;
    }[];
    const results: { id: number; success: boolean; message?: string }[] = [];
    for (const s of pending) {
      const fromUser = db.prepare("SELECT id, balance, full_name, account_number FROM users WHERE id = ?").get(uid) as {
        id: number;
        balance: number;
        full_name: string;
        account_number: string;
      } | undefined;
      const toUser = getUserByAccountNumber(s.to_account_number) as { id: number; full_name: string } | undefined;
      if (!fromUser || !toUser || toUser.id === uid) {
        results.push({ id: s.id, success: false, message: "Số TK không hợp lệ hoặc trùng" });
        db.prepare("UPDATE scheduled_transfers SET active = 0 WHERE id = ?").run(s.id);
        continue;
      }
      if (fromUser.balance < s.amount) {
        results.push({ id: s.id, success: false, message: "Số dư không đủ" });
        continue;
      }
      try {
        db.transaction(() => {
          db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(s.amount, uid);
          db.prepare("UPDATE users SET balance = balance + ? WHERE id = ?").run(s.amount, toUser.id);
          db.prepare(
            "INSERT INTO transactions (from_user_id, to_user_id, amount, type, description) VALUES (?, ?, ?, 'transfer', ?)"
          ).run(uid, toUser.id, s.amount, `Chuyển định kỳ - ${s.description || "Không nội dung"}`);
          db.prepare("UPDATE scheduled_transfers SET last_run_at = ?, next_run_at = ? WHERE id = ?").run(
            now,
            nextRun(s.frequency, new Date()),
            s.id
          );
        })();
        createNotification(
          uid,
          "Chuyển định kỳ đã thực hiện",
          `Đã chuyển ${s.amount.toLocaleString("vi-VN")} VNĐ đến ${toUser.full_name}.`,
          "success"
        );
        createNotification(
          toUser.id,
          "Nhận tiền định kỳ",
          `${fromUser.full_name} đã chuyển ${s.amount.toLocaleString("vi-VN")} VNĐ cho bạn (chuyển định kỳ).`,
          "success"
        );
        results.push({ id: s.id, success: true });
      } catch {
        results.push({ id: s.id, success: false, message: "Lỗi giao dịch" });
      }
    }
    return NextResponse.json({ success: true, results });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Lỗi chạy lịch" }, { status: 500 });
  }
}
