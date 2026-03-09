"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type Scheduled = {
  id: number;
  to_account_number: string;
  amount: number;
  description: string | null;
  frequency: string;
  next_run_at: string;
  last_run_at: string | null;
  active: number;
  created_at: string;
};

const FREQ_LABEL: Record<string, string> = { daily: "Hàng ngày", weekly: "Hàng tuần", monthly: "Hàng tháng" };

export default function ScheduledTransfersPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<Scheduled[]>([]);
  const [toAccount, setToAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = () => {
    if (!user) return;
    fetch("/api/scheduled-transfers", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setList(d.scheduledTransfers || []))
      .catch(() => setList([]));
  };

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }
    load();
  }, [user, router]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = parseFloat(amount);
    if (!toAccount.trim() || isNaN(amt) || amt < 1000) {
      setError("Số TK và số tiền (≥ 1.000 VNĐ) là bắt buộc");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/scheduled-transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          toAccountNumber: toAccount.replace(/\D/g, ""),
          amount: amt,
          description: description || null,
          frequency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lỗi tạo lịch");
        return;
      }
      setShowForm(false);
      setToAccount("");
      setAmount("");
      setDescription("");
      load();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (id: number, active: number) => {
    if (!user) return;
    const res = await fetch("/api/scheduled-transfers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id, active: active ? 0 : 1 }),
    });
    if (res.ok) load();
  };

  const deleteOne = async (id: number) => {
    if (!user || !confirm("Bạn có chắc muốn xóa lịch chuyển này?")) return;
    const res = await fetch(`/api/scheduled-transfers?id=${id}`, { method: "DELETE", credentials: "include" });
    if (res.ok) load();
  };

  if (!user) return null;

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-teal-800">Chuyển khoản định kỳ</h1>
        <Link href="/dashboard" className="text-teal-600 hover:underline">
          ← Tổng quan
        </Link>
      </div>

      <p className="text-teal-600 text-sm mb-4">
        Các giao dịch định kỳ sẽ được tự động thực hiện khi đến ngày. Bạn có thể bật/tắt hoặc xóa bất kỳ lúc nào.
      </p>

      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="mb-6 py-2 px-4 bg-teal-600 text-white rounded-lg hover:bg-teal-700"
        >
          + Tạo lịch chuyển khoản
        </button>
      ) : (
        <div className="glass-card p-6 mb-6">
          <h2 className="text-lg font-semibold text-teal-800 mb-4">Tạo chuyển khoản định kỳ</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Số tài khoản nhận</label>
              <input
                type="text"
                value={toAccount}
                onChange={(e) => setToAccount(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                placeholder="001234567890"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Số tiền (VNĐ)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="1000"
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Nội dung (tùy chọn)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Tần suất</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as "daily" | "weekly" | "monthly")}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
              >
                <option value="daily">Hàng ngày</option>
                <option value="weekly">Hàng tuần</option>
                <option value="monthly">Hàng tháng</option>
              </select>
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={loading} className="py-2 px-4 bg-teal-600 text-white rounded-lg disabled:opacity-50">
                {loading ? "Đang tạo..." : "Tạo lịch"}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setError(""); }} className="py-2 px-4 border rounded-lg">
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold text-teal-800 mb-4">Lịch chuyển khoản</h2>
        {list.length === 0 ? (
          <p className="text-teal-500">Chưa có lịch chuyển nào.</p>
        ) : (
          <ul className="space-y-4">
            {list.map((s) => (
              <li key={s.id} className="border border-teal-200 rounded-lg p-4 flex justify-between items-center flex-wrap gap-2">
                <div>
                  <p className="font-medium text-teal-800">
                    → {s.to_account_number} · {s.amount.toLocaleString("vi-VN")} VNĐ
                  </p>
                  <p className="text-sm text-teal-600">
                    {FREQ_LABEL[s.frequency] || s.frequency} · Lần chạy tiếp: {new Date(s.next_run_at).toLocaleString("vi-VN")}
                  </p>
                  {s.description && <p className="text-sm text-teal-500">{s.description}</p>}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => toggleActive(s.id, s.active)}
                    className={`py-1 px-3 rounded text-sm ${s.active ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
                  >
                    {s.active ? "Tắt" : "Bật"}
                  </button>
                  <button onClick={() => deleteOne(s.id)} className="py-1 px-3 border border-red-300 text-red-700 rounded text-sm">
                    Xóa
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
