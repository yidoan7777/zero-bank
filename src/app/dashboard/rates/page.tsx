"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

type Rate = { code: string; name: string; buy: number; sell: number; transfer: number };

export default function RatesPage() {
  const { user } = useAuth();
  const [rates, setRates] = useState<Rate[]>([]);
  const [updatedAt, setUpdatedAt] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    fetch("/api/rates")
      .then((r) => r.json())
      .then((d) => {
        setRates(d.rates || []);
        setUpdatedAt(d.updatedAt || "");
        setNote(d.note || "");
      })
      .catch(() => setRates([]));
  }, []);

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-teal-800">Tỷ giá ngoại tệ</h1>
        <Link href="/dashboard" className="text-teal-600 hover:underline">
          ← Tổng quan
        </Link>
      </div>

      {note && <p className="text-teal-600 text-sm mb-4">{note}</p>}
      {updatedAt && (
        <p className="text-teal-500 text-xs mb-4">
          Cập nhật: {new Date(updatedAt).toLocaleString("vi-VN")}
        </p>
      )}

      <div className="glass-card p-6 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-teal-200">
              <th className="pb-2 text-teal-800 font-semibold">Mã</th>
              <th className="pb-2 text-teal-800 font-semibold">Ngoại tệ</th>
              <th className="pb-2 text-teal-800 font-semibold">Mua vào</th>
              <th className="pb-2 text-teal-800 font-semibold">Bán ra</th>
              <th className="pb-2 text-teal-800 font-semibold">Chuyển khoản</th>
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.code} className="border-b border-teal-100">
                <td className="py-3 font-medium text-teal-800">{r.code}</td>
                <td className="py-3 text-teal-700">{r.name}</td>
                <td className="py-3 text-teal-700">{r.buy.toLocaleString("vi-VN")}</td>
                <td className="py-3 text-teal-700">{r.sell.toLocaleString("vi-VN")}</td>
                <td className="py-3 text-teal-700">{r.transfer.toLocaleString("vi-VN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
