"use client";

import { useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import Link from "next/link";

export default function Home() {
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      window.location.href = "/dashboard";
    }
  }, [user]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="glass-card p-12 max-w-md w-full text-center animate-fade-in">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-teal-800 mb-2">Zero Bank</h1>
          <p className="text-teal-600">Web Banking an toàn với xác thực hai yếu tố</p>
        </div>

        <div className="flex flex-col gap-4">
          <Link
            href="/login"
            className="w-full py-3 px-6 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition"
          >
            Đăng nhập
          </Link>
          <Link
            href="/register"
            className="w-full py-3 px-6 border-2 border-teal-600 text-teal-700 hover:bg-teal-50 font-semibold rounded-xl transition"
          >
            Đăng ký tài khoản
          </Link>
        </div>

        <div className="mt-8 pt-6 border-t border-teal-200">
          <p className="text-sm text-teal-600">
            🔐 Bảo vệ tài khoản với MFA/2FA TOTP
          </p>
          <p className="text-xs text-teal-500 mt-2">
            Tương thích Google Authenticator & Authy
          </p>
        </div>
      </div>
    </main>
  );
}
