import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const uid = session!.user_id;

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type"); // "in" | "out" | ""
    const fromDate = searchParams.get("fromDate");
    const toDate = searchParams.get("toDate");
    const exportCsv = searchParams.get("export") === "csv";
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "100", 10) || 100, 500);
    let where = "WHERE (t.from_user_id = ? OR t.to_user_id = ?)";
    const params: (number | string)[] = [uid, uid];

    if (type === "in") {
      where += " AND t.to_user_id = ?";
      params.push(uid);
    } else if (type === "out") {
      where += " AND t.from_user_id = ?";
      params.push(uid);
    }
    if (fromDate) {
      where += " AND date(t.created_at) >= date(?)";
      params.push(fromDate);
    }
    if (toDate) {
      where += " AND date(t.created_at) <= date(?)";
      params.push(toDate);
    }

    params.push(limit);
    const transactions = db.prepare(`
      SELECT t.id, t.from_user_id, t.to_user_id, t.amount, t.type, t.description, t.created_at,
             u1.full_name as from_name, u1.account_number as from_account,
             u2.full_name as to_name, u2.account_number as to_account
      FROM transactions t
      LEFT JOIN users u1 ON t.from_user_id = u1.id
      LEFT JOIN users u2 ON t.to_user_id = u2.id
      ${where}
      ORDER BY t.created_at DESC
      LIMIT ?
    `).all(...params) as {
      id: number;
      from_user_id: number | null;
      to_user_id: number | null;
      amount: number;
      type: string;
      description: string | null;
      created_at: string;
      from_name: string | null;
      from_account: string | null;
      to_name: string | null;
      to_account: string | null;
    }[];

    if (exportCsv) {
      const header = "Ngày,Loại,Người gửi,Số TK gửi,Người nhận,Số TK nhận,Số tiền (VNĐ),Nội dung\n";
      const rows = transactions.map((t) => {
        const date = new Date(t.created_at).toLocaleString("vi-VN");
        const direction = t.from_user_id === uid ? "Chuyển đi" : "Nhận";
        const from = t.from_name ?? "-";
        const fromAcc = t.from_account ?? "-";
        const to = t.to_name ?? "-";
        const toAcc = t.to_account ?? "-";
        const amt = Number(t.amount).toLocaleString("vi-VN");
        const desc = (t.description ?? "").replace(/"/g, '""');
        return `"${date}","${direction}","${from}","${fromAcc}","${to}","${toAcc}","${amt}","${desc}"`;
      });
      const csv = "\uFEFF" + header + rows.join("\n");
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="lich-su-giao-dich-${uid}.csv"`,
        },
      });
    }

    return NextResponse.json({ transactions });
  } catch (error) {
    console.error("Transactions error:", error);
    return NextResponse.json(
      { error: "Lỗi tải giao dịch" },
      { status: 500 }
    );
  }
}
