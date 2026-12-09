"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Lock } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Login gagal");
        return;
      }
      const role = String(data.user?.role ?? "USER").toLowerCase();
      router.push(`/dashboard/${role}`);
    } catch {
      setError("Terjadi kesalahan jaringan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#141413] flex flex-col justify-center items-center px-6 py-12 antialiased">
      <div className="w-full max-w-sm rounded-xl border border-[#E4E2DC] bg-white p-7">
        <Link href="/" className="flex items-center gap-2.5 mb-6">
          <div className="h-8 w-8 rounded-lg bg-[#141413] flex items-center justify-center">
            <ArrowLeftRight className="h-4 w-4 text-white" />
          </div>
          <span className="font-semibold text-sm tracking-tight">
            Nayaka Exchange
          </span>
        </Link>

        <h1 className="text-xl font-semibold tracking-tight">Masuk ke Akun</h1>
        <p className="text-xs text-[#6B6A65] mt-1">
          Dilindungi rate limit login &amp; sesi terenkripsi.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#575651] mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@nayaka.id"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#575651] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-50 py-2.5 text-sm font-medium text-white transition-colors"
          >
            {loading ? "Memverifikasi..." : "Masuk"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#E4E2DC] flex items-center justify-between text-[11px] text-[#8C8A82]">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3" /> Max 5x gagal / 15 menit
          </span>
          <Link href="/" className="hover:text-[#141413]">
            Kembali ke Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
