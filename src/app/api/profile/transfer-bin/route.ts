import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { verifyPassword, isTransferBinValid, hashTransferBin, setTransferBinHash } from "@/lib/auth";
import { db } from "@/lib/db";
import { logSecurityEvent } from "@/lib/security";

export async function POST(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  const { currentPassword, newBin } = await request.json();
  if (!currentPassword || !newBin) {
    return NextResponse.json(
      { error: "Vui lòng nhập mật khẩu hiện tại và mã BIN mới (6 chữ số)." },
      { status: 400 }
    );
  }

  if (!isTransferBinValid(newBin)) {
    return NextResponse.json(
      { error: "Mã BIN phải gồm đúng 6 chữ số." },
      { status: 400 }
    );
  }

  const user = db.prepare("SELECT id, password FROM users WHERE id = ?").get(session!.user_id) as {
    id: number;
    password: string;
  } | undefined;
  if (!user) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
  }

  const valid = await verifyPassword(currentPassword, user.password);
  if (!valid) {
    logSecurityEvent(user.id, "PASSWORD_CHANGE_FAIL", "Sai mật khẩu khi đổi mã BIN", false);
    return NextResponse.json(
      { error: "Mật khẩu hiện tại không đúng." },
      { status: 401 }
    );
  }

  const hash = await hashTransferBin(newBin.replace(/\D/g, "").slice(0, 6));
  setTransferBinHash(user.id, hash);
  logSecurityEvent(user.id, "TRANSFER_BIN_SET", "Thiết lập/cập nhật mã BIN chuyển khoản", true);

  return NextResponse.json({ success: true, message: "Mã BIN chuyển khoản đã được lưu." });
}
