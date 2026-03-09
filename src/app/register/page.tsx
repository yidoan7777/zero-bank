"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

function usePasswordStrength(password: string) {
  return useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++;
    return { score, strong: score >= 5 };
  }, [password]);
}

type Step = "form" | "otp";

export default function RegisterPage() {
  const [step, setStep] = useState<Step>("form");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [emailMask, setEmailMask] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otpExpiryMinutes, setOtpExpiryMinutes] = useState(5);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { score, strong } = usePasswordStrength(password);

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp");
      return;
    }
    if (password.length < 8) {
      setError("Mật khẩu phải có ít nhất 8 ký tự");
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setError("Cần ít nhất 1 chữ in hoa");
      return;
    }
    if (!/[a-z]/.test(password)) {
      setError("Cần ít nhất 1 chữ thường");
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError("Cần ít nhất 1 chữ số");
      return;
    }
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      setError("Cần ít nhất 1 ký tự đặc biệt");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng ký thất bại");
        return;
      }
      if (data.requiresOtp && data.tempToken) {
        setTempToken(data.tempToken);
        setEmailMask(data.emailMask || "");
        setDevOtp(data.devOtp || null);
        setOtpExpiryMinutes(data.otpExpiryMinutes ?? 5);
        setStep("otp");
      } else {
        router.push("/login?registered=1");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempToken) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register-verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempToken, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Mã OTP không đúng");
        return;
      }
      router.push("/login?registered=1");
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
          <h1 className="text-2xl font-bold text-teal-800">Đăng ký tài khoản</h1>
          <p className="text-teal-600 text-sm mt-1">
            Tạo tài khoản Zero Bank - Số dư ban đầu: 1,000,000 VNĐ
          </p>
        </div>

        {step === "form" && (
          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Họ và tên</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Mật khẩu</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500"
                minLength={8}
                required
              />
              <div className="mt-1 flex gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded ${i <= score ? (strong ? "bg-green-500" : "bg-amber-500") : "bg-gray-200"}`}
                  />
                ))}
              </div>
              <p className="text-xs text-teal-500 mt-1">
                Cần: 8+ ký tự, chữ hoa, thường, số, ký tự đặc biệt
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Xác nhận mật khẩu</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang gửi mã OTP..." : "Tiếp tục"}
            </button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="text-center py-4 bg-teal-50 rounded-xl">
              <p className="text-teal-700 font-medium">Xác thực email</p>
              <p className="text-sm text-teal-600 mt-1">
                Mã OTP đã gửi đến <strong>{emailMask}</strong>
              </p>
              <p className="text-xs text-teal-500 mt-1">Mã có hiệu lực {otpExpiryMinutes} phút</p>
              {devOtp && (
                <p className="text-amber-700 text-sm mt-2 font-mono bg-amber-100 px-2 py-1 rounded">
                  Môi trường dev – Mã OTP: <strong>{devOtp}</strong>
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Nhập mã OTP</label>
              <input
                type="text"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-3 text-center text-2xl tracking-widest border border-teal-200 rounded-lg"
                maxLength={6}
                required
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {loading ? "Đang xử lý..." : "Xác thực & Đăng ký"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("form"); setTempToken(null); setOtpCode(""); setError(""); setDevOtp(null); }}
              className="w-full py-2 text-teal-600 hover:text-teal-800 text-sm"
            >
              ← Quay lại
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-teal-600">
          Đã có tài khoản?{" "}
          <Link href="/login" className="font-semibold text-teal-700 hover:underline">
            Đăng nhập
          </Link>
        </p>
      </div>
    </main>
  );
}
