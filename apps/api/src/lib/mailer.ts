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
  const remainingMinutes =
    new Date(expiresAt).getTime() > Date.now()
      ? Math.max(1, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / (60 * 1000)))
      : 0;
  const expiryText =
    remainingMinutes === 0
      ? "waktu yang ditentukan"
      : remainingMinutes < 60
        ? `${remainingMinutes} menit`
        : remainingMinutes % 60 === 0
          ? `${remainingMinutes / 60} jam`
          : `${Math.floor(remainingMinutes / 60)} jam ${remainingMinutes % 60} menit`;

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
    text: `Halo,\n\nBerikut kode voucher Nayaka Exchange Anda senilai Rp${amount.toLocaleString("id-ID")}:\n\n${code}\n\nSegera klaim di Nayaka Wallet dalam batas waktu ${expiryText} (berlaku hingga ${expiresAt.toLocaleString("id-ID")}).\n\nTerima kasih,\nNayaka Exchange`,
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
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F6F5F1; padding:32px 16px; color:#141413;">
        <div style="max-width:520px; margin:0 auto; background:#FFFFFF; border:1px solid #E4E2DC; border-radius:12px; padding:28px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #E4E2DC; padding-bottom:16px; margin-bottom:20px;">
            <strong style="font-size:16px;">Nayaka Exchange</strong>
            <span style="font-size:11px; font-weight:600; padding:4px 10px; border-radius:6px; background:#FEF3C7; color:#92400E;">${params.status}</span>
          </div>
          <p style="font-size:14px; margin:0 0 8px;">Halo <strong>${params.fullName}</strong>,</p>
          <p style="font-size:13px; color:#575651; margin:0 0 20px;">Berikut rincian invoice pengajuan pencairan dana Anda:</p>
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <tr><td style="padding:8px 0; color:#6B6A65;">ID Transaksi</td><td style="padding:8px 0; text-align:right; font-family:monospace;">${params.withdrawalId.slice(0, 8).toUpperCase()}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Rekening Tujuan</td><td style="padding:8px 0; text-align:right;">${params.bankCode} ${params.accountNumberMasked}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Nominal Cair</td><td style="padding:8px 0; text-align:right;">Rp${params.amount.toLocaleString("id-ID")}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Biaya Layanan (5%)</td><td style="padding:8px 0; text-align:right; color:#B91C1C;">-Rp${params.serviceFee.toLocaleString("id-ID")}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Biaya BI-FAST</td><td style="padding:8px 0; text-align:right; color:#B91C1C;">-Rp${params.transferFee.toLocaleString("id-ID")}</td></tr>
            <tr style="border-top:1px solid #E4E2DC;"><td style="padding:12px 0 0; font-weight:600;">Dana Bersih Diterima</td><td style="padding:12px 0 0; text-align:right; font-weight:700; font-size:15px; color:#047857;">Rp${params.netAmount.toLocaleString("id-ID")}</td></tr>
          </table>
          <p style="font-size:11px; color:#8C8A82; margin:24px 0 0; border-top:1px solid #E4E2DC; padding-top:14px;">Email ini dikirim otomatis oleh Nayaka Exchange Point.</p>
        </div>
      </div>
    `,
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

export async function sendResetPasswordOtpEmail(to: string, otp: string): Promise<void> {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    console.log(`[EMAIL-DEV] OTP Reset Password ${otp} (berlaku 5 menit) ke ${to}`);
    return;
  }

  await transporter.sendMail({
    from: `"Nayaka Exchange" <${process.env.MAIL_USER}>`,
    to,
    subject: `Kode OTP Reset Password Nayaka Exchange: ${otp}`,
    text: `Halo,\n\nBerikut kode OTP untuk reset password akun Nayaka Exchange Anda:\n\n${otp}\n\nKode ini hanya berlaku selama 5 menit. Jangan bagikan kepada siapa pun.\n\nTerima kasih,\nNayaka Exchange`,
  });
}
