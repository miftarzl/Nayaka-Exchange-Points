"use client";

import { useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/DashboardShell";
import { MIN_WITHDRAWAL_IDR } from "@/lib/security";
import { Ticket, ArrowDownToLine, CheckCircle2, ArrowRight } from "lucide-react";

export default function UserDashboardPage() {
  const [balance, setBalance] = useState(175_000);
  const [voucherCode, setVoucherCode] = useState("");
  const [claimMsg, setClaimMsg] = useState<string | null>(null);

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
          <p className="text-base font-semibold text-[#141413] mt-1.5">
            BCA •••• 8821
          </p>
          <p className="text-xs text-emerald-700 mt-2 flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Nama sesuai akun Nayaka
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

      <form
        onSubmit={handleDemoClaim}
        className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4 max-w-xl"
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
    </DashboardShell>
  );
}
