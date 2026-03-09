"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type Provider = { id: number; code: string; name: string; min_amount: number; max_amount: number };

export default function BillsPage() {
  const { user, refreshBalance } = useAuth();
  const router = useRouter();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [selectedCode, setSelectedCode] = useState("");
  const [customerCode, setCustomerCode] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    fetch("/api/bills")
      .then((r) => r.json())
      .then((d) => {
        setProviders(d.providers || []);
        if (d.providers?.length && !selectedCode) setSelectedCode(d.providers[0].code);
      })
      .catch(() => setProviders([]));
  }, []);

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }
  }, [user, router]);

  const provider = providers.find((p) => p.code === selectedCode);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = parseFloat(amount);
    if (!selectedCode || !customerCode.trim() || isNaN(amt) || amt <= 0) {
      setError("Chọn loại hóa đơn, nhập mã khách hàng và số tiền");
      return;
    }
    if (provider && (amt < provider.min_amount || amt > provider.max_amount)) {
      setError(`Số tiền từ ${provider.min_amount.toLocaleString("vi-VN")} đến ${provider.max_amount.toLocaleString("vi-VN")} VNĐ`);
      return;
    }
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          providerCode: selectedCode,
          customerCode: customerCode.trim(),
          amount: amt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Thanh toán thất bại");
        return;
      }
      await refreshBalance();
      setSuccess(data.message || "Thanh toán thành công.");
      setAmount("");
      setCustomerCode("");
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
        <h1 className="text-2xl font-bold text-teal-800">Thanh toán hóa đơn</h1>
        <Link href="/dashboard" className="text-teal-600 hover:underline">
          ← Tổng quan
        </Link>
      </div>

      <p className="text-teal-600 text-sm mb-4">Thanh toán điện, nước, internet, điện thoại (giả lập).</p>

      <div className="glass-card p-6 mb-6">
        <h2 className="text-lg font-semibold text-teal-800 mb-4">Thanh toán</h2>
        <p className="text-sm text-teal-600 mb-2">Số dư: {(user.balance ?? 0).toLocaleString("vi-VN")} VNĐ</p>
        <form onSubmit={handlePay} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-teal-700 mb-1">Loại hóa đơn</label>
            <select
              value={selectedCode}
              onChange={(e) => setSelectedCode(e.target.value)}
              className="w-full px-4 py-2 border border-teal-200 rounded-lg"
            >
              {providers.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.name} ({p.min_amount.toLocaleString("vi-VN")} - {p.max_amount.toLocaleString("vi-VN")} VNĐ)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-teal-700 mb-1">Mã khách hàng / Mã số hóa đơn</label>
            <input
              type="text"
              value={customerCode}
              onChange={(e) => setCustomerCode(e.target.value)}
              className="w-full px-4 py-2 border border-teal-200 rounded-lg"
              placeholder="Nhập mã khách hàng"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-teal-700 mb-1">Số tiền (VNĐ)</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min={provider?.min_amount ?? 0}
              max={provider?.max_amount ?? 10000000}
              step="1000"
              className="w-full px-4 py-2 border border-teal-200 rounded-lg"
              required
            />
            {provider && (
              <p className="text-xs text-teal-500 mt-1">
                Từ {provider.min_amount.toLocaleString("vi-VN")} đến {provider.max_amount.toLocaleString("vi-VN")} VNĐ
              </p>
            )}
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          {success && <p className="text-green-600 text-sm">{success}</p>}
          <button
            type="submit"
            disabled={loading}
            className="py-2 px-4 bg-teal-600 text-white rounded-lg disabled:opacity-50"
          >
            {loading ? "Đang xử lý..." : "Thanh toán"}
          </button>
        </form>
      </div>
    </div>
  );
}
