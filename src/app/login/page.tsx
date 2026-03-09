"use client";

import { useState } from "react";
import { startAuthentication } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type Step = "credentials" | "emailOtp" | "mfa";

export default function LoginPage() {
  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [emailMask, setEmailMask] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otpExpiryMinutes, setOtpExpiryMinutes] = useState(5);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { setUser } = useAuth();

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại");
        return;
      }

      if (data.requiresEmailOtp && data.tempToken) {
        setTempToken(data.tempToken);
        setEmailMask(data.emailMask || "");
        setDevOtp(data.devOtp || null);
        setOtpExpiryMinutes(data.otpExpiryMinutes ?? 5);
        setStep("emailOtp");
      } else {
        setUser(data.user);
        router.push("/dashboard");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const fetchPublicIp = async (): Promise<string | null> => {
    // Ưu tiên ifconfig.co vì giao diện và dữ liệu chi tiết, sau đó fallback sang ipify/ipapi
    try {
      const r = await fetch("https://ifconfig.co/json", { cache: "no-store" });
      const d = await r.json();
      if (typeof d?.ip === "string" && d.ip.trim()) return d.ip.trim();
    } catch {
      // fallback
    }
    try {
      const r = await fetch("https://api.ipify.org?format=json", { cache: "no-store" });
      const d = await r.json();
      if (typeof d?.ip === "string" && d.ip.trim()) return d.ip.trim();
    } catch {
      // fallback
    }
    try {
      const r = await fetch("https://ipapi.co/json/", { cache: "no-store" });
      const d = await r.json();
      if (typeof d?.ip === "string" && d.ip.trim()) return d.ip.trim();
    } catch {
      // ignore
    }
    return null;
  };

  const handlePasskeyLogin = async () => {
    setError("");
    if (!email) {
      setError("Vui lòng nhập email trước khi dùng Passkey.");
      return;
    }
    setLoading(true);
    try {
      const optRes = await fetch("/api/auth/passkey/login-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email }),
      });
      const options = await optRes.json();
      if (!optRes.ok) {
        setError(options.error || "Không lấy được challenge passkey.");
        setLoading(false);
        return;
      }

      const assertion = await startAuthentication(options);
      const verifyRes = await fetch("/api/auth/passkey/login-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(assertion),
      });
      const data = await verifyRes.json();
      if (!verifyRes.ok || !data.success) {
        setError(data.error || "Đăng nhập bằng passkey thất bại.");
        setLoading(false);
        return;
      }
      setUser(data.user);
      router.push("/dashboard");
    } catch (e) {
      console.error(e);
      setError(
        "Không thể đăng nhập bằng passkey. Trình duyệt có hỗ trợ WebAuthn/Passkey và đang dùng HTTPS/localhost không?"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEmailOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempToken) return;
    setError("");
    setLoading(true);
    try {
      const publicIp = await fetchPublicIp();
      const res = await fetch("/api/auth/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tempToken, code: emailOtp, publicIp: publicIp ?? undefined }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Mã OTP không hợp lệ");
        return;
      }

      if (data.requiresMfa && data.tempToken) {
        setTempToken(data.tempToken);
        setStep("mfa");
      } else {
        setUser(data.user);
        router.push("/dashboard");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempToken) return;
    setError("");
    setLoading(true);
    try {
      const publicIp = await fetchPublicIp();
      const res = await fetch("/api/auth/verify-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: mfaToken, tempToken, publicIp: publicIp ?? undefined }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Mã xác thực không hợp lệ");
        return;
      }
      setUser(data.user);
      router.push("/dashboard");
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="glass-card p-8 max-w-md w-full">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-teal-800">Đăng nhập</h1>
          <p className="text-teal-600 text-sm mt-1">
            Zero Bank - Web Banking an toàn
          </p>
        </div>

        {step === "credentials" && (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Mật khẩu</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                required
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang xử lý..." : "Đăng nhập"}
            </button>
            <button
              type="button"
              onClick={handlePasskeyLogin}
              disabled={loading}
              className="w-full py-3 border border-teal-500 text-teal-700 font-semibold rounded-xl disabled:opacity-50"
            >
              Đăng nhập bằng Passkey
            </button>
          </form>
        )}

        {step === "emailOtp" && (
          <form onSubmit={handleEmailOtpSubmit} className="space-y-4">
            <div className="text-center py-4 bg-teal-50 rounded-xl">
              <p className="text-teal-700 font-medium">Mã OTP đã gửi đến email</p>
              <p className="text-sm text-teal-600 mt-1">
                Nhập mã 6 chữ số đã gửi đến <strong>{emailMask}</strong>
              </p>
              <p className="text-xs text-teal-500 mt-1">Mã có hiệu lực {otpExpiryMinutes} phút</p>
              {devOtp && (
                <p className="text-amber-700 text-sm mt-2 font-mono bg-amber-100 px-2 py-1 rounded">
                  Môi trường dev – Mã OTP: <strong>{devOtp}</strong>
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Mã OTP</label>
              <input
                type="text"
                value={emailOtp}
                onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-3 text-center text-2xl tracking-widest border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500"
                maxLength={6}
                required
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading || emailOtp.length !== 6}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang xác thực..." : "Xác thực OTP"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("credentials"); setTempToken(null); setEmailOtp(""); setError(""); setDevOtp(null); }}
              className="w-full py-2 text-teal-600 hover:text-teal-800 text-sm"
            >
              ← Quay lại đăng nhập
            </button>
          </form>
        )}

        {step === "mfa" && (
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <div className="text-center py-4 bg-teal-50 rounded-xl">
              <p className="text-teal-700 font-medium">Xác thực hai yếu tố (2FA)</p>
              <p className="text-sm text-teal-600 mt-1">
                Nhập mã 6 chữ số từ ứng dụng xác thực
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Mã xác thực</label>
              <input
                type="text"
                value={mfaToken}
                onChange={(e) => setMfaToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-3 text-center text-2xl tracking-widest border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500"
                maxLength={6}
                required
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading || mfaToken.length !== 6}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang xác thực..." : "Xác thực"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("credentials"); setTempToken(null); setMfaToken(""); setError(""); }}
              className="w-full py-2 text-teal-600 hover:text-teal-800 text-sm"
            >
              ← Quay lại đăng nhập
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-teal-600">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-semibold text-teal-700 hover:underline">
            Đăng ký
          </Link>
        </p>
      </div>
    </main>
  );
}
