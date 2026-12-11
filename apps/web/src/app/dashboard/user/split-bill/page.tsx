"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Camera,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
} from "lucide-react";
import { DashboardShell } from "@/components/DashboardShell";
import { parseReceiptText } from "@/lib/receipt-ocr";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface Person {
  id: string;
  fullName: string;
}

interface VerifiedFriend extends Person {
  email: string;
}

interface DraftItem {
  id: number;
  name: string;
  amount: number | "";
  consumerIds: string[];
  unitNumber?: number;
  unitCount?: number;
}

interface SharePreview {
  userId: string;
  fullName: string;
  itemSubtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
}

interface SplitBillPreview {
  subtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
  shares: SharePreview[];
}

interface ReceivedRequest {
  memberId: string;
  billId: string;
  title: string;
  subtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
  billStatus: "OPEN" | "SETTLED";
  payerFullName: string;
  amount: number;
  status: "PENDING" | "PAID" | "DECLINED";
  createdAt: string;
}

interface SentBill {
  id: string;
  title: string;
  subtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
  status: "OPEN" | "SETTLED";
  createdAt: string;
  members: Array<{
    id: string;
    fullName: string;
    amount: number;
    status: "PENDING" | "PAID" | "DECLINED";
  }>;
}

interface DashboardData {
  user: Person;
  sent: SentBill[];
  received: ReceivedRequest[];
}

interface BillPayload {
  title: string;
  items: Array<{
    name: string;
    amount: number;
    consumerIds: string[];
  }>;
  taxAmount: number;
  serviceAmount: number;
  members: Array<{ userId: string; email: string }>;
}

function formatIDR(amount: number): string {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

function getErrorMessage(body: unknown, fallback: string): string {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return fallback;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}/api/v1/split-bills${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(getErrorMessage(result, "Permintaan gagal diproses."));
  }
  return result as T;
}

function statusLabel(status: "PENDING" | "PAID" | "DECLINED" | "OPEN" | "SETTLED") {
  return {
    PENDING: "Menunggu persetujuan",
    PAID: "Dibayar",
    DECLINED: "Ditolak",
    OPEN: "Menunggu pembayaran",
    SETTLED: "Selesai",
  }[status];
}

export default function SplitBillPage() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [friends, setFriends] = useState<VerifiedFriend[]>([]);
  const [friendEmail, setFriendEmail] = useState("");
  const [friendError, setFriendError] = useState<string | null>(null);
  const [verifyingFriend, setVerifyingFriend] = useState(false);
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<DraftItem[]>([
    { id: 1, name: "", amount: "", consumerIds: [] },
  ]);
  const [taxAmount, setTaxAmount] = useState<number | "">(0);
  const [serviceAmount, setServiceAmount] = useState<number | "">(0);
  const [preview, setPreview] = useState<SplitBillPreview | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [createMessage, setCreateMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [respondingTo, setRespondingTo] = useState<string | null>(null);
  const [responseMessage, setResponseMessage] = useState<string | null>(null);
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);
  const [ocrText, setOcrText] = useState("");
  const [ocrProgress, setOcrProgress] = useState<string | null>(null);
  const nextItemId = useRef(2);
  const draftVersion = useRef(0);
  const receiptInput = useRef<HTMLInputElement>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/v1/split-bills`, {
        credentials: "include",
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getErrorMessage(result, "Gagal memuat data split bill."));
      }
      const data = result as DashboardData;
      setDashboard(data);
      setItems((current) =>
        current.map((item) =>
          item.consumerIds.length > 0
            ? item
            : { ...item, consumerIds: [data.user.id] }
        )
      );
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "Gagal memuat data split bill."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // The authenticated dashboard request updates state only after its network response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDashboard();
  }, [loadDashboard]);

  function invalidatePreview() {
    draftVersion.current += 1;
    setPreview(null);
    setIdempotencyKey(null);
    setFormError(null);
    setCreateMessage(null);
  }

  async function handleVerifyFriend() {
    setFriendError(null);
    const email = friendEmail.trim().toLowerCase();
    if (!email) {
      setFriendError("Masukkan email akun teman.");
      return;
    }
    if (friends.some((friend) => friend.email === email)) {
      setFriendError("Teman ini sudah ditambahkan ke tagihan.");
      return;
    }

    setVerifyingFriend(true);
    try {
      const result = await postJson<{ user: Person }>("/lookup", { email });
      if (result.user.id === dashboard?.user.id) {
        setFriendError("Email tersebut adalah akun Anda sendiri.");
        return;
      }
      setFriends((current) => [...current, { ...result.user, email }]);
      setFriendEmail("");
      invalidatePreview();
    } catch (error) {
      setFriendError(
        error instanceof Error ? error.message : "Gagal memverifikasi akun teman."
      );
    } finally {
      setVerifyingFriend(false);
    }
  }

  function removeFriend(userId: string) {
    setFriends((current) => current.filter((friend) => friend.id !== userId));
    setItems((current) =>
      current.map((item) => ({
        ...item,
        consumerIds: item.consumerIds.filter((id) => id !== userId),
      }))
    );
    invalidatePreview();
  }

  function updateItem(itemId: number, patch: Partial<DraftItem>) {
    setItems((current) =>
      current.map((item) => (item.id === itemId ? { ...item, ...patch } : item))
    );
    invalidatePreview();
  }

  function addItem() {
    setItems((current) => [
      ...current,
      {
        id: nextItemId.current++,
        name: "",
        amount: "",
        consumerIds: dashboard ? [dashboard.user.id] : [],
      },
    ]);
    invalidatePreview();
  }

  function removeItem(itemId: number) {
    setItems((current) => current.filter((item) => item.id !== itemId));
    invalidatePreview();
  }

  function toggleConsumer(item: DraftItem, userId: string) {
    const consumerIds = item.consumerIds.includes(userId)
      ? item.consumerIds.filter((id) => id !== userId)
      : [...item.consumerIds, userId];
    updateItem(item.id, { consumerIds });
  }

  async function handleReceiptPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setOcrMessage(null);
    setOcrText("");
    setOcrProgress(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setOcrMessage("Pilih foto struk berformat JPG, PNG, atau WEBP.");
      input.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setOcrMessage("Ukuran gambar maksimal 10 MB.");
      input.value = "";
      return;
    }

    setOcrProgress("Membaca struk dengan PaddleOCR...");
    try {
      const body = new FormData();
      body.append("image", file);
      const response = await fetch(
        `${API_BASE}/api/v1/split-bills/receipt-ocr`,
        {
          method: "POST",
          credentials: "include",
          body,
        }
      );
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getErrorMessage(result, "PaddleOCR gagal membaca struk."));
      }
      if (
        typeof result !== "object" ||
        result === null ||
        !("text" in result) ||
        typeof result.text !== "string"
      ) {
        throw new Error("Respons PaddleOCR tidak valid.");
      }

      const text = result.text;
      setOcrText(text);
      if (!text.trim()) {
        setOcrMessage("Teks struk tidak ditemukan. Silakan isi item secara manual.");
        return;
      }

      const parsed = parseReceiptText(text);
      const defaultConsumerIds = dashboard ? [dashboard.user.id] : [];
      setItems(
        parsed.items.map((item) => ({
          ...item,
          id: nextItemId.current++,
          consumerIds: defaultConsumerIds,
        }))
      );
      setTaxAmount(parsed.taxAmount);
      setServiceAmount(parsed.serviceAmount);
      invalidatePreview();
      setOcrMessage(
        parsed.warnings.length > 0
          ? parsed.warnings.join(" ")
          : "Scan selesai. Periksa dan koreksi item sebelum mengirim."
      );
    } catch (error) {
      setOcrMessage(
        error instanceof Error
          ? `OCR gagal: ${error.message}. Anda tetap bisa mengisi tagihan manual.`
          : "OCR gagal. Anda tetap bisa mengisi tagihan manual."
      );
    } finally {
      setOcrProgress(null);
      input.value = "";
    }
  }

  function buildPayload(): BillPayload | null {
    if (!dashboard) {
      setFormError("Data akun belum siap.");
      return null;
    }
    if (!title.trim()) {
      setFormError("Masukkan nama tagihan atau tempat belanja.");
      return null;
    }
    if (friends.length === 0) {
      setFormError("Verifikasi dan tambahkan minimal satu teman.");
      return null;
    }
    if (items.length === 0) {
      setFormError("Tambahkan minimal satu item tagihan.");
      return null;
    }
    const incompleteItem = items.find(
      (item) =>
        !item.name.trim() ||
        !Number.isSafeInteger(Number(item.amount)) ||
        Number(item.amount) <= 0
    );
    if (incompleteItem) {
      setFormError("Lengkapi nama dan nominal untuk setiap item.");
      return null;
    }
    const unassignedItem = items.find((item) => item.consumerIds.length === 0);
    if (unassignedItem) {
      setFormError(
        `Pilih minimal satu peserta untuk item "${unassignedItem.name.trim()}".`
      );
      return null;
    }
    if (
      !Number.isSafeInteger(Number(taxAmount)) ||
      Number(taxAmount) < 0 ||
      !Number.isSafeInteger(Number(serviceAmount)) ||
      Number(serviceAmount) < 0
    ) {
      setFormError("Nominal pajak dan service harus berupa angka bulat.");
      return null;
    }

    return {
      title: title.trim(),
      items: items.map((item) => ({
        name: item.name.trim(),
        amount: Number(item.amount),
        consumerIds: item.consumerIds,
      })),
      taxAmount: Number(taxAmount),
      serviceAmount: Number(serviceAmount),
      members: friends.map(({ id, email }) => ({ userId: id, email })),
    };
  }

  async function handlePreview() {
    setFormError(null);
    setCreateMessage(null);
    const payload = buildPayload();
    if (!payload) return;

    const version = draftVersion.current;
    setSubmitting(true);
    try {
      const result = await postJson<SplitBillPreview>("/preview", payload);
      if (version !== draftVersion.current) return;
      setPreview(result);
      setIdempotencyKey(crypto.randomUUID());
    } catch (error) {
      if (version === draftVersion.current) {
        setFormError(
          error instanceof Error ? error.message : "Gagal menghitung split bill."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreate() {
    const payload = buildPayload();
    if (!payload) return;
    if (!preview || !idempotencyKey) {
      setFormError("Hitung dan periksa pembagian sebelum mengirim.");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await postJson<{ bill: { id: string } }>("/", {
        ...payload,
        idempotencyKey,
      });
      setCreateMessage("Request split bill sudah dikirim ke teman.");
      setTitle("");
      setFriends([]);
      setItems([
        {
          id: nextItemId.current++,
          name: "",
          amount: "",
          consumerIds: [dashboard?.user.id ?? ""].filter(Boolean),
        },
      ]);
      setTaxAmount(0);
      setServiceAmount(0);
      setPreview(null);
      setIdempotencyKey(null);
      await loadDashboard();
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Gagal mengirim request split bill."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResponse(
    memberId: string,
    decision: "accept" | "decline"
  ) {
    setRespondingTo(memberId);
    setResponseMessage(null);
    try {
      const result = await postJson<{ transferredAmount?: number }>(
        `/members/${memberId}/respond`,
        { decision }
      );
      setResponseMessage(
        decision === "accept" && result.transferredAmount !== undefined
          ? `Persetujuan berhasil. ${formatIDR(result.transferredAmount)} sudah ditransfer ke pembuat tagihan.`
          : "Request split bill ditolak."
      );
      await loadDashboard();
    } catch (error) {
      setResponseMessage(
        error instanceof Error ? error.message : "Gagal memproses request."
      );
    } finally {
      setRespondingTo(null);
    }
  }

  const participants: Person[] = dashboard
    ? [dashboard.user, ...friends]
    : friends;
  const formBusy = submitting || ocrProgress !== null;

  return (
    <DashboardShell
      role="USER"
      title="Split Bill"
      subtitle="Bagi tagihan dengan teman dan transfer bagian mereka ke pembayar."
    >
      {pageError && (
        <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p>{pageError}</p>
          <button
            type="button"
            onClick={() => {
              setPageError(null);
              void loadDashboard();
            }}
            className="mt-2 font-semibold underline"
          >
            Coba lagi
          </button>
        </div>
      )}

      {responseMessage && (
        <p className="mb-5 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-800">
          {responseMessage}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-[#E4E2DC] bg-white p-5 md:p-6">
          <div className="mb-5 flex items-center gap-2 font-semibold text-[#141413]">
            <Receipt className="h-5 w-5 text-emerald-700" />
            Buat Split Bill
          </div>

          <label className="mb-1.5 block text-xs font-medium text-[#575651]">
            Nama tagihan / tempat
          </label>
          <input
            value={title}
            disabled={formBusy}
            onChange={(event) => {
              setTitle(event.target.value);
              invalidatePreview();
            }}
            maxLength={120}
            placeholder="Contoh: Makan malam"
            className="mb-4 w-full rounded-lg border border-[#D6D4CC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#141413] focus:outline-none"
          />

          <div className="mb-4 rounded-lg border border-dashed border-[#D6D4CC] bg-[#FAF9F6] p-4">
            <label className="flex cursor-pointer items-center justify-center gap-2 text-sm font-medium text-[#141413]">
              <Camera className="h-4 w-4" />
              Scan foto struk dengan OCR
              <input
                ref={receiptInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleReceiptPhoto}
                disabled={formBusy}
                className="sr-only"
              />
            </label>
            <p className="mt-1 text-center text-[11px] text-[#6B6A65]">
              Foto diproses oleh server PaddleOCR aplikasi, bukan vendor OCR.
            </p>
            {ocrProgress && (
              <p className="mt-2 text-center text-xs text-[#575651]" aria-live="polite">
                {ocrProgress}
              </p>
            )}
            {ocrMessage && (
              <p className="mt-2 text-center text-xs text-[#575651]" aria-live="polite">
                {ocrMessage}
              </p>
            )}
            {ocrText && (
              <details className="mt-3 text-xs text-[#575651]">
                <summary className="cursor-pointer font-medium">
                  Tampilkan teks hasil OCR
                </summary>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-white p-2">
                  {ocrText}
                </pre>
              </details>
            )}
          </div>

          <div className="mb-5 rounded-lg border border-[#E4E2DC] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Item tagihan</h2>
              <button
                type="button"
                onClick={addItem}
                disabled={formBusy}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Tambah item
              </button>
            </div>
            <div className="space-y-4">
              {items.map((item) => (
                <div key={item.id} className="rounded-lg bg-[#FAF9F6] p-3">
                  {item.unitCount && item.unitCount > 1 && (
                    <p className="mb-2 text-[11px] font-medium text-[#6B6A65]">
                      Unit {item.unitNumber} dari {item.unitCount} — pilih siapa
                      yang mendapat unit ini.
                    </p>
                  )}
                  <div className="grid grid-cols-[1fr_130px_auto] gap-2">
                    <input
                      value={item.name}
                      disabled={formBusy}
                      onChange={(event) =>
                        updateItem(item.id, { name: event.target.value })
                      }
                      maxLength={100}
                      placeholder="Nama item"
                      aria-label="Nama item"
                      className="min-w-0 rounded-md border border-[#D6D4CC] bg-white px-2.5 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={item.amount}
                      disabled={formBusy}
                      onChange={(event) =>
                        updateItem(item.id, {
                          amount:
                            event.target.value === ""
                              ? ""
                              : Number(event.target.value),
                        })
                      }
                      placeholder="Nominal Rp"
                      aria-label="Nominal item dalam rupiah"
                      className="w-full rounded-md border border-[#D6D4CC] bg-white px-2.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={formBusy || items.length === 1}
                      aria-label="Hapus item"
                      className="rounded-md p-2 text-[#8C8A82] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mb-1.5 mt-3 text-[11px] font-medium text-[#6B6A65]">
                    Siapa yang ikut item ini?
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {participants.map((person) => (
                      <label
                        key={person.id}
                        className="inline-flex items-center gap-1.5 text-xs text-[#575651]"
                      >
                        <input
                          type="checkbox"
                          checked={item.consumerIds.includes(person.id)}
                          disabled={formBusy}
                          onChange={() => toggleConsumer(item, person.id)}
                          className="accent-emerald-700"
                        />
                        {person.id === dashboard?.user.id
                          ? `${person.fullName} (Anda)`
                          : person.fullName}
                      </label>
                    ))}
                    {participants.length === 0 && (
                      <span className="text-xs text-[#8C8A82]">
                        Memuat akun peserta...
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#575651]">
              Pajak (Rp)
              <input
                type="number"
                min={0}
                step={1}
                value={taxAmount}
                disabled={formBusy}
                onChange={(event) => {
                  setTaxAmount(
                    event.target.value === "" ? "" : Number(event.target.value)
                  );
                  invalidatePreview();
                }}
                className="mt-1.5 w-full rounded-lg border border-[#D6D4CC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#575651]">
              Service (Rp)
              <input
                type="number"
                min={0}
                step={1}
                value={serviceAmount}
                disabled={formBusy}
                onChange={(event) => {
                  setServiceAmount(
                    event.target.value === "" ? "" : Number(event.target.value)
                  );
                  invalidatePreview();
                }}
                className="mt-1.5 w-full rounded-lg border border-[#D6D4CC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <div className="mb-5 rounded-lg border border-[#E4E2DC] p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <UserPlus className="h-4 w-4 text-emerald-700" />
              Undang teman dengan email
            </div>
            <div className="flex gap-2">
              <input
                type="email"
                value={friendEmail}
                disabled={formBusy}
                onChange={(event) => setFriendEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleVerifyFriend();
                  }
                }}
                placeholder="email teman"
                className="min-w-0 flex-1 rounded-lg border border-[#D6D4CC] bg-[#FAF9F6] px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => void handleVerifyFriend()}
                disabled={formBusy || verifyingFriend || !dashboard}
                className="rounded-lg bg-[#141413] px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
              >
                {verifyingFriend ? "Memeriksa..." : "Verifikasi"}
              </button>
            </div>
            {friendError && (
              <p className="mt-2 text-xs text-rose-700" role="alert">
                {friendError}
              </p>
            )}
            {friends.length > 0 && (
              <ul className="mt-3 space-y-2">
                {friends.map((friend) => (
                  <li
                    key={friend.id}
                    className="flex items-center justify-between rounded-md bg-emerald-50 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 text-emerald-900">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {friend.fullName} <span className="text-emerald-700">({friend.email})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFriend(friend.id)}
                      disabled={formBusy}
                      className="font-medium text-rose-700 hover:underline"
                    >
                      Hapus
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {formError && (
            <p className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">
              {formError}
            </p>
          )}
          {createMessage && (
            <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800" role="status">
              {createMessage}
            </p>
          )}
          <button
            type="button"
            onClick={() => void handlePreview()}
            disabled={formBusy || loading || verifyingFriend || !dashboard}
            className="w-full rounded-lg bg-[#141413] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2C2C2A] disabled:opacity-50"
          >
            {submitting ? "Memproses..." : "Hitung dan tinjau pembagian"}
          </button>

          {preview && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <h3 className="text-sm font-semibold text-emerald-950">
                Rincian pembagian
              </h3>
              <div className="mt-2 space-y-1 text-xs text-emerald-950">
                <p className="flex justify-between">
                  <span>Subtotal item</span>
                  <span>{formatIDR(preview.subtotal)}</span>
                </p>
                <p className="flex justify-between">
                  <span>Pajak</span>
                  <span>{formatIDR(preview.taxAmount)}</span>
                </p>
                <p className="flex justify-between">
                  <span>Service</span>
                  <span>{formatIDR(preview.serviceAmount)}</span>
                </p>
                <p className="flex justify-between border-t border-emerald-200 pt-2 font-semibold">
                  <span>Total bill</span>
                  <span>{formatIDR(preview.totalAmount)}</span>
                </p>
              </div>
              <ul className="mt-3 divide-y divide-emerald-200">
                {preview.shares.map((share) => (
                  <li
                    key={share.userId}
                    className="flex items-center justify-between py-2 text-xs text-emerald-950"
                  >
                    <span>
                      {share.fullName}
                      {share.userId === dashboard?.user.id
                        ? " (Anda, tidak ditagih)"
                        : ""}
                    </span>
                    <span className="font-semibold">{formatIDR(share.totalAmount)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-emerald-800">
                Pajak dan service dibagi proporsional sesuai subtotal item tiap orang.
                Bagian Anda tidak diminta dari wallet teman.
              </p>
              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={formBusy}
                className="mt-4 w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {submitting ? "Mengirim request..." : "Kirim request ke teman"}
              </button>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border border-[#E4E2DC] bg-white p-5 md:p-6">
            <h2 className="mb-4 text-sm font-semibold text-[#141413]">
              Request masuk
            </h2>
            {loading ? (
              <p className="text-xs text-[#6B6A65]">Memuat request...</p>
            ) : !dashboard || dashboard.received.length === 0 ? (
              <p className="text-xs text-[#8C8A82]">Belum ada request split bill.</p>
            ) : (
              <ul className="space-y-3">
                {dashboard.received.map((request) => (
                  <li
                    key={request.memberId}
                    className="rounded-lg border border-[#E4E2DC] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{request.title}</p>
                        <p className="mt-1 text-xs text-[#6B6A65]">
                          Dari {request.payerFullName}
                        </p>
                      </div>
                      <span className="rounded-md bg-[#FAF9F6] px-2 py-1 text-[11px] text-[#575651]">
                        {statusLabel(request.status)}
                      </span>
                    </div>
                    <p className="mt-3 text-lg font-semibold">
                      {formatIDR(request.amount)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#6B6A65]">
                      Pajak dan service sudah termasuk sesuai item yang dibagikan.
                    </p>
                    {request.status === "PENDING" && (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleResponse(request.memberId, "accept")
                          }
                          disabled={respondingTo !== null}
                          className="flex-1 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
                        >
                          {respondingTo === request.memberId
                            ? "Memproses..."
                            : "Setujui & bayar"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleResponse(request.memberId, "decline")
                          }
                          disabled={respondingTo !== null}
                          className="rounded-lg border border-[#D6D4CC] px-3 py-2 text-xs font-medium hover:bg-[#FAF9F6] disabled:opacity-50"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-[#E4E2DC] bg-white p-5 md:p-6">
            <h2 className="mb-4 text-sm font-semibold text-[#141413]">
              Tagihan yang Anda buat
            </h2>
            {loading ? (
              <p className="text-xs text-[#6B6A65]">Memuat tagihan...</p>
            ) : !dashboard || dashboard.sent.length === 0 ? (
              <p className="text-xs text-[#8C8A82]">Belum ada tagihan yang dibuat.</p>
            ) : (
              <ul className="space-y-3">
                {dashboard.sent.map((bill) => (
                  <li
                    key={bill.id}
                    className="rounded-lg border border-[#E4E2DC] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{bill.title}</p>
                        <p className="mt-1 text-xs text-[#6B6A65]">
                          Total awal {formatIDR(bill.totalAmount)}
                        </p>
                      </div>
                      <span className="rounded-md bg-[#FAF9F6] px-2 py-1 text-[11px] text-[#575651]">
                        {statusLabel(bill.status)}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1 border-t border-[#E4E2DC] pt-3">
                      {bill.members.map((member) => (
                        <li
                          key={member.id}
                          className="flex justify-between gap-2 text-xs"
                        >
                          <span>
                            {member.fullName} · {statusLabel(member.status)}
                          </span>
                          <span className="font-medium">{formatIDR(member.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </DashboardShell>
  );
}
