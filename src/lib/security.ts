import crypto from "node:crypto";

export const MIN_WITHDRAWAL_IDR = 50_000;
export const SERVICE_FEE_RATE = 0.05; // 5% biaya layanan
export const BIFAST_TRANSFER_FEE_IDR = 2_500; // Default biaya BI-FAST

const VOUCHER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Tanpa 0/O/1/I

export function generateVoucherCode(prefix = "NYK"): string {
  const bytes = crypto.randomBytes(12);
  let raw = "";
  for (let i = 0; i < 12; i++) {
    raw += VOUCHER_ALPHABET[bytes[i] % VOUCHER_ALPHABET.length];
  }
  return `${prefix}-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function verifyHmacSignature(params: {
  secret: string;
  timestamp: string;
  rawBody: string;
  signature: string;
  maxAgeSeconds?: number;
}): boolean {
  const { secret, timestamp, rawBody, signature, maxAgeSeconds = 300 } = params;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > maxAgeSeconds) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface WithdrawalBreakdown {
  amount: number;
  serviceFee: number;
  transferFee: number;
  netAmount: number;
}

export function calculateWithdrawalBreakdown(
  amount: number,
  transferFee = BIFAST_TRANSFER_FEE_IDR
): WithdrawalBreakdown {
  if (!Number.isInteger(amount) || amount < MIN_WITHDRAWAL_IDR) {
    throw new Error(
      `Minimal pencairan dana adalah Rp${MIN_WITHDRAWAL_IDR.toLocaleString("id-ID")}`
    );
  }
  const serviceFee = Math.round(amount * SERVICE_FEE_RATE);
  const netAmount = amount - serviceFee - transferFee;
  if (netAmount <= 0) {
    throw new Error("Nominal bersih setelah biaya harus lebih dari Rp0");
  }
  return { amount, serviceFee, transferFee, netAmount };
}

export function isAccountNameMatched(
  userFullName: string,
  bankHolderName: string
): boolean {
  const normalize = (s: string) =>
    s.trim().toLowerCase().replace(/\s+/g, " ");
  return normalize(userFullName) === normalize(bankHolderName);
}
