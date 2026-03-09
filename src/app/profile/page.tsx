"use client";

import { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

export default function ProfilePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [securityLogs, setSecurityLogs] = useState<{ action: string; detail: string | null; success: boolean; created_at: string }[]>([]);
  const [tab, setTab] = useState<"password" | "security" | "limits" | "sessions" | "bin">("password");
  const [binPassword, setBinPassword] = useState("");
  const [newBin, setNewBin] = useState("");
  const [confirmBin, setConfirmBin] = useState("");
  const [binLoading, setBinLoading] = useState(false);
  const [binMessage, setBinMessage] = useState<{ type: "success" | "error" | ""; text: string }>({ type: "", text: "" });
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error" | ""; text: string }>({ type: "", text: "" });
  const [loading, setLoading] = useState(false);
  const [dailyLimit, setDailyLimit] = useState("");
  const [perTxLimit, setPerTxLimit] = useState("");
  const [limitsLoading, setLimitsLoading] = useState(false);
  const [limitsMessage, setLimitsMessage] = useState<{ type: "success" | "error" | ""; text: string }>({ type: "", text: "" });
  const [sessions, setSessions] = useState<
    {
      id: string;
      ip: string;
      ipDisplay: string;
      isPublicIp?: boolean;
      location?: string | null;
      userAgent: string;
      createdAt: string;
      expiresAt: string;
      device: string;
      isCurrent: boolean;
    }[]
  >([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsMessage, setSessionsMessage] = useState<{ type: "success" | "error" | ""; text: string }>({
    type: "",
    text: "",
  });
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeyMessage, setPasskeyMessage] = useState<{ type: "success" | "error" | ""; text: string }>({
    type: "",
    text: "",
  });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    fetch("/api/security-log?limit=30", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setSecurityLogs(d.logs || []))
      .catch(() => setSecurityLogs([]));
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user || tab !== "sessions") return;
    setSessionsLoading(true);
    setSessionsMessage({ type: "", text: "" });
    fetch("/api/sessions", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        setSessions(d.sessions || []);
      })
      .catch(() => {
        setSessions([]);
        setSessionsMessage({ type: "error", text: "Không tải được danh sách phiên." });
      })
      .finally(() => setSessionsLoading(false));
  }, [user, tab]);

  useEffect(() => {
    if (!user || tab !== "limits") return;
    fetch("/api/limits", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        setDailyLimit(String(d.dailyTransferLimit ?? ""));
        setPerTxLimit(String(d.perTransactionLimit ?? ""));
      })
      .catch(() => {});
  }, [user, tab]);

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const daily = parseFloat(dailyLimit);
    const perTx = parseFloat(perTxLimit);
    if (isNaN(daily) || isNaN(perTx) || daily < 1000000 || perTx < 1000000) {
      setLimitsMessage({ type: "error", text: "Giới hạn tối thiểu 1.000.000 VNĐ" });
      return;
    }
    setLimitsMessage({ type: "", text: "" });
    setLimitsLoading(true);
    try {
      const res = await fetch("/api/limits", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ dailyTransferLimit: daily, perTransactionLimit: perTx }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLimitsMessage({ type: "error", text: data.error || "Cập nhật thất bại" });
        return;
      }
      setLimitsMessage({ type: "success", text: "Đã cập nhật giới hạn giao dịch." });
    } catch {
      setLimitsMessage({ type: "error", text: "Lỗi kết nối." });
    } finally {
      setLimitsLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (!user) return;
    setSessionsMessage({ type: "", text: "" });
    try {
      const res = await fetch("/api/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSessionsMessage({ type: "error", text: data.error || "Không thể đăng xuất phiên này." });
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setSessionsMessage({ type: "success", text: "Đã đăng xuất phiên được chọn." });
    } catch {
      setSessionsMessage({ type: "error", text: "Lỗi kết nối khi đăng xuất phiên." });
    }
  };

  const handleLogoutOthers = async () => {
    if (!user) return;
    setSessionsMessage({ type: "", text: "" });
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setSessionsMessage({ type: "error", text: data.error || "Không thể đăng xuất các phiên khác." });
        return;
      }
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      setSessionsMessage({ type: "success", text: "Đã đăng xuất tất cả phiên khác." });
    } catch {
      setSessionsMessage({ type: "error", text: "Lỗi kết nối khi đăng xuất các phiên khác." });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage({ type: "", text: "" });
    if (newPassword !== confirmPassword) {
      setMessage({ type: "error", text: "Mật khẩu mới và xác nhận không khớp." });
      return;
    }
    if (newPassword.length < 8) {
      setMessage({ type: "error", text: "Mật khẩu mới phải có ít nhất 8 ký tự, gồm chữ hoa, thường, số và ký tự đặc biệt." });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/password-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Đổi mật khẩu thất bại." });
        return;
      }
      setMessage({ type: "success", text: "Đổi mật khẩu thành công." });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setMessage({ type: "error", text: "Lỗi kết nối." });
    } finally {
      setLoading(false);
    }
  };

  const actionLabels: Record<string, string> = {
    LOGIN_SUCCESS: "Đăng nhập thành công",
    LOGIN_NEW_DEVICE: "Đăng nhập từ thiết bị/IP mới",
    LOGIN_FAIL: "Đăng nhập thất bại",
    EMAIL_OTP_SUCCESS: "Xác thực OTP email thành công",
    EMAIL_OTP_FAIL: "Xác thực OTP email thất bại",
    MFA_VERIFY_SUCCESS: "Xác thực 2FA thành công",
    MFA_VERIFY_FAIL: "Xác thực 2FA thất bại",
    MFA_ENABLED: "Bật xác thực 2FA",
    MFA_DISABLED: "Tắt xác thực 2FA",
    PASSWORD_CHANGED: "Đổi mật khẩu",
    PASSWORD_CHANGE_FAIL: "Đổi mật khẩu thất bại",
    REGISTER_SUCCESS: "Đăng ký tài khoản",
    TRANSFER: "Chuyển khoản",
    TRANSFER_MFA_FAIL: "Chuyển khoản - 2FA sai",
    LOGIN_RATE_LIMIT: "Quá nhiều lần đăng nhập",
    STEP_UP_SUCCESS: "Xác thực lại thành công (IP/thiết bị)",
    STEP_UP_FAIL: "Xác thực lại thất bại",
    TRANSFER_BIN_SET: "Thiết lập/cập nhật mã BIN chuyển khoản",
    TRANSFER_BIN_FAIL: "Sai mã BIN khi chuyển khoản",
  };

  const handleRegisterPasskey = async () => {
    if (!user) return;
    setPasskeyMessage({ type: "", text: "" });
    setPasskeyLoading(true);
    try {
      const optRes = await fetch("/api/auth/passkey/register-options", {
        method: "POST",
        credentials: "include",
      });
      const options = await optRes.json();
      if (!optRes.ok) {
        setPasskeyMessage({ type: "error", text: options.error || "Không tạo được challenge passkey." });
        return;
      }
      const attResp = await startRegistration(options);
      const verifyRes = await fetch("/api/auth/passkey/register-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(attResp),
      });
      const data = await verifyRes.json();
      if (!verifyRes.ok || !data.success) {
        setPasskeyMessage({ type: "error", text: data.error || "Đăng ký passkey thất bại." });
        return;
      }
      setPasskeyMessage({
        type: "success",
        text: "Đăng ký passkey thành công. Lần sau bạn có thể đăng nhập bằng FaceID/vân tay/Windows Hello.",
      });
    } catch (e) {
      console.error(e);
      setPasskeyMessage({
        type: "error",
        text: "Không thể đăng ký passkey. Trình duyệt có hỗ trợ WebAuthn/Passkey và đang dùng HTTPS/localhost không?",
      });
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleSaveBin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBinMessage({ type: "", text: "" });
    const bin = newBin.replace(/\D/g, "").slice(0, 6);
    if (bin.length !== 6) {
      setBinMessage({ type: "error", text: "Mã BIN phải gồm đúng 6 chữ số." });
      return;
    }
    if (bin !== confirmBin.replace(/\D/g, "").slice(0, 6)) {
      setBinMessage({ type: "error", text: "Mã BIN và xác nhận không khớp." });
      return;
    }
    setBinLoading(true);
    try {
      const res = await fetch("/api/profile/transfer-bin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword: binPassword, newBin: bin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBinMessage({ type: "error", text: data.error || "Thiết lập mã BIN thất bại." });
        return;
      }
      setBinMessage({ type: "success", text: "Mã BIN chuyển khoản đã được lưu." });
      setBinPassword("");
      setNewBin("");
      setConfirmBin("");
    } catch {
      setBinMessage({ type: "error", text: "Lỗi kết nối." });
    } finally {
      setBinLoading(false);
    }
  };

  if (authLoading) return <p className="min-h-screen p-6 text-teal-600">Đang tải...</p>;
  if (!user) return null;

  return (
    <main className="min-h-screen p-6">
      <header className="mb-8 flex justify-between items-center">
        <Link href="/dashboard" className="text-white hover:underline">← Về Dashboard</Link>
      </header>

      <div className="max-w-2xl mx-auto">
        <div className="glass-card p-6 mb-6">
          <h1 className="text-2xl font-bold text-teal-800 mb-2">Hồ sơ & Bảo mật</h1>
          <p className="text-teal-600 text-sm">Quản lý mật khẩu và xem nhật ký bảo mật</p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setTab("password")}
              className={`px-4 py-2 rounded-lg ${tab === "password" ? "bg-teal-600 text-white" : "bg-teal-100 text-teal-700"}`}
            >
              Đổi mật khẩu
            </button>
            <button
              onClick={() => setTab("security")}
              className={`px-4 py-2 rounded-lg ${tab === "security" ? "bg-teal-600 text-white" : "bg-teal-100 text-teal-700"}`}
            >
              Nhật ký bảo mật
            </button>
            <button
              onClick={() => setTab("limits")}
              className={`px-4 py-2 rounded-lg ${tab === "limits" ? "bg-teal-600 text-white" : "bg-teal-100 text-teal-700"}`}
            >
              Giới hạn giao dịch
            </button>
            <button
              onClick={() => setTab("bin")}
              className={`px-4 py-2 rounded-lg ${tab === "bin" ? "bg-teal-600 text-white" : "bg-teal-100 text-teal-700"}`}
            >
              Mã BIN
            </button>
            <button
              onClick={() => setTab("sessions")}
              className={`px-4 py-2 rounded-lg ${tab === "sessions" ? "bg-teal-600 text-white" : "bg-teal-100 text-teal-700"}`}
            >
              Phiên & thiết bị
            </button>
          </div>
        </div>

        {tab === "password" && (
          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-teal-800 mb-4">Đổi mật khẩu</h2>
            <p className="text-sm text-teal-600 mb-4">
              Mật khẩu mới cần: ít nhất 8 ký tự, 1 chữ in hoa, 1 chữ thường, 1 số, 1 ký tự đặc biệt.
            </p>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Mật khẩu mới</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                  required
                  minLength={8}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Xác nhận mật khẩu mới</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                  required
                />
              </div>
              {message.text && (
                <p className={message.type === "success" ? "text-green-600" : "text-red-600"}>{message.text}</p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl disabled:opacity-50"
              >
                {loading ? "Đang xử lý..." : "Đổi mật khẩu"}
              </button>
            </form>
          </div>
        )}

        {tab === "limits" && (
          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-teal-800 mb-4">Giới hạn giao dịch</h2>
            <p className="text-sm text-teal-600 mb-4">
              Thiết lập giới hạn chuyển khoản một giao dịch và tổng chuyển trong ngày (VNĐ). Tối thiểu 1.000.000 VNĐ.
            </p>
            <form onSubmit={handleSaveLimits} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Giới hạn một giao dịch (VNĐ)</label>
                <input
                  type="number"
                  value={perTxLimit}
                  onChange={(e) => setPerTxLimit(e.target.value)}
                  min="1000000"
                  step="1000000"
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Giới hạn chuyển trong ngày (VNĐ)</label>
                <input
                  type="number"
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  min="1000000"
                  step="1000000"
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                />
              </div>
              {limitsMessage.text && (
                <p className={limitsMessage.type === "success" ? "text-green-600" : limitsMessage.type === "error" ? "text-red-600" : "text-teal-600"}>{limitsMessage.text}</p>
              )}
              <button
                type="submit"
                disabled={limitsLoading}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl disabled:opacity-50"
              >
                {limitsLoading ? "Đang lưu..." : "Lưu giới hạn"}
              </button>
            </form>
          </div>
        )}

        {tab === "bin" && (
          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-teal-800 mb-4">Mã BIN chuyển khoản</h2>
            <p className="text-sm text-teal-600 mb-4">
              Mã BIN (6 chữ số) dùng để xác thực mọi giao dịch chuyển khoản. Giao dịch ≥ 5.000.000 VNĐ cần thêm OTP email và mã 2FA.
            </p>
            <form onSubmit={handleSaveBin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  value={binPassword}
                  onChange={(e) => setBinPassword(e.target.value)}
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Mã BIN mới (6 chữ số)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={newBin}
                  onChange={(e) => setNewBin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                  placeholder="000000"
                  maxLength={6}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Xác nhận mã BIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmBin}
                  onChange={(e) => setConfirmBin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                  placeholder="000000"
                  maxLength={6}
                  required
                />
              </div>
              {binMessage.text && (
                <p className={binMessage.type === "success" ? "text-green-600" : "text-red-600"}>{binMessage.text}</p>
              )}
              <button
                type="submit"
                disabled={binLoading}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl disabled:opacity-50"
              >
                {binLoading ? "Đang lưu..." : "Lưu mã BIN"}
              </button>
            </form>
          </div>
        )}

        {tab === "security" && (
          <div className="space-y-4">
            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold text-teal-800 mb-2">Passkey (khóa bảo mật)</h2>
              <p className="text-sm text-teal-600 mb-3">
                Dùng FaceID / vân tay / Windows Hello để đăng nhập Zero Bank mà không cần nhập mật khẩu.
              </p>
              <button
                type="button"
                onClick={handleRegisterPasskey}
                disabled={passkeyLoading}
                className="py-2 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm disabled:opacity-50"
              >
                {passkeyLoading ? "Đang đăng ký..." : "Đăng ký Passkey trên thiết bị này"}
              </button>
              <p className="text-xs text-teal-500 mt-2">
                Yêu cầu trình duyệt hỗ trợ WebAuthn và đang truy cập bằng HTTPS hoặc localhost.
              </p>
              {passkeyMessage.text && (
                <p
                  className={`mt-2 text-sm ${
                    passkeyMessage.type === "success"
                      ? "text-green-600"
                      : passkeyMessage.type === "error"
                      ? "text-red-600"
                      : "text-teal-600"
                  }`}
                >
                  {passkeyMessage.text}
                </p>
              )}
            </div>

            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold text-teal-800 mb-4">Nhật ký bảo mật</h2>
              <p className="text-sm text-teal-600 mb-4">Các sự kiện đăng nhập, 2FA, passkey và thay đổi bảo mật.</p>
              {securityLogs.length === 0 ? (
                <p className="text-teal-500">Chưa có bản ghi.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {securityLogs.map((log, i) => (
                    <div
                      key={i}
                      className={`flex justify-between items-start py-3 border-b border-teal-100 ${!log.success ? "bg-red-50/50" : ""} ${log.action === "LOGIN_NEW_DEVICE" ? "bg-amber-50/70" : ""}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-teal-800">
                          {actionLabels[log.action] || log.action}
                        </p>
                        {log.detail && (
                          <p className="text-sm text-teal-600 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            {log.detail.includes("|") ? (
                              <>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-mono text-xs">
                                  {log.detail.split("|")[0]?.trim() || log.detail}
                                </span>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">
                                  {log.detail.split("|")[1]?.trim() || ""}
                                </span>
                              </>
                            ) : (
                              log.detail
                            )}
                          </p>
                        )}
                        <p className="text-xs text-teal-400 mt-1">{new Date(log.created_at).toLocaleString("vi-VN")}</p>
                      </div>
                      <span className={`shrink-0 text-sm ${log.success ? "text-green-600" : "text-red-600"}`}>
                        {log.success ? "Thành công" : "Thất bại"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "sessions" && (
          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold text-teal-800 mb-4">Phiên đăng nhập & thiết bị</h2>
            <p className="text-sm text-teal-600 mb-4">
              Xem và quản lý các phiên đăng nhập hiện tại. Bạn có thể đăng xuất các phiên khác để giới hạn truy cập theo mô hình Zero Trust.
            </p>
            <div className="flex justify-between items-center mb-4 gap-2">
              <span className="text-sm text-teal-700">
                Tổng số phiên: <strong>{sessions.length}</strong>
              </span>
              <button
                onClick={handleLogoutOthers}
                disabled={sessions.length <= 1}
                className="px-3 py-2 text-sm rounded-lg border border-teal-600 text-teal-700 hover:bg-teal-50 disabled:opacity-50"
              >
                Đăng xuất tất cả phiên khác
              </button>
            </div>
            {sessionsMessage.text && (
              <p
                className={
                  sessionsMessage.type === "success"
                    ? "text-green-600 mb-3"
                    : sessionsMessage.type === "error"
                    ? "text-red-600 mb-3"
                    : "text-teal-600 mb-3"
                }
              >
                {sessionsMessage.text}
              </p>
            )}
            {sessionsLoading ? (
              <p className="text-teal-500">Đang tải danh sách phiên...</p>
            ) : sessions.length === 0 ? (
              <p className="text-teal-500">Hiện không có phiên đăng nhập nào.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`flex justify-between items-start py-3 border-b border-teal-100 ${
                      s.isCurrent ? "bg-teal-50/70" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-teal-800 flex items-center gap-2">
                        {s.device}
                        {s.isCurrent && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-teal-600 text-white">
                            Phiên hiện tại
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-teal-600 mt-1">
                        <span className="font-mono">{s.ipDisplay}</span>
                        {s.location ? ` ${s.location}` : ""}
                      </p>
                      <p className="text-xs text-teal-500 mt-1">
                        Bắt đầu: {new Date(s.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                      </p>
                      <p className="text-xs text-teal-500">
                        Hết hạn: {new Date(s.expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        onClick={() => handleRevokeSession(s.id)}
                        className="shrink-0 px-3 py-1.5 text-xs rounded-lg border border-red-500 text-red-600 hover:bg-red-50"
                      >
                        Đăng xuất
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
