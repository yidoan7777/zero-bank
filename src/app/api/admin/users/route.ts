import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession, isAdmin } from "@/lib/session";

export async function GET(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;
  touchSession(session!.id);

  if (!isAdmin(session!.user_id)) {
    return NextResponse.json(
      { error: "Bạn không có quyền truy cập." },
      { status: 403 }
    );
  }

  const users = db.prepare(
    "SELECT id, email, full_name, account_number, balance, mfa_enabled, role, created_at FROM users ORDER BY id"
  ).all() as {
    id: number;
    email: string;
    full_name: string;
    account_number: string;
    balance: number;
    mfa_enabled: number;
    role: string;
    created_at: string;
  }[];

  return NextResponse.json({ users });
}
