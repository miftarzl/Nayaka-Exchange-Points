"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/DashboardShell";
import { MIN_WITHDRAWAL_IDR } from "@/lib/security";
import { Ticket, ArrowDownToLine, CheckCircle2, ArrowRight } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface WalletTx {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  referenceId: string;
  status: string;
  createdAt: string;
}

export default function UserDashboardPage() {
  const [balance, setBalance] = useState(0);
  const [bankCount, setBankCount] = useState(0);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [voucherCode, setVoucherCode] = useState("");
  const [claimMsg, setClaimMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function loadWallet() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/wallet/me`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setBalance(Number(data.balance ?? 0));
      setBankCount((data.bankAccounts ?? []).length);
      setTransactions(data.transactions ?? []);
    } catch {
      // ignore if offline
    }
  }

  useEffect(() => {
    loadWallet();
  }, []);

  async function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!voucherCode.trim()) return;
    setClaimMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/wallet/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ code: voucherCode.trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      setClaimMsg({
        text: `Voucher berhasil diklaim (+Rp${Number(data.credited_amount).toLocaleString("id-ID")}).`,
        ok: true,
      });
      setVoucherCode("");
      loadWallet();
    } else {
      setClaimMsg({ text: data.error ?? "Gagal klaim voucher", ok: false });
    }
  }

  return (
    <DashboardShell
      role="USER"
      title="User Wallet"
      subtitle="Kelola saldo Nayaka Wallet dan klaim kode voucher partner."
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Saldo Aktif</p>
          <p className="text-3xl font-semibold text-[#141413] mt-1.5 tabular-nums tracking-tight">
            Rp{balance.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-[#8C8A82] mt-2 tabular-nums">
            Min. pencairan Rp{MIN_WITHDRAWAL_IDR.toLocaleString("id-ID")}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Rekening Terverifikasi</p>
          <p className="text-base font-semibold text-[#141413] mt-1.5 tabular-nums">
            {bankCount} Rekening
          </p>
          <p className="text-xs text-emerald-700 mt-2 flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Wajib nama sesuai akun
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#6B6A65]">Pencairan Dana</p>
            <p className="text-xs text-[#575651] mt-1.5 leading-relaxed">
              Tarik saldo ke rekening bank via BI-FAST (biaya layanan 5%).
            </p>
          </div>
          <Link
            href="/dashboard/user/withdraw"
            className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] py-2 px-3 text-xs font-medium text-white transition-colors"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" /> Cairkan ke Bank{" "}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleClaim}
          className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm">
            <Ticket className="h-4 w-4 text-emerald-700" />
            Klaim Kode Voucher Partner
          </div>
          <input
            type="text"
            value={voucherCode}
            onChange={(e) => setVoucherCode(e.target.value)}
            placeholder="Contoh: NYK-7K9P-M2XQ-4RTB"
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] font-mono uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-[#141413]"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#141413] hover:bg-[#2C2C2A] py-2.5 text-sm font-medium text-white transition-colors"
          >
            Klaim Voucher ke Wallet
          </button>
          {claimMsg && (
            <p
              className={`text-xs rounded-lg p-3 border ${
                claimMsg.ok
                  ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                  : "text-rose-700 bg-rose-50 border-rose-200"
              }`}
            >
              {claimMsg.text}
            </p>
          )}
        </form>

        <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E2DC] text-sm font-semibold text-[#141413]">
            Riwayat Mutasi Terakhir
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Tipe</th>
                  <th className="px-4 py-2.5 font-medium">Kode Transaksi</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DC]">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[#8C8A82]">
                      Belum ada transaksi.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-medium">{t.type}</td>
                      <td className="px-4 py-3 font-mono text-[#575651] text-[11px]">
                        {t.referenceId}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            t.status === "SUCCESS"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : t.status === "PENDING"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-rose-50 text-rose-800 border border-rose-200"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 font-semibold tabular-nums whitespace-nowrap ${
                          t.amount >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {t.amount >= 0 ? "+" : ""}Rp{t.amount.toLocaleString("id-ID")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
