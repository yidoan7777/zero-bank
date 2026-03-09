"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type UserRow = {
  id: number;
  email: string;
  full_name: string;
  account_number: string;
  balance: number;
  mfa_enabled: number;
  role: string;
  created_at: string;
};

export default function AdminPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/users", { credentials: "include" })
      .then((res) => {
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        if (res.status === 403) {
          setError("Bạn không có quyền truy cập trang quản trị.");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.users) setUsers(data.users);
      })
      .catch(() => setError("Lỗi tải dữ liệu"))
      .finally(() => setLoading(false));
  }, [router]);

  if (loading) {
    return (
      <main className="min-h-screen p-6 flex items-center justify-center">
        <p className="text-teal-600">Đang tải...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen p-6">
        <div className="max-w-md mx-auto glass-card p-6 text-center">
          <p className="text-red-600 font-medium">{error}</p>
          <Link href="/dashboard" className="inline-block mt-4 text-teal-600 hover:underline">
            ← Về Dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-6 bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-slate-800">Quản trị hệ thống (Zero Trust – Least Privilege)</h1>
          <Link href="/dashboard" className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700">
            ← Dashboard
          </Link>
        </div>
        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold text-slate-800 mb-4">Danh sách người dùng</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="pb-2 font-semibold">ID</th>
                  <th className="pb-2 font-semibold">Email</th>
                  <th className="pb-2 font-semibold">Họ tên</th>
                  <th className="pb-2 font-semibold">Số TK</th>
                  <th className="pb-2 font-semibold">Số dư</th>
                  <th className="pb-2 font-semibold">2FA</th>
                  <th className="pb-2 font-semibold">Vai trò</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="py-2">{u.id}</td>
                    <td className="py-2">{u.email}</td>
                    <td className="py-2">{u.full_name}</td>
                    <td className="py-2 font-mono">{u.account_number}</td>
                    <td className="py-2">{Number(u.balance).toLocaleString("vi-VN")} VNĐ</td>
                    <td className="py-2">{u.mfa_enabled === 1 ? "Có" : "Không"}</td>
                    <td className="py-2">
                      <span className={u.role === "admin" ? "text-amber-600 font-medium" : "text-slate-600"}>
                        {u.role === "admin" ? "Admin" : "User"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
