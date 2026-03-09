"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

export default function MfaPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "setup" | "verify" | "disable">("idle");
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }
    if (!user) return;
    fetch("/api/user", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setMfaEnabled(d?.mfa_enabled ?? 0))
      .catch(() => {});
  }, [authLoading, user, router]);

  const handleSetup = async () => {
    if (!user) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/mfa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lỗi thiết lập");
        return;
      }
      setQrCode(data.qrCode);
      setSecret(data.secret);
      setStep("setup");
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !secret || token.length !== 6) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/mfa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ secret, token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Xác thực thất bại");
        return;
      }
      setMfaEnabled(1);
      setStep("idle");
      setQrCode(null);
      setSecret(null);
      setToken("");
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || token.length !== 6) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/mfa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Tắt MFA thất bại");
        return;
      }
      setMfaEnabled(0);
      setStep("idle");
      setToken("");
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) return <p className="min-h-screen p-6 text-teal-600">Đang tải...</p>;
  if (!user) return null;

  return (
    <main className="min-h-screen p-6">
      <header className="mb-8">
        <Link href="/dashboard" className="text-white hover:underline">← Về Dashboard</Link>
      </header>

      <div className="glass-card p-8 max-w-lg mx-auto">
        <h1 className="text-2xl font-bold text-teal-800 mb-2">Bảo mật hai yếu tố (MFA/2FA)</h1>
        <p className="text-teal-600 text-sm mb-6">
          Xác thực hai yếu tố giúp bảo vệ tài khoản khỏi truy cập trái phép
        </p>

        {mfaEnabled === undefined && step === "idle" && (
          <p className="text-teal-500">Đang tải...</p>
        )}

        {mfaEnabled === 0 && step === "idle" && (
          <div>
            <p className="text-teal-700 mb-4">Tài khoản của bạn chưa bật MFA.</p>
            <button
              onClick={handleSetup}
              disabled={loading}
              className="py-3 px-6 bg-teal-600 hover:bg-teal-700 text-white rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang thiết lập..." : "Thiết lập MFA"}
            </button>
          </div>
        )}

        {step === "setup" && qrCode && (
          <div className="space-y-6">
            <div className="text-center">
              <p className="text-teal-700 font-medium mb-4">
                Quét mã QR bằng Google Authenticator hoặc Authy
              </p>
              <div className="inline-block p-4 bg-white rounded-xl">
                <img src={qrCode} alt="QR Code" width={256} height={256} />
              </div>
              {secret && (
                <p className="text-xs text-teal-600 mt-2 font-mono break-all">
                  Hoặc nhập mã: {secret}
                </p>
              )}
            </div>
            <form onSubmit={handleEnable}>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">
                  Nhập mã 6 chữ số để xác nhận
                </label>
                <input
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full px-4 py-3 text-center text-2xl tracking-widest border rounded-lg"
                  maxLength={6}
                  placeholder="000000"
                  required
                />
              </div>
              {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
              <button
                type="submit"
                disabled={loading || token.length !== 6}
                className="w-full mt-4 py-3 bg-teal-600 text-white rounded-xl disabled:opacity-50"
              >
                {loading ? "Đang kích hoạt..." : "Kích hoạt MFA"}
              </button>
              <button
                type="button"
                onClick={() => { setStep("idle"); setQrCode(null); setSecret(null); }}
                className="w-full mt-2 py-2 text-teal-600"
              >
                Hủy
              </button>
            </form>
          </div>
        )}

        {mfaEnabled === 1 && step === "idle" && (
          <div>
            <div className="flex items-center gap-2 text-green-600 mb-4">
              <span className="text-2xl">✓</span>
              <span className="font-medium">MFA đang bật</span>
            </div>
            <p className="text-teal-600 text-sm mb-4">
              Bạn có thể tắt MFA bằng cách nhập mã từ ứng dụng xác thực bên dưới.
            </p>
            <button
              onClick={() => setStep("disable")}
              className="py-2 px-4 border border-red-500 text-red-600 rounded-lg hover:bg-red-50"
            >
              Tắt MFA
            </button>
          </div>
        )}

        {step === "disable" && (
          <form onSubmit={handleDisable} className="space-y-4">
            <p className="text-teal-700">Nhập mã 6 chữ số từ ứng dụng xác thực để tắt MFA.</p>
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full px-4 py-3 text-center text-2xl tracking-widest border rounded-lg"
              maxLength={6}
              placeholder="000000"
              required
            />
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading || token.length !== 6}
              className="w-full py-3 bg-red-500 text-white rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang xử lý..." : "Xác nhận tắt MFA"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("idle"); setToken(""); setError(""); }}
              className="w-full py-2 text-teal-600"
            >
              Hủy
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
