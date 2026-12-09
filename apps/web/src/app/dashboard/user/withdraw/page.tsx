"use client";

import { useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/DashboardShell";
import {
  calculateWithdrawalBreakdown,
  MIN_WITHDRAWAL_IDR,
  BIFAST_TRANSFER_FEE_IDR,
} from "@/lib/security";
import {
  ArrowLeft,
  ArrowDownToLine,
  CheckCircle2,
  AlertCircle,
  Landmark,
} from "lucide-react";

export default function WithdrawPage() {
  const [balance] = useState(175_000);
  const [withdrawAmount, setWithdrawAmount] = useState("100000");
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!breakdown || withdrawError) return;
    setSubmittedMsg(
      `Permintaan pencairan Rp${breakdown.amount.toLocaleString("id-ID")} (bersih Rp${breakdown.netAmount.toLocaleString("id-ID")}) berhasil dibuat dan menunggu proses BI-FAST.`
    );
  }

  return (
    <DashboardShell
      role="USER"
      title="Pencairan Dana ke Bank"
      subtitle="Tarik saldo Nayaka Wallet ke rekening bank terverifikasi atas nama Anda sendiri."
    >
      <div className="mb-6">
        <Link
          href="/dashboard/user"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575651] hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke User Wallet
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-3 rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#E4E2DC]">
            <div>
              <p className="text-xs text-[#6B6A65]">Saldo Tersedia</p>
              <p className="text-2xl font-semibold text-[#141413] tabular-nums">
                Rp{balance.toLocaleString("id-ID")}
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-md bg-[#FAF9F6] border border-[#E4E2DC] text-[#575651] tabular-nums">
              Min. Rp{MIN_WITHDRAWAL_IDR.toLocaleString("id-ID")}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575651] mb-2">
              Rekening Tujuan (Wajib Nama Sesuai Akun)
            </label>
            <div className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F6] p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Landmark className="h-4 w-4 text-[#575651]" />
                <div>
                  <p className="text-sm font-medium text-[#141413]">
                    Bank Central Asia (BCA) •••• 8821
                  </p>
                  <p className="text-xs text-[#6B6A65]">a.n. Budi Santoso</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Terverifikasi
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575651] mb-2">
              Nominal Pencairan (IDR)
            </label>
            <input
              type="number"
              min={MIN_WITHDRAWAL_IDR}
              step={5000}
              value={withdrawAmount}
              onChange={(e) => {
                setWithdrawAmount(e.target.value);
                setSubmittedMsg(null);
              }}
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] tabular-nums focus:outline-none focus:border-[#141413]"
            />
          </div>

          <button
            type="submit"
            disabled={Boolean(withdrawError)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-40 py-2.5 text-sm font-medium text-white transition-colors"
          >
            <ArrowDownToLine className="h-4 w-4" /> Ajukan Pencairan Dana
          </button>

          {submittedMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              {submittedMsg}
            </p>
          )}
        </form>

        <div className="lg:col-span-2 rounded-xl border border-[#E4E2DC] bg-white p-6 h-fit">
          <h2 className="text-sm font-semibold text-[#141413] mb-4">
            Rincian Biaya Pencairan
          </h2>
          {breakdown && !withdrawError ? (
            <div className="space-y-3 text-xs tabular-nums">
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
              <div className="flex justify-between text-[#141413] font-semibold pt-3 border-t border-[#E4E2DC] text-sm">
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
