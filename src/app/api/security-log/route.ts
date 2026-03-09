import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;

    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10) || 50, 100);

    const logs = db.prepare(
      "SELECT id, action, detail, success, created_at FROM security_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ?"
    ).all(userId, limit) as { id: number; action: string; detail: string | null; success: number; created_at: string }[];

    return NextResponse.json({
      logs: logs.map((l) => ({ ...l, success: l.success === 1 })),
    });
  } catch (error) {
    console.error("Security log error:", error);
    return NextResponse.json({ error: "Lỗi tải nhật ký" }, { status: 500 });
  }
}
