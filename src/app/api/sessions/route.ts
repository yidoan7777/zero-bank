import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDeviceFromUA, formatIpForDisplay, isPublicIp, logSecurityEvent } from "@/lib/security";

async function fetchLocationForIp(ip: string): Promise<string | null> {
  const trimmed = ip?.trim() || "";
  if (!trimmed || trimmed === "Không xác định" || trimmed.includes("Localhost") || trimmed.startsWith("127.") || trimmed === "::1") {
    return null;
  }
  const safeIp = trimmed.replace(/[^0-9a-fA-F.:]/g, "");
  if (!safeIp) return null;

  const tryIpApiCom = async (): Promise<string | null> => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3500);
      const r = await fetch(
        `http://ip-api.com/json/${safeIp}?fields=status,country,regionName,city`,
        { signal: ctrl.signal }
      );
      clearTimeout(t);
      const d = (await r.json()) as { status?: string; country?: string; regionName?: string; city?: string };
      if (d?.status !== "success" || !d?.country) return null;
      const country = (d.country || "").trim();
      const city = (d.city || "").trim();
      const region = (d.regionName || "").trim();
      if (city) return `${country} (${city})`;
      if (region) return `${country} (${region})`;
      return country;
    } catch {
      return null;
    }
  };

  const tryIpapiCo = async (): Promise<string | null> => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(`https://ipapi.co/${safeIp}/json/`, { signal: ctrl.signal });
      clearTimeout(t);
      const d = (await r.json()) as { error?: boolean; country_name?: string; city?: string; region?: string };
      if (d?.error || !d?.country_name) return null;
      const country = (d.country_name || "").trim();
      const city = (d.city || "").trim();
      const region = (d.region || "").trim();
      if (city) return `${country} (${city})`;
      if (region) return `${country} (${region})`;
      return country || null;
    } catch {
      return null;
    }
  };

  const loc = await tryIpApiCom();
  if (loc) return loc;
  return await tryIpapiCo();
}

export async function GET(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  const rows = db
    .prepare(
      "SELECT id, ip, user_agent, client_public_ip, created_at, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC"
    )
    .all(session!.user_id) as {
    id: string;
    ip: string | null;
    user_agent: string | null;
    client_public_ip: string | null;
    created_at: string;
    expires_at: string;
  }[];

  const currentId = session!.id;

  const sessionsBase = rows.map((s) => {
    const rawIp = s.ip ?? "Không xác định";
    const usePublic = s.client_public_ip && s.client_public_ip.trim() !== "";
    const displayIp = usePublic ? s.client_public_ip! : formatIpForDisplay(rawIp);
    const ipForGeo = usePublic ? s.client_public_ip! : (isPublicIp(rawIp) ? rawIp : null);
    return {
      id: s.id,
      ip: rawIp,
      ipDisplay: displayIp,
      isPublicIp: usePublic,
      userAgent: s.user_agent ?? "Không xác định",
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      device: formatDeviceFromUA(s.user_agent ?? ""),
      isCurrent: s.id === currentId,
      ipForGeo,
    };
  });

  const sessions = await Promise.all(
    sessionsBase.map(async (s) => {
      const location = s.ipForGeo ? await fetchLocationForIp(s.ipForGeo) : null;
      const { ipForGeo: _geo, ...rest } = s;
      return { ...rest, location };
    })
  );

  return NextResponse.json({ sessions });
}

export async function DELETE(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  const body = await request.json().catch(() => null) as { sessionId?: string } | null;
  const sessionId = body?.sessionId;
  if (!sessionId) {
    return NextResponse.json({ error: "Thiếu sessionId" }, { status: 400 });
  }

  const row = db
    .prepare("SELECT user_id FROM sessions WHERE id = ?")
    .get(sessionId) as { user_id: number } | undefined;

  if (!row || row.user_id !== session!.user_id) {
    return NextResponse.json({ error: "Không tìm thấy phiên hoặc không có quyền" }, { status: 404 });
  }

  db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  logSecurityEvent(session!.user_id, "SESSION_REVOKE", `Revoke session ${sessionId.slice(-6)}`);

  return NextResponse.json({ success: true });
}

export async function POST(request: NextRequest) {
  const { session, response } = requireSession(request);
  if (response) return response;

  // Đăng xuất tất cả phiên khác hiện tại
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(
    session!.user_id,
    session!.id
  );

  logSecurityEvent(
    session!.user_id,
    "SESSION_REVOKE_OTHERS",
    "Đăng xuất tất cả phiên khác"
  );

  const res = NextResponse.json({ success: true });
  // Phiên hiện tại vẫn giữ nguyên cookie, không cần clear
  return res;
}


