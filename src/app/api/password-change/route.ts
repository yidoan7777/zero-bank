import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { logSecurityEvent } from "@/lib/security";
import { requireSession, touchSession, requiresStepUp } from "@/lib/session";

function validatePasswordStrength(password: string): { ok: boolean; message?: string } {
  if (password.length < 8) return { ok: false, message: "Mật khẩu phải có ít nhất 8 ký tự" };
  if (!/[A-Z]/.test(password)) return { ok: false, message: "Cần ít nhất 1 chữ in hoa" };
  if (!/[a-z]/.test(password)) return { ok: false, message: "Cần ít nhất 1 chữ thường" };
  if (!/[0-9]/.test(password)) return { ok: false, message: "Cần ít nhất 1 chữ số" };
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) return { ok: false, message: "Cần ít nhất 1 ký tự đặc biệt" };
  return { ok: true };
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = requireSession(request);
    if (response) return response;
    touchSession(session!.id);

    if (requiresStepUp(request, session!)) {
      return NextResponse.json(
        { error: "Thay đổi mật khẩu yêu cầu xác thực lại (IP/thiết bị).", code: "STEP_UP_REQUIRED" },
        { status: 403 }
      );
    }

    const { currentPassword, newPassword } = await request.json();
    const userId = session!.user_id;

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Thiếu thông tin" },
        { status: 400 }
      );
    }

    const user = db.prepare("SELECT id, password FROM users WHERE id = ?").get(userId) as { id: number; password: string } | undefined;
    if (!user) {
      return NextResponse.json({ error: "Người dùng không tồn tại" }, { status: 404 });
    }

    const valid = await verifyPassword(currentPassword, user.password);
    if (!valid) {
      logSecurityEvent(userId, "PASSWORD_CHANGE_FAIL", "Mật khẩu hiện tại sai", false);
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không đúng" },
        { status: 401 }
      );
    }

    const pwdCheck = validatePasswordStrength(newPassword);
    if (!pwdCheck.ok) {
      return NextResponse.json({ error: pwdCheck.message }, { status: 400 });
    }

    const hashed = await hashPassword(newPassword);
    db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hashed, userId);
    logSecurityEvent(userId, "PASSWORD_CHANGED", undefined, true);

    return NextResponse.json({ success: true, message: "Đổi mật khẩu thành công" });
  } catch (error) {
    console.error("Password change error:", error);
    return NextResponse.json({ error: "Lỗi đổi mật khẩu" }, { status: 500 });
  }
}
