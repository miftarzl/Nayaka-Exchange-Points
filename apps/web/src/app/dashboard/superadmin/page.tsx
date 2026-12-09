"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { ROLE_PERMISSIONS, type UserRole } from "@/lib/rbac";
import { UserPlus, Shield, FileClock } from "lucide-react";

interface AdminItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  twoFactorEnabled: boolean;
  isActive: boolean;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export default function SuperadminDashboardPage() {
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [admins, setAdmins] = useState<AdminItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadAdmins() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/superadmin/admins`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setAdmins(data.admins ?? []);
    } catch {
      // ignore if offline
    }
  }

  useEffect(() => {
    loadAdmins();
  }, []);

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch(`${API_BASE}/api/v1/superadmin/admins`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        full_name: adminName,
        email: adminEmail,
        phone: adminPhone,
        password: adminPassword,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(`Admin ${data.admin.email} berhasil dibuat.`);
      setAdminName("");
      setAdminEmail("");
      setAdminPhone("");
      setAdminPassword("");
      loadAdmins();
    } else {
      setStatusMsg(data.error ?? "Gagal membuat akun Admin");
    }
  }

  async function handleToggleAdmin(a: AdminItem) {
    const res = await fetch(`${API_BASE}/api/v1/superadmin/admins/${a.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ is_active: !a.isActive }),
    });
    if (res.ok) loadAdmins();
  }

  return (
    <DashboardShell
      role="SUPERADMIN"
      title="Superadmin Governance"
      subtitle="CRUD akun Admin, atur batasan hak akses (RBAC), dan pantau Audit Log sensitif."
    >
      {statusMsg && (
        <div className="mb-5 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <form
          onSubmit={handleCreateAdmin}
          className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-3.5"
        >
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm">
            <UserPlus className="h-4 w-4 text-rose-700" />
            Buat Akun Admin Baru (Khusus Superadmin)
          </div>
          <input
            type="text"
            required
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder="Nama Lengkap Admin"
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />
          <input
            type="email"
            required
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="email@nayaka.id"
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />
          <input
            type="text"
            required
            value={adminPhone}
            onChange={(e) => setAdminPhone(e.target.value)}
            placeholder="No. HP (misal: 08123456789)"
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />
          <input
            type="password"
            required
            minLength={8}
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="Password (min. 8 karakter)"
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#141413] hover:bg-[#2C2C2A] py-2.5 text-sm font-medium text-white transition-colors"
          >
            Tambah Akun Admin
          </button>
        </form>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm mb-4">
            <Shield className="h-4 w-4 text-emerald-700" />
            Daftar Akun Admin ({admins.length})
          </div>
          <div className="space-y-2.5">
            {admins.length === 0 ? (
              <p className="text-xs text-[#8C8A82]">Belum ada akun Admin.</p>
            ) : (
              admins.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#141413]">{a.fullName}</p>
                    <p className="text-[#6B6A65]">
                      {a.email} • {a.phone}
                    </p>
                  </div>
                  <button
                    onClick={() => handleToggleAdmin(a)}
                    className={`px-2.5 py-1 rounded-md font-medium border ${
                      a.isActive
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-rose-50 text-rose-800 border-rose-200"
                    }`}
                  >
                    {a.isActive ? "ACTIVE" : "SUSPENDED"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
        <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm mb-4">
          <FileClock className="h-4 w-4 text-amber-700" />
          Matriks Batasan Hak Akses (RBAC)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {(Object.keys(ROLE_PERMISSIONS) as UserRole[]).map((r) => (
            <div
              key={r}
              className="rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] p-4"
            >
              <p className="text-xs font-semibold text-[#141413] mb-2">{r}</p>
              <ul className="space-y-1 text-[11px] text-[#575651] font-mono">
                {ROLE_PERMISSIONS[r].map((perm) => (
                  <li key={perm}>• {perm}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
