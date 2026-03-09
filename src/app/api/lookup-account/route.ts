import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);

    const { searchParams } = new URL(request.url);
    const accountNumber = searchParams.get("accountNumber")?.trim();

    if (!accountNumber || accountNumber.length < 10) {
      return NextResponse.json({ found: false });
    }

    const row = db.prepare(
      "SELECT id, full_name, account_number FROM users WHERE account_number = ?"
    ).get(accountNumber) as { id: number; full_name: string; account_number: string } | undefined;

    if (!row) {
      return NextResponse.json({ found: false });
    }

    if (row.id === session!.user_id) {
      return NextResponse.json({ found: false, self: true });
    }

    return NextResponse.json({
      found: true,
      full_name: row.full_name,
      account_number: row.account_number,
    });
  } catch (error) {
    console.error("Lookup account error:", error);
    return NextResponse.json({ found: false });
  }
}
