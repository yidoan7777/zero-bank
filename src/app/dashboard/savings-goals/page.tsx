"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type Goal = {
  id: number;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  created_at: string;
};

export default function SavingsGoalsPage() {
  const { user, refreshBalance } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<Goal[]>([]);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [contributeGoalId, setContributeGoalId] = useState<number | null>(null);
  const [contributeAmount, setContributeAmount] = useState("");

  const load = () => {
    if (!user) return;
    fetch("/api/savings-goals", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setList(d.savingsGoals || []))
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
    const target = parseFloat(targetAmount);
    if (!name.trim() || isNaN(target) || target < 10000) {
      setError("Tên và số tiền mục tiêu tối thiểu 10.000 VNĐ");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/savings-goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), targetAmount: target, deadline: deadline || null }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lỗi tạo mục tiêu");
        return;
      }
      setShowForm(false);
      setName("");
      setTargetAmount("");
      setDeadline("");
      load();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || contributeGoalId == null) return;
    const amt = parseFloat(contributeAmount);
    if (isNaN(amt) || amt < 1000) {
      setError("Số tiền góp tối thiểu 1.000 VNĐ");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/savings-goals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalId: contributeGoalId, amount: amt }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lỗi góp tiền");
        return;
      }
      await refreshBalance();
      setContributeGoalId(null);
      setContributeAmount("");
      load();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-teal-800">Mục tiêu tiết kiệm</h1>
        <Link href="/dashboard" className="text-teal-600 hover:underline">
          ← Tổng quan
        </Link>
      </div>

      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="mb-6 py-2 px-4 bg-teal-600 text-white rounded-lg hover:bg-teal-700"
        >
          + Tạo mục tiêu
        </button>
      ) : (
        <div className="glass-card p-6 mb-6">
          <h2 className="text-lg font-semibold text-teal-800 mb-4">Tạo mục tiêu tiết kiệm</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Tên mục tiêu</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                placeholder="Ví dụ: Du lịch, Mua xe..."
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Số tiền mục tiêu (VNĐ)</label>
              <input
                type="number"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                min="10000"
                step="10000"
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Hạn (tùy chọn)</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={loading} className="py-2 px-4 bg-teal-600 text-white rounded-lg disabled:opacity-50">
                {loading ? "Đang tạo..." : "Tạo mục tiêu"}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setError(""); }} className="py-2 px-4 border rounded-lg">
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold text-teal-800 mb-4">Mục tiêu của tôi</h2>
        {list.length === 0 ? (
          <p className="text-teal-500">Chưa có mục tiêu nào.</p>
        ) : (
          <ul className="space-y-4">
            {list.map((g) => {
              const pct = g.target_amount > 0 ? Math.min(100, (g.current_amount / g.target_amount) * 100) : 0;
              return (
                <li key={g.id} className="border border-teal-200 rounded-lg p-4">
                  <div className="flex justify-between items-start flex-wrap gap-2">
                    <div className="flex-1">
                      <p className="font-semibold text-teal-800">{g.name}</p>
                      <p className="text-sm text-teal-600">
                        {g.current_amount.toLocaleString("vi-VN")} / {g.target_amount.toLocaleString("vi-VN")} VNĐ
                      </p>
                      <div className="mt-2 h-2 bg-teal-100 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      {g.deadline && (
                        <p className="text-xs text-teal-500 mt-1">Hạn: {new Date(g.deadline).toLocaleDateString("vi-VN")}</p>
                      )}
                    </div>
                    {contributeGoalId === g.id ? (
                      <form onSubmit={handleContribute} className="flex gap-2 items-end">
                        <div>
                          <label className="block text-xs text-teal-600 mb-1">Số tiền góp (VNĐ)</label>
                          <input
                            type="number"
                            value={contributeAmount}
                            onChange={(e) => setContributeAmount(e.target.value)}
                            min="1000"
                            className="w-32 px-2 py-1 border rounded text-sm"
                          />
                        </div>
                        <button type="submit" disabled={loading} className="py-1 px-3 bg-teal-600 text-white rounded text-sm">
                          Góp
                        </button>
                        <button type="button" onClick={() => { setContributeGoalId(null); setContributeAmount(""); setError(""); }}>
                          Hủy
                        </button>
                      </form>
                    ) : (
                      <button
                        onClick={() => setContributeGoalId(g.id)}
                        className="py-1 px-3 border border-teal-600 text-teal-700 rounded text-sm hover:bg-teal-50"
                      >
                        Góp tiền
                      </button>
                    )}
                  </div>
                  {error && contributeGoalId === g.id && <p className="text-red-600 text-sm mt-2">{error}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
