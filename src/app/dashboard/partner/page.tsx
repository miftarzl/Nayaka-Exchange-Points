import { DashboardShell } from "@/components/DashboardShell";
import { KeyRound, TicketCheck, ArrowUpRight } from "lucide-react";

const SAMPLE_VOUCHERS = [
  { code: "NYK-8H2K-P9LM-3QWX", txId: "TSEL-99102", amount: 50_000, status: "CLAIMED" },
  { code: "NYK-4R7T-V2BN-9YZA", txId: "TSEL-99103", amount: 25_000, status: "ACTIVE" },
  { code: "NYK-6M3P-W8XC-5KJD", txId: "TSEL-99088", amount: 100_000, status: "EXPIRED" },
];

export default function PartnerDashboardPage() {
  return (
    <DashboardShell
      role="PARTNER"
      title="Partner Portal"
      subtitle="Pantau penerbitan voucher, direct transfer poin, dan kredensial API integrasi."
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
          <p className="text-xs font-medium text-[#6B6A65]">Batasan Role PARTNER</p>
          <p className="text-xs text-[#575651] mt-2 leading-relaxed">
            Hanya dapat melihat metrik &amp; voucher milik partner sendiri. Tidak
            dapat mengakses data wallet user lain atau approval withdraw.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 mb-6">
        <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm mb-3">
          <KeyRound className="h-4 w-4 text-sky-700" />
          Integrasi Partner API (HMAC-SHA256 + Idempotency-Key)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
          <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-3.5">
            <span className="text-emerald-700 font-semibold">POST</span>{" "}
            <span className="text-[#141413]">/api/v1/partner/vouchers</span>
            <p className="text-[#6B6A65] mt-1 font-sans">
              Generate kode voucher berbatas waktu
            </p>
          </div>
          <div className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-3.5">
            <span className="text-emerald-700 font-semibold">POST</span>{" "}
            <span className="text-[#141413]">/api/v1/partner/transfers</span>
            <p className="text-[#6B6A65] mt-1 font-sans">
              Direct convert poin ke Nayaka Wallet
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E2DC] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#141413]">
            Riwayat Voucher Terbaru
          </h2>
          <span className="text-xs text-[#6B6A65] flex items-center gap-1">
            Live Sync <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
            <tr>
              <th className="px-6 py-3 font-medium">Kode Voucher</th>
              <th className="px-6 py-3 font-medium">Partner TX ID</th>
              <th className="px-6 py-3 font-medium">Nominal</th>
              <th className="px-6 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E2DC]">
            {SAMPLE_VOUCHERS.map((v) => (
              <tr key={v.code} className="hover:bg-[#FAF9F6]">
                <td className="px-6 py-3.5 font-mono text-[#141413] font-medium">
                  {v.code}
                </td>
                <td className="px-6 py-3.5 text-[#575651]">{v.txId}</td>
                <td className="px-6 py-3.5 text-[#141413] tabular-nums">
                  Rp{v.amount.toLocaleString("id-ID")}
                </td>
                <td className="px-6 py-3.5">
                  <span className="px-2 py-0.5 rounded-md bg-[#F1F0EB] text-[#141413] font-medium">
                    {v.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardShell>
  );
}
