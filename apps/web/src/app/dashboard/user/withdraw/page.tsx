"use client";

import { useEffect, useState } from "react";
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
  AlertCircle,
  Landmark,
  Plus,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface BankItem {
  id: string;
  bankCode: string;
  accountNumberMasked: string;
  accountHolderName: string;
}

export default function WithdrawPage() {
  const [balance, setBalance] = useState(0);
  const [banks, setBanks] = useState<BankItem[]>([]);
  const [selectedBankId, setSelectedBankId] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("50000");
  const [submittedMsg, setSubmittedMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [bankCode, setBankCode] = useState("BCA");
  const [accNum, setAccNum] = useState("");
  const [accHolder, setAccHolder] = useState("");
  const [bankMsg, setBankMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function loadWallet() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/wallet/me`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setBalance(Number(data.balance ?? 0));
      const list: BankItem[] = data.bankAccounts ?? [];
      setBanks(list);
      if (list.length > 0 && !selectedBankId) {
        setSelectedBankId(list[0].id);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadWallet();
  }, []);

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

  async function handleAddBank(e: React.FormEvent) {
    e.preventDefault();
    setBankMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/wallet/bank-accounts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        bank_code: bankCode,
        account_number: accNum,
        account_holder_name: accHolder,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setAccNum("");
      setAccHolder("");
      setBankMsg({
        text: `Rekening ${data.bankAccount.bankCode} ${data.bankAccount.accountNumberMasked} berhasil ditambahkan & terverifikasi (nama sesuai akun Nayaka).`,
        ok: true,
      });
      loadWallet();
    } else {
      setBankMsg({ text: data.error ?? "Gagal menambah rekening", ok: false });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!breakdown || withdrawError || !selectedBankId) return;
    setSubmittedMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/wallet/withdraw`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        bank_account_id: selectedBankId,
        amount: breakdown.amount,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setSubmittedMsg({
        text: `Permintaan pencairan Rp${breakdown.amount.toLocaleString("id-ID")} (bersih Rp${breakdown.netAmount.toLocaleString("id-ID")}) berhasil dibuat.`,
        ok: true,
      });
      setToastMsg("Pencairan berhasil diajukan! Invoice telah dikirim ke email Anda.");
      setTimeout(() => setToastMsg(null), 4000);
      loadWallet();
    } else {
      setSubmittedMsg({ text: data.error ?? "Gagal mengajukan pencairan", ok: false });
    }
  }

  return (
    <DashboardShell
      role="USER"
      title="Pencairan Dana ke Bank"
      subtitle="Tarik saldo Nayaka Wallet ke rekening bank terverifikasi atas nama Anda sendiri."
    >
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 rounded-xl bg-[#141413] text-white px-4 py-3 text-xs font-medium shadow-lg border border-emerald-500/40">
          ✓ {toastMsg}
        </div>
      )}
      <div className="mb-6">
        <Link
          href="/dashboard/user"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575651] hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke User Wallet
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-6">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-5"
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
                Pilih Rekening Tujuan
              </label>
              <select
                value={selectedBankId}
                onChange={(e) => setSelectedBankId(e.target.value)}
                required
                className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm"
              >
                <option value="">-- Pilih Rekening --</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bankCode} {b.accountNumberMasked} (a.n. {b.accountHolderName})
                  </option>
                ))}
              </select>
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
              disabled={Boolean(withdrawError) || !selectedBankId}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-40 py-2.5 text-sm font-medium text-white transition-colors"
            >
              <ArrowDownToLine className="h-4 w-4" /> Ajukan Pencairan Dana
            </button>

            {submittedMsg && (
              <p
                className={`text-xs rounded-lg p-3 border ${
                  submittedMsg.ok
                    ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                    : "text-rose-700 bg-rose-50 border-rose-200"
                }`}
              >
                {submittedMsg.text}
              </p>
            )}
          </form>

          <form
            onSubmit={handleAddBank}
            className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
              <Landmark className="h-4 w-4" /> Tambah Rekening Bank (Nama Wajib Sesuai Akun)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                placeholder="Bank (BCA/BRI)"
                className="rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={accNum}
                onChange={(e) => setAccNum(e.target.value)}
                placeholder="Nomor Rekening"
                className="rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={accHolder}
                onChange={(e) => setAccHolder(e.target.value)}
                placeholder="Nama Pemilik"
                className="rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] hover:border-[#141413] px-4 py-2 text-xs font-medium"
            >
              <Plus className="h-3.5 w-3.5" /> Simpan Rekening
            </button>
            {bankMsg && (
              <p
                className={`text-xs rounded-lg p-3 border ${
                  bankMsg.ok
                    ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                    : "text-rose-700 bg-rose-50 border-rose-200"
                }`}
              >
                {bankMsg.text}
              </p>
            )}
          </form>
        </div>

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
