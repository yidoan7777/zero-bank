import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  const row = db.prepare(
    "SELECT id, email, full_name, account_number, balance, mfa_enabled, last_login_at, role, transfer_bin_hash FROM users WHERE id = ?"
  ).get(session!.user_id) as {
    id: number;
    email: string;
    full_name: string;
    account_number: string;
    balance: number;
    mfa_enabled: number;
    last_login_at: string | null;
    role: string;
    transfer_bin_hash: string | null;
  } | undefined;

  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy người dùng" }, { status: 404 });
  }

  touchSession(session!.id);
  const { transfer_bin_hash, ...user } = row;
  return NextResponse.json({ ...user, hasTransferBin: !!transfer_bin_hash });
}
