"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { KeyRound, TicketCheck, ArrowUpRight, SlidersHorizontal, Copy, Check, Eye, EyeOff, RefreshCw } from "lucide-react";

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

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

function formatDatabaseTimestamp(value: string): string {
  return new Date(value).toLocaleString("id-ID", { timeZone: "UTC" });
}

export default function PartnerDashboardPage() {
  const [previewTab, setPreviewTab] = useState<"vouchers" | "direct">("vouchers");
  const [pointRate, setPointRate] = useState("100");
  const [rateSavedMsg, setRateSavedMsg] = useState<string | null>(null);
  const [vouchersList, setVouchersList] = useState<PartnerVoucher[]>([]);
  const [directList, setDirectList] = useState<PartnerDirectTransfer[]>([]);
  const [partnerName, setPartnerName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [copiedField, setCopiedField] = useState<"key" | "secret" | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshPartnerData = useCallback(async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const [credentialsRes, vouchersRes, transfersRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/partner/credentials`, { credentials: "include" }),
        fetch(`${API_BASE}/api/v1/partner/vouchers`, { credentials: "include" }),
        fetch(`${API_BASE}/api/v1/partner/transfers`, { credentials: "include" }),
      ]);

      if (!credentialsRes.ok || !vouchersRes.ok || !transfersRes.ok) {
        throw new Error("Gagal memuat data partner. Silakan coba lagi.");
      }

      const [credentialsData, vouchersData, transfersData] = await Promise.all([
        credentialsRes.json(),
        vouchersRes.json(),
        transfersRes.json(),
      ]);

      if (credentialsData.partner) {
        setPartnerName(credentialsData.partner.name);
        setApiKey(credentialsData.partner.apiKey);
        setApiSecret(credentialsData.partner.apiSecret);
        setPointRate(String(Number(credentialsData.partner.pointRate)));
      }
      setVouchersList(
        (vouchersData.vouchers ?? []).map((v: {
          code: string;
          partnerTxId: string;
          amount: number;
          status: string;
          claimedByEmail: string | null;
          createdAt: string;
        }) => ({
          code: v.code,
          txId: v.partnerTxId,
          amount: v.amount,
          status: v.status,
          claimedByEmail: v.claimedByEmail,
          createdAt: formatDatabaseTimestamp(v.createdAt),
        }))
      );
      setDirectList(
        (transfersData.transfers ?? []).map((t: {
          id: string;
          partnerTxId: string;
          amount: number;
          customerEmail: string;
          createdAt: string;
        }) => ({
          id: t.id,
          txId: t.partnerTxId,
          amount: t.amount,
          customerEmail: t.customerEmail,
          createdAt: formatDatabaseTimestamp(t.createdAt),
        }))
      );
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Gagal memuat data partner.");
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void refreshPartnerData();
  }, [refreshPartnerData]);

  const numericRate = Math.max(0, Number(pointRate) || 0);

  async function handleSaveRate(e: React.FormEvent) {
    e.preventDefault();
    if (numericRate <= 0) return;
    setRateSavedMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/partner/rate`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ point_rate: numericRate }),
    });
    if (res.ok) {
      setRateSavedMsg(
        `Kurs disimpan: 1 Poin = Rp${numericRate.toLocaleString("id-ID")} (1.000 poin = Rp${(numericRate * 1000).toLocaleString("id-ID")}).`
      );
    } else {
      setRateSavedMsg("Gagal menyimpan kurs ke server.");
    }
  }

  async function copyCredential(field: "key" | "secret", value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1500);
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
            {vouchersList.length}
          </p>
          <p className="text-xs text-sky-700 mt-2 flex items-center gap-1 font-medium">
            <TicketCheck className="h-3.5 w-3.5" />{" "}
            {vouchersList.filter((v) => v.status === "CLAIMED").length} sudah diklaim user
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Volume Direct Transfer</p>
          <p className="text-2xl font-semibold text-emerald-700 mt-1.5 tabular-nums">
            Rp{directList.reduce((sum, t) => sum + Number(t.amount), 0).toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-[#8C8A82] mt-2">{directList.length} transaksi</p>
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
            {partnerName && (
              <p className="text-[11px] font-medium text-[#575651]">
                Partner: <span className="text-[#141413]">{partnerName}</span>
              </p>
            )}

            <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-3.5 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <p className="font-semibold text-[#141413]">API Key</p>
                  <button
                    type="button"
                    onClick={() => copyCredential("key", apiKey)}
                    disabled={!apiKey}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D6D4CC] px-2 py-1 text-[11px] text-[#575651] hover:bg-white disabled:opacity-50"
                  >
                    {copiedField === "key" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedField === "key" ? "Disalin" : "Salin"}
                  </button>
                </div>
                <code className="block break-all rounded-md border border-[#E4E2DC] bg-white px-2.5 py-2 font-mono text-[11px] text-[#141413]">
                  {apiKey || "Memuat API key..."}
                </code>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <p className="font-semibold text-[#141413]">HMAC Secret</p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowSecret((current) => !current)}
                      disabled={!apiSecret}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D6D4CC] px-2 py-1 text-[11px] text-[#575651] hover:bg-white disabled:opacity-50"
                    >
                      {showSecret ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {showSecret ? "Sembunyikan" : "Tampilkan"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyCredential("secret", apiSecret)}
                      disabled={!apiSecret}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D6D4CC] px-2 py-1 text-[11px] text-[#575651] hover:bg-white disabled:opacity-50"
                    >
                      {copiedField === "secret" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedField === "secret" ? "Disalin" : "Salin"}
                    </button>
                  </div>
                </div>
                <code className="block break-all rounded-md border border-[#E4E2DC] bg-white px-2.5 py-2 font-mono text-[11px] text-[#141413]">
                  {apiSecret ? (showSecret ? apiSecret : "••••••••••••••••••••••••••••••••") : "Memuat HMAC secret..."}
                </code>
              </div>
            </div>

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
  "expires_in_minutes": 10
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
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#6B6A65] flex items-center gap-1">
              Live Sync <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
            <button
              type="button"
              onClick={() => void refreshPartnerData()}
              disabled={isLoadingData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D4CC] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#FAF9F6] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingData ? "animate-spin" : ""}`} />
              {isLoadingData ? "Memuat..." : "Muat Ulang"}
            </button>
          </div>
        </div>

        {loadError && (
          <p role="alert" className="border-b border-red-200 bg-red-50 px-6 py-3 text-xs text-red-700">
            {loadError}
          </p>
        )}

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
