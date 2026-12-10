import nodemailer from "nodemailer";

const mailPort = Number(process.env.MAIL_PORT ?? 465);

const transporter = nodemailer.createTransport({
  host: process.env.MAIL_HOST ?? "smtp.gmail.com",
  port: mailPort,
  secure: mailPort === 465,
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
  },
});

export async function sendVoucherEmail(
  to: string,
  code: string,
  amount: number,
  expiresAt: Date
): Promise<void> {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    console.log(
      `[EMAIL-DEV] Kirim kode voucher ${code} (Rp${amount.toLocaleString("id-ID")}, exp ${expiresAt.toISOString()}) ke ${to}`
    );
    return;
  }

  await transporter.sendMail({
    from: `"Nayaka Exchange" <${process.env.MAIL_USER}>`,
    to,
    subject: `Kode Voucher Nayaka Exchange Anda: ${code}`,
    text: `Halo,\n\nBerikut kode voucher Nayaka Exchange Anda senilai Rp${amount.toLocaleString("id-ID")}:\n\n${code}\n\nSegera klaim di Nayaka Wallet dalam batas waktu 10 menit (berlaku hingga ${expiresAt.toLocaleString("id-ID")}).\n\nTerima kasih,\nNayaka Exchange`,
  });
}

export async function sendWithdrawalInvoiceEmail(params: {
  to: string;
  fullName: string;
  withdrawalId: string;
  bankCode: string;
  accountNumberMasked: string;
  amount: number;
  serviceFee: number;
  transferFee: number;
  netAmount: number;
  status: string;
}): Promise<void> {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    console.log(
      `[EMAIL-DEV] Invoice pencairan ${params.withdrawalId} (Rp${params.netAmount.toLocaleString("id-ID")}) ke ${params.to}`
    );
    return;
  }

  await transporter.sendMail({
    from: `"Nayaka Exchange" <${process.env.MAIL_USER}>`,
    to: params.to,
    subject: `Invoice Pencairan Dana Nayaka Exchange #${params.withdrawalId.slice(0, 8).toUpperCase()}`,
    text: [
      `Halo ${params.fullName},`,
      ``,
      `Berikut rincian invoice pencairan dana Anda:`,
      `- ID Transaksi : ${params.withdrawalId}`,
      `- Rekening     : ${params.bankCode} ${params.accountNumberMasked}`,
      `- Nominal Cair : Rp${params.amount.toLocaleString("id-ID")}`,
      `- Biaya Layanan (5%) : -Rp${params.serviceFee.toLocaleString("id-ID")}`,
      `- Biaya BI-FAST      : -Rp${params.transferFee.toLocaleString("id-ID")}`,
      `- Dana Bersih        : Rp${params.netAmount.toLocaleString("id-ID")}`,
      `- Status       : ${params.status}`,
      ``,
      `Terima kasih telah menggunakan Nayaka Exchange.`,
    ].join("\n"),
  });
}

export async function sendRegisterOtpEmail(to: string, otp: string): Promise<void> {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    console.log(`[EMAIL-DEV] OTP Registrasi ${otp} (berlaku 5 menit) ke ${to}`);
    return;
  }

  await transporter.sendMail({
    from: `"Nayaka Exchange" <${process.env.MAIL_USER}>`,
    to,
    subject: `Kode OTP Pendaftaran Nayaka Exchange: ${otp}`,
    text: `Halo,\n\nBerikut kode OTP pendaftaran akun Nayaka Exchange Anda:\n\n${otp}\n\nKode ini hanya berlaku selama 5 menit. Jangan bagikan kepada siapa pun.\n\nTerima kasih,\nNayaka Exchange`,
  });
}
