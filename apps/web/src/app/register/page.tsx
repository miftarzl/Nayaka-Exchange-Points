"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"form" | "otp">("form");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengirim OTP");
        return;
      }
      setStep("otp");
    } catch {
      setError("Terjadi kesalahan jaringan");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone,
          password,
          otp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Registrasi gagal");
        return;
      }
      router.push("/dashboard/user");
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
          <Image
            src="/logo.png"
            alt="Nayaka Exchange Logo"
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg object-contain"
          />
          <span className="font-semibold text-sm tracking-tight">
            Nayaka Exchange
          </span>
        </Link>

        <h1 className="text-xl font-semibold tracking-tight">Daftar Akun Baru</h1>
        <p className="text-xs text-[#6B6A65] mt-1">
          {step === "form"
            ? "Gunakan nama lengkap sesuai rekening bank untuk pencairan dana."
            : `Masukkan 6 digit kode OTP yang dikirim ke ${email} (berlaku 5 menit).`}
        </p>

        {step === "form" ? (
          <form onSubmit={handleRequestOtp} className="mt-6 space-y-3.5">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nama Lengkap (Sesuai KTP/Rekening)"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="No. HP (08...)"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 8 karakter)"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm"
            />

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
              {loading ? "Mengirim OTP..." : "Kirim Kode OTP ke Email"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyRegister} className="mt-6 space-y-3.5">
            <input
              type="text"
              required
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="6 Digit Kode OTP"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm font-mono tracking-widest text-center"
            />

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
              {loading ? "Memverifikasi..." : "Verifikasi & Daftar"}
            </button>

            <button
              type="button"
              onClick={() => setStep("form")}
              className="w-full text-xs text-[#6B6A65] hover:text-[#141413] py-1"
            >
              Ubah data / Kirim ulang
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-[#E4E2DC] text-center text-xs text-[#6B6A65]">
          Sudah punya akun?{" "}
          <Link href="/login" className="text-[#141413] font-medium hover:underline">
            Masuk
          </Link>
        </div>
      </div>
    </div>
  );
}
