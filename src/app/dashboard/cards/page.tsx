"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type Card = {
  id: number;
  card_number_masked: string;
  card_type: string;
  status: string;
  daily_limit: number;
  expiry_month: number | null;
  expiry_year: number | null;
  created_at: string;
};

export default function CardsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);

  const load = () => {
    if (!user) return;
    fetch("/api/cards", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setList(d.cards || []))
      .catch(() => setList([]));
  };

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }
    load();
  }, [user, router]);

  const handleIssue = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) load();
      else alert(data.error || "Lỗi phát hành thẻ");
    } catch {
      alert("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const toggleBlock = async (cardId: number, currentStatus: string) => {
    if (!user) return;
    const newStatus = currentStatus === "active" ? "blocked" : "active";
    if (newStatus === "blocked" && !confirm("Bạn có chắc muốn khóa thẻ này?")) return;
    const res = await fetch("/api/cards", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ cardId, status: newStatus }),
    });
    if (res.ok) load();
  };

  if (!user) return null;

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-teal-800">Thẻ</h1>
        <Link href="/dashboard" className="text-teal-600 hover:underline">
          ← Tổng quan
        </Link>
      </div>

      <p className="text-teal-600 text-sm mb-4">
        Thẻ ảo dùng để thanh toán trực tuyến. Bạn có thể phát hành thẻ mới hoặc khóa/mở khóa thẻ.
      </p>

      <button
        onClick={handleIssue}
        disabled={loading}
        className="mb-6 py-2 px-4 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50"
      >
        {loading ? "Đang xử lý..." : "+ Phát hành thẻ ảo"}
      </button>

      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold text-teal-800 mb-4">Danh sách thẻ</h2>
        {list.length === 0 ? (
          <p className="text-teal-500">Chưa có thẻ nào.</p>
        ) : (
          <ul className="space-y-4">
            {list.map((c) => (
              <li key={c.id} className="border border-teal-200 rounded-lg p-4 flex justify-between items-center flex-wrap gap-2">
                <div>
                  <p className="font-mono text-teal-800">{c.card_number_masked}</p>
                  <p className="text-sm text-teal-600">
                    Thẻ ảo · Hạn: {c.expiry_month != null && c.expiry_year != null ? `${String(c.expiry_month).padStart(2, "0")}/${c.expiry_year}` : "—"}
                  </p>
                  <p className="text-sm text-teal-500">Hạn mức giao dịch/ngày: {c.daily_limit.toLocaleString("vi-VN")} VNĐ</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 rounded text-sm ${c.status === "active" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}`}>
                    {c.status === "active" ? "Đang hoạt động" : "Đã khóa"}
                  </span>
                  <button
                    onClick={() => toggleBlock(c.id, c.status)}
                    className={`py-1 px-3 rounded text-sm ${c.status === "active" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
                  >
                    {c.status === "active" ? "Khóa thẻ" : "Mở khóa"}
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
