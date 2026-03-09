import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, touchSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;

    const unreadOnly = request.nextUrl.searchParams.get("unreadOnly") === "1";
    const limit = Math.min(parseInt(request.nextUrl.searchParams.get("limit") ?? "20", 10) || 20, 50);

    let query = "SELECT id, title, message, type, read_at, created_at FROM notifications WHERE user_id = ?";
    if (unreadOnly) query += " AND read_at IS NULL";
    query += " ORDER BY created_at DESC LIMIT ?";

    const list = db.prepare(query).all(userId, limit) as {
      id: number; title: string; message: string | null; type: string; read_at: string | null; created_at: string;
    }[];

    const unreadCount = db.prepare(
      "SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read_at IS NULL"
    ).get(userId) as { c: number };

    return NextResponse.json({
      notifications: list,
      unreadCount: unreadCount?.c ?? 0,
    });
  } catch (error) {
    console.error("Notifications error:", error);
    return NextResponse.json({ error: "Lỗi" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);
    const userId = session!.user_id;

    const { notificationId, markAllRead } = await request.json();

    if (markAllRead) {
      db.prepare("UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE user_id = ? AND read_at IS NULL").run(userId);
      return NextResponse.json({ success: true });
    }

    if (!notificationId) return NextResponse.json({ error: "Thiếu notificationId" }, { status: 400 });
    db.prepare("UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?").run(notificationId, userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Notifications PATCH error:", error);
    return NextResponse.json({ error: "Lỗi" }, { status: 500 });
  }
}
