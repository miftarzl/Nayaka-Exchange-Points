import { DashboardShell } from "@/components/DashboardShell";
import { ShieldAlert, Banknote, CheckCircle2 } from "lucide-react";

const PENDING_WITHDRAWALS = [
  {
    id: "WD-1041",
    user: "Budi Santoso",
    bank: "BCA •••• 8821 (Budi Santoso)",
    amount: 100_000,
    net: 92_500,
  },
  {
    id: "WD-1042",
    user: "Siti Rahma",
    bank: "BRI •••• 1190 (Siti Rahma)",
    amount: 250_000,
    net: 235_000,
  },
];

export default function AdminDashboardPage() {
  return (
    <DashboardShell
      role="ADMIN"
      title="Admin Operations"
      subtitle="Verifikasi pencairan dana, kelola partner, dan monitoring/revoke voucher."
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Antrean Withdraw</p>
          <p className="text-2xl font-semibold text-amber-700 mt-1.5 tabular-nums">
            12 Request
          </p>
          <p className="text-xs text-[#8C8A82] mt-2 flex items-center gap-1 tabular-nums">
            <Banknote className="h-3.5 w-3.5" /> Total Rp3.450.000
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Partner Aktif</p>
          <p className="text-2xl font-semibold text-[#141413] mt-1.5 tabular-nums">
            8 Partner
          </p>
          <p className="text-xs text-[#8C8A82] mt-2">Telkomsel, Tokopedia, dll.</p>
        </div>
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Batasan Role ADMIN</p>
          <p className="text-xs text-[#575651] mt-2 leading-relaxed">
            Dapat memproses withdraw, mengelola partner, &amp; revoke voucher.{" "}
            <span className="text-amber-800 font-medium">Tidak dapat</span>{" "}
            membuat/menghapus akun Admin lain.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E2DC] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#141413]">
            Verifikasi Pencairan Dana (Bukti disimpan di Cloudflare R2)
          </h2>
          <span className="text-xs text-amber-800 font-medium flex items-center gap-1">
            <ShieldAlert className="h-3.5 w-3.5" /> Wajib Nama Sesuai
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
            <tr>
              <th className="px-6 py-3 font-medium">ID</th>
              <th className="px-6 py-3 font-medium">User</th>
              <th className="px-6 py-3 font-medium">Rekening Tujuan</th>
              <th className="px-6 py-3 font-medium">Nominal / Bersih</th>
              <th className="px-6 py-3 font-medium">Validasi Nama</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E2DC]">
            {PENDING_WITHDRAWALS.map((w) => (
              <tr key={w.id} className="hover:bg-[#FAF9F6]">
                <td className="px-6 py-3.5 font-mono text-[#141413] font-medium">
                  {w.id}
                </td>
                <td className="px-6 py-3.5 text-[#141413]">{w.user}</td>
                <td className="px-6 py-3.5 text-[#575651]">{w.bank}</td>
                <td className="px-6 py-3.5 text-[#141413] tabular-nums">
                  Rp{w.amount.toLocaleString("id-ID")} →{" "}
                  <span className="text-emerald-700 font-semibold">
                    Rp{w.net.toLocaleString("id-ID")}
                  </span>
                </td>
                <td className="px-6 py-3.5">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Match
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
