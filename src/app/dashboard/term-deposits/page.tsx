"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type TermDeposit = {
  id: number;
  amount: number;
  term_months: number;
  interest_rate: number;
  interest_amount: number;
  status: string;
  start_at: string;
  maturity_at: string;
  created_at: string;
};

type RateOption = { months: number; rate: number };

export default function TermDepositsPage() {
  const { user, refreshBalance } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<TermDeposit[]>([]);
  const [rates, setRates] = useState<RateOption[]>([]);
  const [amount, setAmount] = useState("");
  const [termMonths, setTermMonths] = useState(12);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = () => {
    if (!user) return;
    fetch("/api/term-deposits", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        setList(d.termDeposits || []);
        setRates(d.rates || []);
      })
      .catch(() => setList([]));
  };

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }
    load();
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 100000) {
      setError("Số tiền tối thiểu 100.000 VNĐ");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/term-deposits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt, termMonths }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lỗi mở sổ");
        return;
      }
      await refreshBalance();
      setShowForm(false);
      setAmount("");
      load();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const rateOption = rates.find((r) => r.months === termMonths);
  const rate = rateOption ? rateOption.rate : 4;

  if (!user) return null;

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-teal-800">Tiền gửi có kỳ hạn</h1>
        <Link href="/dashboard" className="text-teal-600 hover:underline">
          ← Tổng quan
        </Link>
      </div>

      <div className="glass-card p-6 mb-6">
        <h2 className="text-lg font-semibold text-teal-800 mb-2">Lãi suất tham khảo</h2>
        <div className="flex flex-wrap gap-4">
          {rates.map((r) => (
            <span
              key={r.months}
              className={`px-3 py-1 rounded-lg text-sm ${r.months === termMonths ? "bg-teal-600 text-white" : "bg-teal-100 text-teal-700"}`}
            >
              {r.months} tháng: {r.rate}%/năm
            </span>
          ))}
        </div>
      </div>

      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="mb-6 py-2 px-4 bg-teal-600 text-white rounded-lg hover:bg-teal-700"
        >
          + Mở sổ tiền gửi
        </button>
      ) : (
        <div className="glass-card p-6 mb-6">
          <h2 className="text-lg font-semibold text-teal-800 mb-4">Mở sổ tiền gửi có kỳ hạn</h2>
          <p className="text-sm text-teal-600 mb-2">Số dư hiện tại: {(user.balance ?? 0).toLocaleString("vi-VN")} VNĐ</p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Số tiền (VNĐ)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="100000"
                step="100000"
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-teal-700 mb-1">Kỳ hạn</label>
              <select
                value={termMonths}
                onChange={(e) => setTermMonths(parseInt(e.target.value))}
                className="w-full px-4 py-2 border border-teal-200 rounded-lg"
              >
                {rates.map((r) => (
                  <option key={r.months} value={r.months}>
                    {r.months} tháng - {r.rate}%/năm
                  </option>
                ))}
              </select>
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="py-2 px-4 bg-teal-600 text-white rounded-lg disabled:opacity-50"
              >
                {loading ? "Đang xử lý..." : "Mở sổ"}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setError(""); }} className="py-2 px-4 border rounded-lg">
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold text-teal-800 mb-4">Sổ tiền gửi của tôi</h2>
        {list.length === 0 ? (
          <p className="text-teal-500">Chưa có sổ tiền gửi nào.</p>
        ) : (
          <ul className="space-y-4">
            {list.map((td) => (
              <li key={td.id} className="border border-teal-200 rounded-lg p-4">
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div>
                    <p className="font-semibold text-teal-800">{td.amount.toLocaleString("vi-VN")} VNĐ</p>
                    <p className="text-sm text-teal-600">
                      Kỳ hạn {td.term_months} tháng · Lãi suất {td.interest_rate}%/năm
                    </p>
                    <p className="text-sm text-teal-500">
                      Đáo hạn: {new Date(td.maturity_at).toLocaleDateString("vi-VN")} · Lãi dự kiến: {td.interest_amount.toLocaleString("vi-VN")} VNĐ
                    </p>
                  </div>
                  <span className={`px-2 py-1 rounded text-sm ${td.status === "active" ? "bg-green-100 text-green-800" : "bg-gray-200"}`}>
                    {td.status === "active" ? "Đang gửi" : td.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
