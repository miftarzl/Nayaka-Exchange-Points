export interface XenditPayoutResult {
  id: string;
  status: string;
}

export async function createXenditPayout(params: {
  referenceId: string;
  bankCode: string;
  accountNumber: string;
  accountHolderName: string;
  amount: number;
}): Promise<XenditPayoutResult> {
  const secretKey = process.env.XENDIT_SECRET_KEY;
  if (!secretKey) {
    throw new Error("XENDIT_SECRET_KEY belum diatur di .env");
  }

  const auth = Buffer.from(`${secretKey}:`).toString("base64");
  const channelCode = `ID_${params.bankCode.toUpperCase()}`;

  const res = await fetch("https://api.xendit.co/v2/payouts", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
      "Idempotency-key": params.referenceId,
    },
    body: JSON.stringify({
      reference_id: params.referenceId,
      channel_code: channelCode,
      channel_properties: {
        account_number: params.accountNumber,
        account_holder_name: params.accountHolderName,
      },
      amount: params.amount,
      currency: "IDR",
      description: `Nayaka Exchange Withdrawal ${params.referenceId}`,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message ?? "Gagal memproses payout Xendit");
  }

  return { id: data.id, status: data.status };
}

export async function verifyBankAccountInquiry(params: {
  bankCode: string;
  accountNumber: string;
  expectedHolderName: string;
}): Promise<{ valid: boolean; reason?: string }> {
  const cleanNum = params.accountNumber.trim();
  if (!/^\d{8,20}$/.test(cleanNum) || /^(\d)\1+$/.test(cleanNum)) {
    return { valid: false, reason: "Format nomor rekening tidak valid." };
  }

  // shortcut: Xendit Test Mode (xnd_development_*) tidak terhubung ke database bank asli;
  // di Production, sambungkan ke endpoint Bank Account Inquiry provider (Xendit/OY!/Flip)
  // untuk mencocokkan nama pemilik rekening langsung dari bank.
  return { valid: true };
}
