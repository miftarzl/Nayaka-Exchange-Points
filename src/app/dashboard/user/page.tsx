"use client";

import { useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import {
  calculateWithdrawalBreakdown,
  MIN_WITHDRAWAL_IDR,
  BIFAST_TRANSFER_FEE_IDR,
} from "@/lib/security";
import { Ticket, ArrowDownToLine, CheckCircle2, AlertCircle } from "lucide-react";

export default function UserDashboardPage() {
  const [balance, setBalance] = useState(175_000);
  const [voucherCode, setVoucherCode] = useState("");
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("100000");

  const parsedAmount = Number(withdrawAmount) || 0;
  let breakdown: ReturnType<typeof calculateWithdrawalBreakdown> | null = null;
  let withdrawError: string | null = null;

  try {
    breakdown = calculateWithdrawalBreakdown(parsedAmount, BIFAST_TRANSFER_FEE_IDR);
    if (parsedAmount > balance) {
      withdrawError = "Saldo wallet tidak mencukupi.";
    }
  } catch (err) {
    withdrawError = err instanceof Error ? err.message : "Nominal tidak valid";
  }

  function handleDemoClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!voucherCode.trim()) return;
    setBalance((prev) => prev + 25_000);
    setClaimMsg(
      `Voucher ${voucherCode.toUpperCase()} berhasil diklaim (+Rp25.000).`
    );
    setVoucherCode("");
  }

  return (
    <DashboardShell
      role="USER"
      title="User Wallet"
      subtitle="Kelola saldo Nayaka Wallet, klaim kode voucher partner, dan ajukan pencairan dana."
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
          <p className="text-base font-semibold text-[#141413] mt-1.5">
            BCA •••• 8821
          </p>
          <p className="text-xs text-emerald-700 mt-2 flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Nama sesuai akun Nayaka
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Batasan Role USER</p>
          <p className="text-xs text-[#575651] mt-2 leading-relaxed">
            Hanya dapat melihat saldo sendiri, klaim voucher, dan mencairkan dana
            ke rekening atas nama sendiri.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleDemoClaim}
          className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4"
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
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              {claimMsg}
            </p>
          )}
        </form>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm">
            <ArrowDownToLine className="h-4 w-4 text-emerald-700" />
            Pencairan Dana (BI-FAST)
          </div>
          <input
            type="number"
            min={MIN_WITHDRAWAL_IDR}
            step={5000}
            value={withdrawAmount}
            onChange={(e) => setWithdrawAmount(e.target.value)}
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] tabular-nums focus:outline-none focus:border-[#141413]"
          />

          {breakdown && !withdrawError ? (
            <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-4 text-xs space-y-2 tabular-nums">
              <div className="flex justify-between text-[#575651]">
                <span>Nominal Cair</span>
                <span>Rp{breakdown.amount.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-[#575651]">
                <span>Biaya Layanan (5%)</span>
                <span>-Rp{breakdown.serviceFee.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-[#575651]">
                <span>Biaya Transfer BI-FAST</span>
                <span>-Rp{breakdown.transferFee.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-[#141413] font-semibold pt-2 border-t border-[#E4E2DC]">
                <span>Dana Bersih Diterima</span>
                <span className="text-emerald-700">
                  Rp{breakdown.netAmount.toLocaleString("id-ID")}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" /> {withdrawError}
            </p>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
