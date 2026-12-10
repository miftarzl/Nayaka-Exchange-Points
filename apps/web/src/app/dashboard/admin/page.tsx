"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import {
  ShieldAlert,
  Banknote,
  CheckCircle2,
  XCircle,
  Building2,
  Ticket,
  Plus,
  Users,
  Eye,
} from "lucide-react";

interface WithdrawalItem {
  id: string;
  userName: string;
  bankCode: string;
  accountNumberMasked: string;
  accountHolderName: string;
  amount: number;
  netAmount: number;
  status: string;
}

interface PartnerItem {
  id: string;
  name: string;
  apiKey: string;
  pointRate: string;
  status: "ACTIVE" | "SUSPENDED";
}

interface VoucherItem {
  id: string;
  code: string;
  partnerTxId: string;
  amount: number;
  status: string;
}

interface UserItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: "USER" | "PARTNER" | "ADMIN" | "SUPERADMIN";
  isActive: boolean;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<
    "withdrawals" | "partners" | "vouchers" | "users" | "partner_preview"
  >("withdrawals");
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [partners, setPartners] = useState<PartnerItem[]>([]);
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [usersList, setUsersList] = useState<UserItem[]>([]);
  const [previewPartnerId, setPreviewPartnerId] = useState("");
  const [previewVouchers, setPreviewVouchers] = useState<
    { code: string; partnerTxId: string; customerEmail: string | null; claimedByEmail: string | null; amount: number; status: string; createdAt: string }[]
  >([]);
  const [previewTransfers, setPreviewTransfers] = useState<
    { id: string; partnerTxId: string; customerEmail: string; amount: number; createdAt: string }[]
  >([]);
  const [partnerName, setPartnerName] = useState("");
  const [partnerRate, setPartnerRate] = useState("100");
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPhone, setUPhone] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [uRole, setURole] = useState<"USER" | "PARTNER" | "ADMIN">("USER");
  const [uPartnerId, setUPartnerId] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "USER" | "PARTNER" | "ADMIN" | "SUPERADMIN">("ALL");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadOverview() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/overview`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setWithdrawals(data.withdrawals ?? []);
      setPartners(data.partners ?? []);
      setVouchers(data.vouchers ?? []);

      const usersRes = await fetch(`${API_BASE}/api/v1/admin/users`, {
        credentials: "include",
      });
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUsersList(usersData.users ?? []);
      }
    } catch {
      // ignore if offline
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function handleProcessWithdrawal(id: string, action: "APPROVE" | "REJECT") {
    setStatusMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/admin/withdrawals/${id}/process`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setStatusMsg(`Withdrawal ${id} berhasil di-${action.toLowerCase()}.`);
      loadOverview();
    }
  }

  async function handleCreatePartner(e: React.FormEvent) {
    e.preventDefault();
    if (!partnerName.trim()) return;
    const res = await fetch(`${API_BASE}/api/v1/admin/partners`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        name: partnerName,
        point_rate: Number(partnerRate) || 1,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(
        `Partner "${data.partner.name}" dibuat. API Key: ${data.partner.apiKey} | Secret: ${data.api_secret_once}`
      );
      setPartnerName("");
      loadOverview();
    }
  }

  async function handleTogglePartner(p: PartnerItem) {
    const nextStatus = p.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const res = await fetch(`${API_BASE}/api/v1/admin/partners/${p.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) loadOverview();
  }

  async function handleEditPartner(p: PartnerItem) {
    const newName = window.prompt("Nama Partner baru:", p.name);
    if (!newName) return;
    const newRateStr = window.prompt("Kurs 1 Poin (IDR):", String(Number(p.pointRate)));
    if (!newRateStr) return;
    const res = await fetch(`${API_BASE}/api/v1/admin/partners/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ name: newName, point_rate: Number(newRateStr) || 1 }),
    });
    if (res.ok) {
      setStatusMsg(`Partner "${newName}" berhasil diperbarui.`);
      loadOverview();
    }
  }

  async function handleRotatePartnerKey(p: PartnerItem) {
    const res = await fetch(`${API_BASE}/api/v1/admin/partners/${p.id}/rotate-key`, {
      method: "POST",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(
        `API Key baru untuk ${p.name}: ${data.partner.apiKey} | Secret: ${data.api_secret_once}`
      );
      loadOverview();
    }
  }

  async function handleDeletePartner(p: PartnerItem) {
    const res = await fetch(`${API_BASE}/api/v1/admin/partners/${p.id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      setStatusMsg(`Partner "${p.name}" dinonaktifkan (SUSPENDED).`);
      loadOverview();
    }
  }

  async function handleRevokeVoucher(code: string) {
    const res = await fetch(`${API_BASE}/api/v1/admin/vouchers/${code}/revoke`, {
      method: "POST",
      credentials: "include",
    });
    if (res.ok) {
      setStatusMsg(`Voucher ${code} berhasil di-revoke.`);
      loadOverview();
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/admin/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        full_name: uName,
        email: uEmail,
        phone: uPhone,
        password: uPassword,
        role: uRole,
        partner_id: uRole === "PARTNER" && uPartnerId ? uPartnerId : undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(`Akun ${data.user.role} (${data.user.email}) berhasil dibuat.`);
      setUName("");
      setUEmail("");
      setUPhone("");
      setUPassword("");
      loadOverview();
    } else {
      setStatusMsg(data.error ?? "Gagal membuat user");
    }
  }

  async function handleToggleUserActive(u: UserItem) {
    const res = await fetch(`${API_BASE}/api/v1/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ is_active: !u.isActive }),
    });
    if (res.ok) loadOverview();
  }

  async function handleSelectPreviewPartner(partnerId: string) {
    setPreviewPartnerId(partnerId);
    if (!partnerId) {
      setPreviewVouchers([]);
      setPreviewTransfers([]);
      return;
    }
    const res = await fetch(`${API_BASE}/api/v1/admin/partners/${partnerId}/preview`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      setPreviewVouchers(data.vouchers ?? []);
      setPreviewTransfers(data.transfers ?? []);
    }
  }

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
            {withdrawals.filter((w) => w.status === "PENDING").length} Pending
          </p>
          <p className="text-xs text-[#8C8A82] mt-2 flex items-center gap-1">
            <Banknote className="h-3.5 w-3.5" /> Total {withdrawals.length} data
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B6A65]">Partner Terdaftar</p>
          <p className="text-2xl font-semibold text-[#141413] mt-1.5 tabular-nums">
            {partners.length} Partner
          </p>
          <p className="text-xs text-[#8C8A82] mt-2">
            {partners.filter((p) => p.status === "ACTIVE").length} aktif
          </p>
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

      {statusMsg && (
        <div className="mb-5 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-mono">
          {statusMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-5 border-b border-[#E4E2DC] pb-3">
        {[
          { id: "withdrawals", label: "Pencairan Dana", icon: Banknote },
          { id: "partners", label: "Manajemen Partner", icon: Building2 },
          { id: "vouchers", label: "Monitoring Voucher", icon: Ticket },
          { id: "users", label: "Manajemen User", icon: Users },
          { id: "partner_preview", label: "Preview Data Partner", icon: Eye },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                active
                  ? "bg-[#141413] text-white"
                  : "bg-white border border-[#E4E2DC] text-[#575651] hover:text-[#141413]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "withdrawals" && (
        <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E2DC] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#141413]">
              Verifikasi Pencairan Dana
            </h2>
            <span className="text-xs text-amber-800 font-medium flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5" /> Wajib Nama Sesuai
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
              <tr>
                <th className="px-6 py-3 font-medium">User</th>
                <th className="px-6 py-3 font-medium">Rekening</th>
                <th className="px-6 py-3 font-medium">Nominal / Bersih</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DC]">
              {withdrawals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-[#8C8A82]">
                    Belum ada data pencairan dana.
                  </td>
                </tr>
              ) : (
                withdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-6 py-3.5 text-[#141413] font-medium">{w.userName}</td>
                    <td className="px-6 py-3.5 text-[#575651]">
                      {w.bankCode} {w.accountNumberMasked} ({w.accountHolderName})
                    </td>
                    <td className="px-6 py-3.5 tabular-nums">
                      Rp{w.amount.toLocaleString("id-ID")} →{" "}
                      <span className="text-emerald-700 font-semibold">
                        Rp{w.netAmount.toLocaleString("id-ID")}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">{w.status}</td>
                    <td className="px-6 py-3.5 flex gap-2">
                      {w.status === "PENDING" && (
                        <>
                          <button
                            onClick={() => handleProcessWithdrawal(w.id, "APPROVE")}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Approve
                          </button>
                          <button
                            onClick={() => handleProcessWithdrawal(w.id, "REJECT")}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-700 text-white hover:bg-rose-800"
                          >
                            <XCircle className="h-3 w-3" /> Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "partners" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreatePartner}
            className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-[#141413] flex items-center gap-2">
              <Plus className="h-4 w-4" /> Tambah Partner Baru
            </h2>
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="Nama Partner (misal: Telkomsel)"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm"
            />
            <div>
              <label className="block text-xs font-medium text-[#575651] mb-1">
                Kurs 1 Poin Partner (Rp / IDR)
              </label>
              <input
                type="number"
                min={1}
                value={partnerRate}
                onChange={(e) => setPartnerRate(e.target.value)}
                placeholder="Kurs 1 poin (IDR)"
                className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#141413] text-white py-2 text-xs font-medium hover:bg-[#2C2C2A]"
            >
              Buat Partner &amp; Generate API Key
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#E4E2DC] bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
                <tr>
                  <th className="px-6 py-3 font-medium">Partner</th>
                  <th className="px-6 py-3 font-medium">API Key</th>
                  <th className="px-6 py-3 font-medium">Kurs</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DC]">
                {partners.map((p) => (
                  <tr key={p.id}>
                    <td className="px-6 py-3.5 font-medium text-[#141413]">{p.name}</td>
                    <td className="px-6 py-3.5 font-mono text-[#575651]">{p.apiKey}</td>
                    <td className="px-6 py-3.5 tabular-nums">
                      Rp{Number(p.pointRate).toLocaleString("id-ID")}
                    </td>
                    <td className="px-6 py-3.5">
                      <button
                        onClick={() => handleTogglePartner(p)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                          p.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-rose-50 text-rose-800 border border-rose-200"
                        }`}
                      >
                        {p.status}
                      </button>
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <button
                          onClick={() => handleEditPartner(p)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#FAF9F6] border border-[#D6D4CC] hover:border-[#141413] transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleRotatePartnerKey(p)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#141413] text-white hover:bg-[#2C2C2A] transition-colors"
                        >
                          Rotate API
                        </button>
                        <button
                          onClick={() => handleDeletePartner(p)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "vouchers" && (
        <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
              <tr>
                <th className="px-6 py-3 font-medium">Kode</th>
                <th className="px-6 py-3 font-medium">Partner TX</th>
                <th className="px-6 py-3 font-medium">Nominal</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DC]">
              {vouchers.map((v) => (
                <tr key={v.id}>
                  <td className="px-6 py-3.5 font-mono font-medium">{v.code}</td>
                  <td className="px-6 py-3.5 text-[#575651]">{v.partnerTxId}</td>
                  <td className="px-6 py-3.5 tabular-nums">
                    Rp{v.amount.toLocaleString("id-ID")}
                  </td>
                  <td className="px-6 py-3.5">{v.status}</td>
                  <td className="px-6 py-3.5 flex gap-2">
                    {v.status === "ACTIVE" && (
                      <button
                        onClick={() => handleRevokeVoucher(v.code)}
                        className="px-2.5 py-1 rounded bg-rose-700 text-white hover:bg-rose-800"
                      >
                        Revoke
                      </button>
                    )}
                    {v.status !== "CLAIMED" && (
                      <button
                        onClick={async () => {
                          const res = await fetch(
                            `${API_BASE}/api/v1/admin/vouchers/${v.code}/resend`,
                            { method: "POST", credentials: "include" }
                          );
                          const data = await res.json();
                          if (res.ok) {
                            setStatusMsg(
                              `Kode baru ${data.new_code} dikirim ke email (kode lama ${data.old_code} hangus).`
                            );
                            loadOverview();
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#141413] text-white hover:bg-[#2C2C2A]"
                      >
                        Kirim Ulang
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateUser}
            className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-3.5 h-fit"
          >
            <h2 className="text-sm font-semibold text-[#141413] flex items-center gap-2">
              <Plus className="h-4 w-4" /> Buat Akun Baru
            </h2>
            <select
              value={uRole}
              onChange={(e) => setURole(e.target.value as typeof uRole)}
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3 py-2 text-sm"
            >
              <option value="USER">Customer (USER)</option>
              <option value="PARTNER">Partner (PARTNER)</option>
              <option value="ADMIN">Admin (Khusus Superadmin)</option>
            </select>
            {uRole === "PARTNER" && (
              <select
                value={uPartnerId}
                onChange={(e) => setUPartnerId(e.target.value)}
                required
                className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Perusahaan Partner --</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              required
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              placeholder="Nama Lengkap"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm"
            />
            <input
              type="email"
              required
              value={uEmail}
              onChange={(e) => setUEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={uPhone}
              onChange={(e) => setUPhone(e.target.value)}
              placeholder="No. HP (misal: 08123456789)"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={uPassword}
              onChange={(e) => setUPassword(e.target.value)}
              placeholder="Password (min. 8 karakter)"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#141413] text-white py-2 text-xs font-medium hover:bg-[#2C2C2A]"
            >
              Simpan Akun
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#E4E2DC] bg-white overflow-x-auto">
            <div className="px-6 py-3.5 border-b border-[#E4E2DC] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141413]">
                Daftar Akun ({usersList.filter((u) => roleFilter === "ALL" || u.role === roleFilter).length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(["ALL", "USER", "PARTNER", "ADMIN", "SUPERADMIN"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      roleFilter === r
                        ? "bg-[#141413] text-white"
                        : "bg-[#FAF9F6] border border-[#E4E2DC] text-[#575651] hover:text-[#141413]"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
                <tr>
                  <th className="px-6 py-3 font-medium">Nama</th>
                  <th className="px-6 py-3 font-medium">Email / HP</th>
                  <th className="px-6 py-3 font-medium">Role</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DC]">
                {usersList
                  .filter((u) => roleFilter === "ALL" || u.role === roleFilter)
                  .map((u) => (
                  <tr key={u.id}>
                    <td className="px-6 py-3.5 font-medium text-[#141413]">{u.fullName}</td>
                    <td className="px-6 py-3.5 text-[#575651]">
                      {u.email} • {u.phone}
                    </td>
                    <td className="px-6 py-3.5 font-mono">{u.role}</td>
                    <td className="px-6 py-3.5">
                      <button
                        onClick={() => handleToggleUserActive(u)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                          u.isActive
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-rose-50 text-rose-800 border border-rose-200"
                        }`}
                      >
                        {u.isActive ? "ACTIVE" : "SUSPENDED"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {tab === "partner_preview" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#141413]">
                Preview Data Partner (Troubleshooting)
              </h2>
              <p className="text-xs text-[#6B6A65] mt-0.5">
                Pilih partner untuk melihat riwayat voucher &amp; direct transfer mereka.
              </p>
            </div>
            <select
              value={previewPartnerId}
              onChange={(e) => handleSelectPreviewPartner(e.target.value)}
              className="rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2 text-sm min-w-[240px]"
            >
              <option value="">-- Pilih Partner --</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.status})
                </option>
              ))}
            </select>
          </div>

          {previewPartnerId && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E4E2DC] text-xs font-semibold text-[#141413]">
                  Voucher Partner ({previewVouchers.length})
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Kode</th>
                      <th className="px-4 py-2.5 font-medium">Email</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E2DC]">
                    {previewVouchers.map((v) => (
                      <tr key={v.code}>
                        <td className="px-4 py-2.5 font-mono">{v.code}</td>
                        <td className="px-4 py-2.5 text-[#575651]">
                          {v.claimedByEmail ?? v.customerEmail ?? "—"}
                        </td>
                        <td className="px-4 py-2.5">{v.status}</td>
                        <td className="px-4 py-2.5 text-[#6B6A65] tabular-nums">
                          {new Date(v.createdAt).toLocaleString("id-ID")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-[#E4E2DC] bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E4E2DC] text-xs font-semibold text-[#141413]">
                  Direct Transfer Partner ({previewTransfers.length})
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-[#6B6A65] border-b border-[#E4E2DC]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">TX ID</th>
                      <th className="px-4 py-2.5 font-medium">Email</th>
                      <th className="px-4 py-2.5 font-medium">Nominal</th>
                      <th className="px-4 py-2.5 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E2DC]">
                    {previewTransfers.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5 font-mono">{t.partnerTxId}</td>
                        <td className="px-4 py-2.5 text-[#575651]">{t.customerEmail}</td>
                        <td className="px-4 py-2.5 text-emerald-700 font-semibold tabular-nums">
                          +Rp{t.amount.toLocaleString("id-ID")}
                        </td>
                        <td className="px-4 py-2.5 text-[#6B6A65] tabular-nums">
                          {new Date(t.createdAt).toLocaleString("id-ID")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
