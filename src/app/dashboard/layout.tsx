"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

const navItems = [
  { href: "/dashboard", label: "Tổng quan" },
  { href: "/dashboard/term-deposits", label: "Tiền gửi có kỳ hạn" },
  { href: "/dashboard/savings-goals", label: "Mục tiêu tiết kiệm" },
  { href: "/dashboard/scheduled", label: "Chuyển định kỳ" },
  { href: "/dashboard/cards", label: "Thẻ" },
  { href: "/dashboard/bills", label: "Thanh toán hóa đơn" },
  { href: "/dashboard/rates", label: "Tỷ giá" },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 to-cyan-50">
        <p className="text-teal-600">Đang tải...</p>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 to-cyan-50">
        <p className="text-teal-600">Đang chuyển về trang đăng nhập...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      <aside className="w-56 shrink-0 bg-teal-900/95 text-white p-4 flex flex-col">
        <div className="mb-6">
          <Link href="/dashboard" className="text-xl font-bold text-white">
            Zero Bank
          </Link>
          <p className="text-teal-300 text-xs mt-1 truncate">{user.email}</p>
        </div>
        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`block px-3 py-2 rounded-lg text-sm transition ${
                pathname === item.href
                  ? "bg-teal-600 text-white"
                  : "text-teal-200 hover:bg-teal-800 hover:text-white"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="pt-4 border-t border-teal-700 space-y-1">
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className="block px-3 py-2 rounded-lg text-sm text-amber-300 hover:bg-teal-800"
            >
              Quản trị
            </Link>
          )}
          <Link
            href="/profile"
            className="block px-3 py-2 rounded-lg text-sm text-teal-200 hover:bg-teal-800"
          >
            Hồ sơ & Bảo mật
          </Link>
          <Link
            href="/mfa"
            className="block px-3 py-2 rounded-lg text-sm text-teal-200 hover:bg-teal-800"
          >
            Bảo mật 2FA
          </Link>
          <button
            onClick={logout}
            className="w-full text-left px-3 py-2 rounded-lg text-sm text-red-300 hover:bg-teal-800"
          >
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
