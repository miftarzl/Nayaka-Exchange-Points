"use client";

import { useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { ROLE_PERMISSIONS, type UserRole } from "@/lib/rbac";
import { UserPlus, Shield, FileClock } from "lucide-react";

export default function SuperadminDashboardPage() {
  const [adminEmail, setAdminEmail] = useState("");
  const [adminName, setAdminName] = useState("");
  const [admins, setAdmins] = useState([
    { name: "Andi Ops", email: "andi@nayaka.id", mfa: true },
    { name: "Rina Finance", email: "rina@nayaka.id", mfa: true },
  ]);

  function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!adminEmail || !adminName) return;
    setAdmins((prev) => [
      { name: adminName, email: adminEmail, mfa: false },
      ...prev,
    ]);
    setAdminEmail("");
    setAdminName("");
  }

  return (
    <DashboardShell
      role="SUPERADMIN"
      title="Superadmin Governance"
      subtitle="Buat akun Admin baru, atur batasan hak akses (RBAC), dan pantau Audit Log sensitif."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <form
          onSubmit={handleCreateAdmin}
          className="rounded-xl border border-[#E4E2DC] bg-white p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#141413] font-semibold text-sm">
            <UserPlus className="h-4 w-4 text-rose-700" />
            Buat Akun Admin Baru (Khusus Superadmin)
          </div>
          <input
            type="text"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder="Nama Lengkap Admin"
            className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />
          <input
            type="email"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="email@nayaka.id"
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
            Daftar Admin Aktif
          </div>
          <div className="space-y-2.5">
            {admins.map((a) => (
              <div
                key={a.email}
                className="flex items-center justify-between rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#141413]">{a.name}</p>
                  <p className="text-[#6B6A65]">{a.email}</p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-md font-medium border ${
                    a.mfa
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {a.mfa ? "2FA Aktif" : "Wajib Setup 2FA"}
                </span>
              </div>
            ))}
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
