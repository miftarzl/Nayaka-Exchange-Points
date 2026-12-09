"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { KeyRound, TicketCheck, ArrowUpRight, SlidersHorizontal } from "lucide-react";

interface PartnerVoucher {
  code: string;
  txId: string;
  amount: number;
  status: string;
  claimedByEmail: string | null;
  createdAt: string;
}

interface PartnerDirectTransfer {
  id: string;
  txId: string;
  amount: number;
  customerEmail: string;
  createdAt: string;
}

const SAMPLE_VOUCHERS: PartnerVoucher[] = [
  { code: "NYK-8H2K-P9LM-3QWX", txId: "TSEL-99102", amount: 50_000, status: "CLAIMED", claimedByEmail: "budi@gmail.com", createdAt: "2026-12-09 14:20" },
  { code: "NYK-4R7T-V2BN-9YZA", txId: "TSEL-99103", amount: 25_000, status: "ACTIVE", claimedByEmail: null, createdAt: "2026-12-09 14:35" },
  { code: "NYK-6M3P-W8XC-5KJD", txId: "TSEL-99088", amount: 100_000, status: "EXPIRED", claimedByEmail: null, createdAt: "2026-12-08 09:10" },
];

const SAMPLE_DIRECT: PartnerDirectTransfer[] = [
  { id: "TX-1", txId: "TSEL-DIR-801", amount: 75_000, customerEmail: "siti@gmail.com", createdAt: "2026-12-09 14:40" },
  { id: "TX-2", txId: "TSEL-DIR-802", amount: 120_000, customerEmail: "andi@gmail.com", createdAt: "2026-12-09 14:52" },
];

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export default function PartnerDashboardPage() {
  const [previewTab, setPreviewTab] = useState<"vouchers" | "direct">("vouchers");
  const [pointRate, setPointRate] = useState("100");
  const [rateSavedMsg, setRateSavedMsg] = useState<string | null>(null);
  const [vouchersList, setVouchersList] = useState<PartnerVoucher[]>(SAMPLE_VOUCHERS);
  const [directList, setDirectList] = useState<PartnerDirectTransfer[]>(SAMPLE_DIRECT);

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/partner/vouchers`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.vouchers?.length) {
          setVouchersList(
            data.vouchers.map((v: { code: string; partnerTxId: string; amount: number; status: string; claimedByEmail: string | null; createdAt: string }) => ({
              code: v.code,
              txId: v.partnerTxId,
              amount: v.amount,
              status: v.status,
              claimedByEmail: v.claimedByEmail,
              createdAt: new Date(v.createdAt).toLocaleString("id-ID"),
            }))
          );
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/v1/partner/transfers`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.transfers?.length) {
          setDirectList(
            data.transfers.map((t: { id: string; partnerTxId: string; amount: number; customerEmail: string; createdAt: string }) => ({
              id: t.id,
              txId: t.partnerTxId,
              amount: t.amount,
              customerEmail: t.customerEmail,
              createdAt: new Date(t.createdAt).toLocaleString("id-ID"),
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const numericRate = Math.max(0, Number(pointRate) || 0);

  function handleSaveRate(e: React.FormEvent) {
    e.preventDefault();
    if (numericRate <= 0) return;
    setRateSavedMsg(
      `Kurs disimpan: 1 Poin = Rp${numericRate.toLocaleString("id-ID")} (1.000 poin = Rp${(numericRate * 1000).toLocaleString("id-ID")}).`
    );
  }

  return (
    <DashboardShell
      role="PARTNER"
      title="Partner Portal"
      subtitle="Atur kurs konversi poin, pantau penerbitan voucher, dan kredensial API integrasi."
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Total Voucher Diterbitkan</p>
          <p className="text-2xl font-semibold text-[#141413] mt-1.5 tabular-nums">
            1.284
          </p>
          <p className="text-xs text-sky-700 mt-2 flex items-center gap-1 font-medium">
            <TicketCheck className="h-3.5 w-3.5" /> 91% sudah diklaim user
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Volume Direct Transfer</p>
          <p className="text-2xl font-semibold text-emerald-700 mt-1.5 tabular-nums">
            Rp84.500.000
          </p>
          <p className="text-xs text-[#8C8A82] mt-2">Bulan berjalan</p>
        </div>
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Kurs Aktif</p>
          <p className="text-2xl font-semibold text-[#141413] mt-1.5 tabular-nums">
            1 Poin = Rp{numericRate.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-[#8C8A82] mt-2 tabular-nums">
            1.000 poin = Rp{(numericRate * 1000).toLocaleString("id-ID")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <form
          onSubmit={handleSaveRate}
          className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm">
            <SlidersHorizontal className="h-4 w-4 text-emerald-700" />
            Pengaturan Kurs Penukaran Poin
          </div>
          <div>
            <label className="block text-xs font-medium text-[#575651] mb-1.5">
              Nilai 1 Poin Partner (dalam Rupiah / IDR)
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={pointRate}
              onChange={(e) => {
                setPointRate(e.target.value);
                setRateSavedMsg(null);
              }}
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] tabular-nums focus:outline-none focus:border-[#141413]"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#141413] hover:bg-[#2C2C2A] py-2.5 text-sm font-medium text-white transition-colors"
          >
            Simpan Kurs Penukaran
          </button>
          {rateSavedMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              {rateSavedMsg}
            </p>
          )}
        </form>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm mb-3">
            <KeyRound className="h-4 w-4 text-sky-700" />
            Integrasi Partner API (HMAC-SHA256 + Idempotency-Key)
          </div>
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-3.5">
              <p className="font-semibold text-[#141413] mb-1.5">
                Header Wajib (Semua Request POST)
              </p>
              <ul className="font-mono text-[11px] text-[#575651] space-y-1">
                <li>• <span className="text-[#141413]">x-api-key</span>: API Key Partner</li>
                <li>• <span className="text-[#141413]">x-timestamp</span>: Unix timestamp (detik)</li>
                <li>• <span className="text-[#141413]">x-signature</span>: HMAC-SHA256(secret, &quot;timestamp.rawBody&quot;)</li>
                <li>• <span className="text-[#141413]">idempotency-key</span>: UUID unik per transaksi</li>
              </ul>
            </div>

            <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-3.5 font-mono">
              <span className="text-emerald-700 font-semibold">POST</span>{" "}
              <span className="text-[#141413]">/api/v1/partner/vouchers</span>
              <p className="text-[#6B6A65] mt-1 font-sans">
                Generate kode voucher &amp; kirim otomatis ke email customer:
              </p>
              <pre className="mt-2 text-[11px] text-[#141413] overflow-x-auto">
{`{
  "partner_tx_id": "TSEL-99102",
  "customer_email": "customer@gmail.com",
  "amount": 50000,
  "expires_in_hours": 24
}`}
              </pre>
            </div>

            <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-3.5 font-mono">
              <span className="text-emerald-700 font-semibold">POST</span>{" "}
              <span className="text-[#141413]">/api/v1/partner/transfers</span>
              <p className="text-[#6B6A65] mt-1 font-sans">
                Direct convert poin ke Nayaka Wallet sesuai kurs aktif:
              </p>
              <pre className="mt-2 text-[11px] text-[#141413] overflow-x-auto">
{`{
  "partner_tx_id": "TSEL-99103",
  "user_identifier": "customer@gmail.com",
  "points": 500
}`}
              </pre>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E2DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPreviewTab("vouchers")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                previewTab === "vouchers"
                  ? "bg-[#141413] text-white"
                  : "bg-[#FAF9F6] text-[#575651] hover:text-[#141413]"
              }`}
            >
              Preview Voucher
            </button>
            <button
              onClick={() => setPreviewTab("direct")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                previewTab === "direct"
                  ? "bg-[#141413] text-white"
                  : "bg-[#FAF9F6] text-[#575651] hover:text-[#141413]"
              }`}
            >
              Preview Direct Transfer
            </button>
          </div>
          <span className="text-xs text-[#6B6A65] flex items-center gap-1">
            Live Sync <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>

        {previewTab === "vouchers" ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
              <tr>
                <th className="px-6 py-3 font-medium">Kode Voucher</th>
                <th className="px-6 py-3 font-medium">Partner TX ID</th>
                <th className="px-6 py-3 font-medium">Nominal</th>
                <th className="px-6 py-3 font-medium">Email Customer (Claim)</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Timestamp</th>
                <th className="px-6 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DC]">
              {vouchersList.map((v) => (
                <tr key={v.code} className="hover:bg-[#FAF9F6]">
                  <td className="px-6 py-3.5 font-mono text-[#141413] font-medium">
                    {v.code}
                  </td>
                  <td className="px-6 py-3.5 text-[#575651]">{v.txId}</td>
                  <td className="px-6 py-3.5 text-[#141413] tabular-nums">
                    Rp{v.amount.toLocaleString("id-ID")}
                  </td>
                  <td className="px-6 py-3.5 text-[#575651]">
                    {v.claimedByEmail ?? "—"}
                  </td>
                  <td className="px-6 py-3.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#F1F0EB] text-[#141413] font-medium">
                      {v.status}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-[#6B6A65] tabular-nums">
                    {v.createdAt}
                  </td>
                  <td className="px-6 py-3.5">
                    {v.status !== "CLAIMED" && (
                      <button
                        onClick={async () => {
                          const res = await fetch(
                            `${API_BASE}/api/v1/partner/vouchers/${v.code}/resend`,
                            { method: "POST", credentials: "include" }
                          );
                          const data = await res.json();
                          if (res.ok) {
                            setRateSavedMsg(
                              `Kode baru ${data.new_code} dikirim ke email (kode lama ${data.old_code} hangus).`
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#141413] text-white hover:bg-[#2C2C2A] text-[11px]"
                      >
                        Kirim Ulang
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
              <tr>
                <th className="px-6 py-3 font-medium">Partner TX ID</th>
                <th className="px-6 py-3 font-medium">Email Customer</th>
                <th className="px-6 py-3 font-medium">Nominal Diterima</th>
                <th className="px-6 py-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DC]">
              {directList.map((t) => (
                <tr key={t.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-6 py-3.5 font-mono text-[#141413] font-medium">
                    {t.txId}
                  </td>
                  <td className="px-6 py-3.5 text-[#575651]">{t.customerEmail}</td>
                  <td className="px-6 py-3.5 text-emerald-700 font-semibold tabular-nums">
                    +Rp{t.amount.toLocaleString("id-ID")}
                  </td>
                  <td className="px-6 py-3.5 text-[#6B6A65] tabular-nums">
                    {t.createdAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </DashboardShell>
  );
}
