import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUserByAccountNumber } from "@/lib/auth";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;

    const list = db.prepare(
      "SELECT id, account_number, short_name, bank_name, created_at FROM beneficiaries WHERE user_id = ? ORDER BY short_name"
    ).all(userId) as { id: number; account_number: string; short_name: string; bank_name: string; created_at: string }[];

    return NextResponse.json({ beneficiaries: list });
  } catch (error) {
    console.error("Beneficiaries GET error:", error);
    return NextResponse.json({ error: "Lỗi" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;

    const { accountNumber, shortName, bankName } = await request.json();

    if (!accountNumber || !shortName) {
      return NextResponse.json(
        { error: "Thiếu số tài khoản hoặc tên gợi nhớ" },
        { status: 400 }
      );
    }

    const recipient = getUserByAccountNumber(accountNumber.toString()) as { id: number; full_name: string } | undefined;
    if (!recipient) {
      return NextResponse.json(
        { error: "Số tài khoản không tồn tại trong hệ thống" },
        { status: 400 }
      );
    }

    if (recipient.id === userId) {
      return NextResponse.json({ error: "Không thể thêm chính mình" }, { status: 400 });
    }

    try {
      db.prepare(
        "INSERT INTO beneficiaries (user_id, account_number, short_name, bank_name) VALUES (?, ?, ?, ?)"
      ).run(userId, accountNumber.toString().trim(), shortName.trim(), (bankName || "Zero Bank").trim());
    } catch (e: unknown) {
      if (e instanceof Error && e.message?.includes("UNIQUE")) {
        return NextResponse.json({ error: "Số tài khoản đã có trong danh bạ" }, { status: 400 });
      }
      throw e;
    }

    const row = db.prepare(
      "SELECT id, account_number, short_name, bank_name FROM beneficiaries WHERE user_id = ? AND account_number = ?"
    ).get(userId, accountNumber.toString().trim()) as { id: number; account_number: string; short_name: string; bank_name: string };

    return NextResponse.json({ success: true, beneficiary: row });
  } catch (error) {
    console.error("Beneficiaries POST error:", error);
    return NextResponse.json({ error: "Lỗi thêm danh bạ" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    const id = searchParams.get("id");

    if (!userId || !id) {
      return NextResponse.json({ error: "Thiếu userId hoặc id" }, { status: 400 });
    }

    const result = db.prepare("DELETE FROM beneficiaries WHERE id = ? AND user_id = ?").run(parseInt(id), parseInt(userId));
    if (result.changes === 0) {
      return NextResponse.json({ error: "Không tìm thấy hoặc không có quyền xóa" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Beneficiaries DELETE error:", error);
    return NextResponse.json({ error: "Lỗi" }, { status: 500 });
  }
}
