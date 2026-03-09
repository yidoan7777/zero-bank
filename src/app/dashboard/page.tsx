"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

const LARGE_TRANSFER_VND = 5000000;

export default function DashboardPage() {
  const { user, logout, refreshBalance, loading: authLoading } = useAuth();
  const router = useRouter();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<{ id: number; account_number: string; short_name: string; bank_name: string }[]>([]);
  const [notifications, setNotifications] = useState<{ id: number; title: string; message: string | null; type: string; read_at: string | null; created_at: string }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showBeneficiary, setShowBeneficiary] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [toAccount, setToAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [transferBin, setTransferBin] = useState("");
  const [transferOtp, setTransferOtp] = useState("");
  const [transferOtpSent, setTransferOtpSent] = useState(false);
  const [sendOtpLoading, setSendOtpLoading] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferLoading, setTransferLoading] = useState(false);
  const [showBinConfirm, setShowBinConfirm] = useState(false);
  const [filterType, setFilterType] = useState<"" | "in" | "out">("");
  const [newBeneficiaryAccount, setNewBeneficiaryAccount] = useState("");
  const [newBeneficiaryName, setNewBeneficiaryName] = useState("");
  const [beneficiaryError, setBeneficiaryError] = useState("");
  const [beneficiaryLoading, setBeneficiaryLoading] = useState(false);
  const [recipientName, setRecipientName] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [transferReceipt, setTransferReceipt] = useState<{
    toAccount: string;
    recipientName: string | null;
    amount: number;
    description: string | null;
    time: string;
  } | null>(null);

  const loadData = () => {
    if (!user) return;
    fetch(`/api/transactions?type=${filterType}`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setTransactions(d.transactions || []))
      .catch(() => setTransactions([]));
    fetch("/api/beneficiaries", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setBeneficiaries(d.beneficiaries || []))
      .catch(() => setBeneficiaries([]));
    fetch("/api/notifications?unreadOnly=0", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        setNotifications(d.notifications || []);
        setUnreadCount(d.unreadCount ?? 0);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    loadData();
    // Chạy các lịch chuyển định kỳ đến hạn (khi vào dashboard)
    fetch("/api/scheduled-transfers/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({}),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.results?.length) {
          const ran = d.results.filter((r: { success: boolean }) => r.success).length;
          if (ran > 0) {
            refreshBalance();
            loadData();
          }
        }
      })
      .catch(() => {});
  }, [authLoading, user, router, filterType]);

  useEffect(() => {
    if (!user || !showTransfer) return;
    const stk = toAccount.replace(/\D/g, "");
    if (stk.length < 10) {
      setRecipientName(null);
      return;
    }
    const t = setTimeout(() => {
      setLookupLoading(true);
      fetch(`/api/lookup-account?accountNumber=${encodeURIComponent(stk)}`, { credentials: "include" })
        .then((r) => r.json())
        .then((d) => {
          setRecipientName(d.found ? d.full_name : d.self ? "(Tài khoản của bạn)" : null);
        })
        .catch(() => setRecipientName(null))
        .finally(() => setLookupLoading(false));
    }, 400);
    return () => clearTimeout(t);
  }, [toAccount, user?.id, showTransfer]);

  const handleSendTransferOtp = async () => {
    if (!user) return;
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 1000 || amt < LARGE_TRANSFER_VND) return;
    setTransferError("");
    setSendOtpLoading(true);
    try {
      const res = await fetch("/api/transfer/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ toAccountNumber: toAccount, amount: amt, description: description || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTransferError(data.error || "Không gửi được mã OTP.");
        return;
      }
      setTransferOtpSent(true);
      setTransferOtp(data.devOtp || "");
    } catch {
      setTransferError("Lỗi kết nối");
    } finally {
      setSendOtpLoading(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 1000) {
      setTransferError("Số tiền không hợp lệ");
      return;
    }
    const bin = transferBin.replace(/\D/g, "").slice(0, 6);
    if (bin.length !== 6) {
      setTransferError("Vui lòng nhập mã BIN 6 chữ số.");
      return;
    }
    if (amt >= LARGE_TRANSFER_VND && (!transferOtpSent || !transferOtp.trim())) {
      setTransferError("Giao dịch ≥ 5.000.000 VNĐ cần bấm \"Gửi mã OTP\" và nhập mã OTP + mã 2FA.");
      return;
    }
    setTransferError("");
    setTransferLoading(true);
    try {
      const body: Record<string, unknown> = {
        toAccountNumber: toAccount,
        amount: amt,
        description: description || undefined,
        transferBin: bin,
      };
      if (amt >= LARGE_TRANSFER_VND) {
        body.transferOtp = transferOtp.trim();
        if (mfaToken) body.mfaToken = mfaToken;
      }
      const res = await fetch("/api/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "SESSION_EXPIRED") {
          window.location.href = "/login";
          return;
        }
        if (data.code === "STEP_UP_REQUIRED") {
          setTransferError("IP hoặc thiết bị thay đổi. Vui lòng xác thực lại tại Hồ sơ.");
          return;
        }
        if (data.code === "NO_TRANSFER_BIN") {
          setTransferError("Bạn chưa thiết lập mã BIN. Vào Hồ sơ → Mã BIN chuyển khoản để thiết lập.");
          return;
        }
        if (data.code === "TRANSFER_OTP_REQUIRED") {
          setTransferOtpSent(false);
          setTransferError(data.error || "Vui lòng gửi lại mã OTP.");
          return;
        }
        setTransferError(data.error || "Chuyển khoản thất bại");
        if (data.requiresMfa) setMfaToken("");
        return;
      }
      await refreshBalance();
      const nowStr = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
      setTransferReceipt({
        toAccount: toAccount.replace(/\D/g, "").trim() || toAccount,
        recipientName,
        amount: amt,
        description: description || null,
        time: nowStr,
      });
      setShowBinConfirm(false);
      setMfaToken("");
      setTransferBin("");
      setTransferOtp("");
      setTransferOtpSent(false);
      setAmount("");
      setDescription("");
      loadData();
    } catch {
      setTransferError("Lỗi kết nối");
    } finally {
      setTransferLoading(false);
    }
  };

  const handleAddBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBeneficiaryError("");
    setBeneficiaryLoading(true);
    try {
      const res = await fetch("/api/beneficiaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          accountNumber: newBeneficiaryAccount,
          shortName: newBeneficiaryName,
          bankName: "Zero Bank",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBeneficiaryError(data.error || "Thêm thất bại");
        return;
      }
      setShowBeneficiary(false);
      setNewBeneficiaryAccount("");
      setNewBeneficiaryName("");
      loadData();
    } catch {
      setBeneficiaryError("Lỗi kết nối");
    } finally {
      setBeneficiaryLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!user) return;
    window.open(`/api/transactions?export=csv`, "_blank");
  };

  const requireMfa = amount !== "" && parseFloat(amount) >= LARGE_TRANSFER_VND;

  if (!user) return null;

  return (
    <main className="min-h-screen p-6 bg-gradient-to-br from-teal-50 to-cyan-50">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-teal-800">Tổng quan</h1>
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="px-4 py-2 bg-white/80 hover:bg-white border border-teal-200 text-teal-800 rounded-lg text-sm flex items-center gap-1 shadow-sm"
          >
            🔔 Thông báo
            {unreadCount > 0 && (
              <span className="bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto glass-card p-4 z-20 shadow-lg">
              {notifications.length === 0 ? (
                <p className="text-teal-600 text-sm">Không có thông báo</p>
              ) : (
                <ul className="space-y-2">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={`p-2 rounded-lg border-l-4 ${n.read_at ? "opacity-75" : ""} ${
                        n.type === "success" ? "border-green-500" : n.type === "warning" ? "border-amber-500" : "border-teal-500"
                      }`}
                    >
                      <p className="font-medium text-teal-800 text-sm">{n.title}</p>
                      {n.message && <p className="text-teal-600 text-xs">{n.message}</p>}
                      <p className="text-teal-400 text-xs">{new Date(n.created_at).toLocaleString("vi-VN")}</p>
                    </li>
                  ))}
                </ul>
              )}
              <button
                onClick={() => {
                  fetch("/api/notifications", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ markAllRead: true }),
                    }).then(() => loadData());
                }}
                className="mt-2 text-sm text-teal-600 hover:underline"
              >
                Đánh dấu đã đọc tất cả
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mb-6">
        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold text-teal-800 mb-4">Số dư tài khoản</h2>
          <p className="text-3xl font-bold text-teal-700">
            {(user.balance ?? 0).toLocaleString("vi-VN")} VNĐ
          </p>
          <p className="text-sm text-teal-500 mt-2">Số TK: {user.account_number}</p>
          {user.last_login_at && (
            <p className="text-xs text-teal-400 mt-1">Đăng nhập lần trước: {new Date(user.last_login_at).toLocaleString("vi-VN")}</p>
          )}
          <button
            onClick={() => {
              setShowTransfer(true);
              setShowBinConfirm(false);
              setTransferError("");
              setTransferReceipt(null);
            }}
            className="mt-4 py-2 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-lg w-full"
          >
            Chuyển khoản
          </button>
        </div>

        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold text-teal-800 mb-4">Thông tin tài khoản</h2>
          <p><span className="text-teal-600">Họ tên:</span> {user.full_name}</p>
          <p><span className="text-teal-600">Email:</span> {user.email}</p>
          {user.mfa_enabled === 1 && (
            <p className="text-green-600 text-sm mt-2">🔐 Đã bật xác thực 2FA</p>
          )}
        </div>

        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold text-teal-800 mb-4">Danh bạ thụ hưởng</h2>
          {beneficiaries.length === 0 ? (
            <p className="text-teal-500 text-sm">Chưa có danh bạ</p>
          ) : (
            <ul className="space-y-2 max-h-32 overflow-y-auto">
              {beneficiaries.slice(0, 5).map((b) => (
                <li key={b.id} className="flex justify-between items-center text-sm">
                  <span className="text-teal-800">{b.short_name}</span>
                  <span className="text-teal-500 font-mono">{b.account_number}</span>
                  <button
                    onClick={() => {
                      setToAccount(b.account_number);
                      setShowTransfer(true);
                      setShowBinConfirm(false);
                      setTransferError("");
                      setTransferReceipt(null);
                    }}
                    className="text-teal-600 hover:underline"
                  >
                    Chuyển
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            onClick={() => setShowBeneficiary(true)}
            className="mt-3 py-2 px-3 border border-teal-600 text-teal-700 rounded-lg text-sm w-full hover:bg-teal-50"
          >
            + Thêm danh bạ
          </button>
        </div>
      </div>

      <div className="glass-card p-6 max-w-6xl mb-8">
        <h2 className="text-lg font-semibold text-teal-800 mb-4">Dịch vụ ngân hàng</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <Link href="/dashboard/term-deposits" className="p-3 rounded-xl border border-teal-200 hover:bg-teal-50 text-center text-sm font-medium text-teal-700">
            📅 Tiền gửi có kỳ hạn
          </Link>
          <Link href="/dashboard/savings-goals" className="p-3 rounded-xl border border-teal-200 hover:bg-teal-50 text-center text-sm font-medium text-teal-700">
            🎯 Mục tiêu tiết kiệm
          </Link>
          <Link href="/dashboard/scheduled" className="p-3 rounded-xl border border-teal-200 hover:bg-teal-50 text-center text-sm font-medium text-teal-700">
            🔄 Chuyển định kỳ
          </Link>
          <Link href="/dashboard/cards" className="p-3 rounded-xl border border-teal-200 hover:bg-teal-50 text-center text-sm font-medium text-teal-700">
            💳 Thẻ
          </Link>
          <Link href="/dashboard/bills" className="p-3 rounded-xl border border-teal-200 hover:bg-teal-50 text-center text-sm font-medium text-teal-700">
            📄 Thanh toán hóa đơn
          </Link>
          <Link href="/dashboard/rates" className="p-3 rounded-xl border border-teal-200 hover:bg-teal-50 text-center text-sm font-medium text-teal-700">
            💱 Tỷ giá
          </Link>
        </div>
      </div>

      {showTransfer && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="glass-card p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-teal-800 mb-4">
              {transferReceipt
                ? "Chuyển khoản thành công"
                : showBinConfirm
                ? "Xác nhận chuyển khoản"
                : "Chuyển khoản"}
            </h3>

            {transferReceipt ? (
              <div className="space-y-4">
                <div className="flex flex-col items-center gap-3">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
                    <span className="text-3xl text-emerald-600">✓</span>
                  </div>
                  <p className="text-lg font-semibold text-emerald-700">
                    Giao dịch đã được thực hiện thành công
                  </p>
                  <p className="text-sm text-teal-600">
                    Đây là biên lai chuyển khoản điện tử của bạn.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 space-y-2 shadow-inner">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ngân hàng</span>
                    <span className="font-medium text-teal-800">Zero Bank</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tài khoản nguồn</span>
                    <span className="font-mono text-slate-800">{user.account_number}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Người chuyển</span>
                    <span className="font-medium text-slate-800">{user.full_name}</span>
                  </div>
                  <div className="border-t border-dashed border-slate-200 my-2" />
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tài khoản nhận</span>
                    <span className="font-mono text-slate-800">{transferReceipt.toAccount}</span>
                  </div>
                  {transferReceipt.recipientName && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tên người nhận</span>
                      <span className="font-medium text-slate-800">
                        {transferReceipt.recipientName}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Số tiền</span>
                    <span className="font-semibold text-emerald-700">
                      {transferReceipt.amount.toLocaleString("vi-VN")} VNĐ
                    </span>
                  </div>
                  {transferReceipt.description && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Nội dung</span>
                      <span className="text-slate-800 text-right max-w-[60%]">
                        {transferReceipt.description}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Thời gian</span>
                    <span className="text-slate-800">{transferReceipt.time}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-400 text-center">
                  Bạn có thể chụp màn hình biên lai này để lưu hoặc gửi cho người nhận.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowTransfer(false);
                      setTransferReceipt(null);
                      setRecipientName(null);
                      setTransferError("");
                    }}
                    className="flex-1 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700"
                  >
                    Xong
                  </button>
                </div>
              </div>
            ) : !showBinConfirm ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const amt = parseFloat(amount);
                  if (isNaN(amt) || amt < 1000) {
                    setTransferError("Số tiền không hợp lệ");
                    return;
                  }
                  const acc = toAccount.replace(/\D/g, "").trim();
                  if (acc.length < 10) {
                    setTransferError("Số tài khoản nhận không hợp lệ");
                    return;
                  }
                  setTransferError("");
                  setShowBinConfirm(true);
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-sm font-medium text-teal-700 mb-1">Số tài khoản nhận</label>
                  <input
                    type="text"
                    value={toAccount}
                    onChange={(e) => setToAccount(e.target.value)}
                    className="w-full px-4 py-2 border rounded-lg"
                    placeholder="001234567890"
                    required
                  />
                  {lookupLoading && (
                    <p className="text-sm text-teal-500 mt-1">Đang tra cứu...</p>
                  )}
                  {!lookupLoading && recipientName !== null && (
                    <p className={`text-sm mt-1 font-medium ${recipientName.startsWith("(Tài khoản") ? "text-amber-600" : "text-teal-700"}`}>
                      Người nhận: {recipientName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-teal-700 mb-1">Số tiền (VNĐ)</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-4 py-2 border rounded-lg"
                    min="1000"
                    required
                  />
                  {requireMfa && (
                    <p className="text-amber-600 text-xs mt-1">Giao dịch ≥ 5.000.000 VNĐ cần thêm OTP email + mã 2FA (app)</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-teal-700 mb-1">Nội dung (tùy chọn)</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-4 py-2 border rounded-lg"
                    placeholder="Chuyển tiền..."
                  />
                </div>
                <p className="text-xs text-teal-500">Chưa có mã BIN? Thiết lập tại Hồ sơ → Mã BIN.</p>
                {transferError && <p className="text-red-600 text-sm">{transferError}</p>}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-teal-600 text-white rounded-lg hover:opacity-90"
                  >
                    Chuyển khoản
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowTransfer(false);
                      setTransferError("");
                      setRecipientName(null);
                    }}
                    className="px-4 py-2 border rounded-lg"
                  >
                    Hủy
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="bg-teal-50 rounded-lg p-3 mb-4 text-sm text-teal-800">
                  <p><strong>Đến:</strong> {toAccount.replace(/\D/g, "").trim() || toAccount} {recipientName != null ? `— ${recipientName}` : ""}</p>
                  <p><strong>Số tiền:</strong> {Number(amount).toLocaleString("vi-VN")} VNĐ</p>
                  {description && <p><strong>Nội dung:</strong> {description}</p>}
                </div>
                <form onSubmit={handleTransfer} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-teal-700 mb-1">Nhập mã BIN (6 số)</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={transferBin}
                      onChange={(e) => setTransferBin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      className="w-full px-4 py-2 border rounded-lg"
                      maxLength={6}
                      autoFocus
                    />
                  </div>
                  {requireMfa && (
                    <>
                      {!transferOtpSent ? (
                        <div>
                          <button
                            type="button"
                            onClick={handleSendTransferOtp}
                            disabled={sendOtpLoading}
                            className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-lg disabled:opacity-50"
                          >
                            {sendOtpLoading ? "Đang gửi..." : "Gửi mã OTP qua email"}
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-sm font-medium text-teal-700 mb-1">Mã OTP (email)</label>
                            <input
                              type="text"
                              value={transferOtp}
                              onChange={(e) => setTransferOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              placeholder="000000"
                              className="w-full px-4 py-2 border rounded-lg"
                              maxLength={6}
                            />
                            <button type="button" onClick={handleSendTransferOtp} disabled={sendOtpLoading} className="text-xs text-teal-600 underline mt-1">Gửi lại</button>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-teal-700 mb-1">Mã 2FA (app)</label>
                            <input
                              type="text"
                              value={mfaToken}
                              onChange={(e) => setMfaToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              placeholder="000000"
                              className="w-full px-4 py-2 border rounded-lg"
                              maxLength={6}
                            />
                          </div>
                        </>
                      )}
                    </>
                  )}
                  {transferError && <p className="text-red-600 text-sm">{transferError}</p>}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={
                        transferLoading ||
                        transferBin.replace(/\D/g, "").length !== 6 ||
                        (requireMfa && (!transferOtpSent || transferOtp.trim().length !== 6 || mfaToken.length !== 6))
                      }
                      className="flex-1 py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50"
                    >
                      {transferLoading ? "Đang xử lý..." : "Xác nhận chuyển khoản"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBinConfirm(false);
                        setTransferError("");
                        setTransferBin("");
                        setTransferOtp("");
                        setTransferOtpSent(false);
                        setMfaToken("");
                      }}
                      className="px-4 py-2 border rounded-lg"
                    >
                      Quay lại
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {showBeneficiary && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="glass-card p-6 max-w-md w-full">
            <h3 className="text-xl font-bold text-teal-800 mb-4">Thêm danh bạ</h3>
            <form onSubmit={handleAddBeneficiary} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Số tài khoản</label>
                <input
                  type="text"
                  value={newBeneficiaryAccount}
                  onChange={(e) => setNewBeneficiaryAccount(e.target.value)}
                  className="w-full px-4 py-2 border rounded-lg"
                  placeholder="001234567890"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-teal-700 mb-1">Tên gợi nhớ</label>
                <input
                  type="text"
                  value={newBeneficiaryName}
                  onChange={(e) => setNewBeneficiaryName(e.target.value)}
                  className="w-full px-4 py-2 border rounded-lg"
                  placeholder="Nguyễn Văn A"
                  required
                />
              </div>
              {beneficiaryError && <p className="text-red-600 text-sm">{beneficiaryError}</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={beneficiaryLoading} className="flex-1 py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50">
                  {beneficiaryLoading ? "Đang thêm..." : "Thêm"}
                </button>
                <button type="button" onClick={() => { setShowBeneficiary(false); setBeneficiaryError(""); }} className="px-4 py-2 border rounded-lg">
                  Hủy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="glass-card p-6 max-w-6xl">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
          <h2 className="text-lg font-semibold text-teal-800">Lịch sử giao dịch</h2>
          <div className="flex gap-2 items-center">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as "" | "in" | "out")}
              className="px-3 py-2 border border-teal-200 rounded-lg text-sm"
            >
              <option value="">Tất cả</option>
              <option value="in">Nhận vào</option>
              <option value="out">Chuyển đi</option>
            </select>
            <button onClick={handleExportCsv} className="px-3 py-2 border border-teal-600 text-teal-700 rounded-lg text-sm hover:bg-teal-50">
              Xuất CSV
            </button>
          </div>
        </div>
        {transactions.length === 0 ? (
          <p className="text-teal-500">Chưa có giao dịch</p>
        ) : (
          <div className="space-y-2">
            {transactions.map((t) => (
              <div
                key={t.id}
                className="flex justify-between items-center py-3 border-b border-teal-100 last:border-0"
              >
                <div>
                  <p className="font-medium text-teal-800">
                    {t.type === "transfer"
                      ? t.from_user_id === user.id
                        ? `Chuyển đến ${t.to_name}`
                        : `Nhận từ ${t.from_name}`
                      : t.type === "bill"
                        ? "Thanh toán hóa đơn"
                        : t.type}
                  </p>
                  <p className="text-sm text-teal-500">
                    {new Date(t.created_at).toLocaleString("vi-VN")}
                  </p>
                </div>
                <p className={`font-semibold ${t.from_user_id === user.id ? "text-red-600" : "text-green-600"}`}>
                  {t.from_user_id === user.id ? "-" : "+"}
                  {parseFloat(t.amount).toLocaleString("vi-VN")} VNĐ
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
