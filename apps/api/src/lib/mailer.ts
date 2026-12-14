import nodemailer from "nodemailer";

const mailPort = Number(process.env.MAIL_PORT ?? 465);
const brandName = "TUKERIN";
const brandColor = "#F97316";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function emailShell(content: string): string {
  return `
    <div style="margin:0; padding:32px 16px; background:#FFF7ED; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; color:#292524;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td align="center">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
              ${content}
              <tr>
                <td align="center" style="padding:18px 12px 0; font-size:12px; line-height:18px; color:#78716C;">
                  Email otomatis oleh ${brandName}. Jaga kerahasiaan informasi akun Anda.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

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

  const amountText = `Rp${amount.toLocaleString("id-ID")}`;
  const expiryDateText = expiresAt.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const safeCode = escapeHtml(code);

  await transporter.sendMail({
    from: `"TUKERIN" <${process.env.MAIL_USER}>`,
    to,
    subject: `Voucher TUKERIN Anda - ${code}`,
    text: `Halo,\n\nVoucher TUKERIN Anda senilai ${amountText} sudah siap digunakan.\n\nKode voucher: ${code}\n\nSegera klaim di TUKERIN dalam batas waktu ${expiryText} (berlaku hingga ${expiryDateText}).\n\nJangan bagikan kode voucher kepada siapa pun.\n\nTerima kasih,\nTUKERIN`,
    html: emailShell(`
      <tr>
        <td style="overflow:hidden; border:1px solid #FED7AA; border-radius:18px; background:#FFFFFF;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="padding:24px 28px; background:${brandColor};">
                <div style="font-size:24px; line-height:30px; font-weight:800; letter-spacing:1px; color:#FFFFFF;">TUKERIN</div>
                <div style="margin-top:4px; font-size:12px; line-height:18px; color:#FFF7ED;">Voucher reward Anda</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 6px; font-size:20px; line-height:28px; font-weight:700; color:#292524;">Voucher siap digunakan! 🎉</p>
                <p style="margin:0 0 22px; font-size:14px; line-height:22px; color:#57534E;">Gunakan kode berikut di TUKERIN Wallet sebelum masa berlaku habis.</p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;">
                  <tr>
                    <td align="center" style="padding:18px 12px; border:2px dashed #FDBA74; border-radius:14px; background:#FFF7ED;">
                      <div style="font-size:11px; line-height:16px; font-weight:700; letter-spacing:1.2px; color:#9A3412;">KODE VOUCHER</div>
                      <div style="margin-top:8px; font-size:25px; line-height:32px; font-weight:800; letter-spacing:2px; color:#1C1917;">${safeCode}</div>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                  <tr>
                    <td style="padding:12px 0; border-bottom:1px solid #E7E5E4; font-size:13px; color:#78716C;">Nilai Voucher</td>
                    <td align="right" style="padding:12px 0; border-bottom:1px solid #E7E5E4; font-size:16px; font-weight:800; color:#EA580C;">${amountText}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 0; border-bottom:1px solid #E7E5E4; font-size:13px; color:#78716C;">Berlaku</td>
                    <td align="right" style="padding:12px 0; border-bottom:1px solid #E7E5E4; font-size:13px; font-weight:700; color:#292524;">${expiryText}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 0; font-size:13px; color:#78716C;">Batas Waktu</td>
                    <td align="right" style="padding:12px 0; font-size:13px; font-weight:700; color:#292524;">${escapeHtml(expiryDateText)}</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `),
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
    from: `"TUKERIN" <${process.env.MAIL_USER}>`,
    to: params.to,
    subject: `Invoice Pencairan Dana TUKERIN #${params.withdrawalId.slice(0, 8).toUpperCase()}`,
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
      `Terima kasih telah menggunakan TUKERIN.`,
    ].join("\n"),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F6F5F1; padding:32px 16px; color:#141413;">
        <div style="max-width:520px; margin:0 auto; background:#FFFFFF; border:1px solid #E4E2DC; border-radius:12px; padding:28px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #E4E2DC; padding-bottom:16px; margin-bottom:20px;">
            <strong style="font-size:16px;">TUKERIN</strong>
            <span style="font-size:11px; font-weight:600; padding:4px 10px; border-radius:6px; background:#FEF3C7; color:#92400E;">${escapeHtml(params.status)}</span>
          </div>
          <p style="font-size:14px; margin:0 0 8px;">Halo <strong>${escapeHtml(params.fullName)}</strong>,</p>
          <p style="font-size:13px; color:#575651; margin:0 0 20px;">Berikut rincian invoice pengajuan pencairan dana Anda:</p>
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <tr><td style="padding:8px 0; color:#6B6A65;">ID Transaksi</td><td style="padding:8px 0; text-align:right; font-family:monospace;">${params.withdrawalId.slice(0, 8).toUpperCase()}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Rekening Tujuan</td><td style="padding:8px 0; text-align:right;">${params.bankCode} ${params.accountNumberMasked}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Nominal Cair</td><td style="padding:8px 0; text-align:right;">Rp${params.amount.toLocaleString("id-ID")}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Biaya Layanan (5%)</td><td style="padding:8px 0; text-align:right; color:#B91C1C;">-Rp${params.serviceFee.toLocaleString("id-ID")}</td></tr>
            <tr><td style="padding:8px 0; color:#6B6A65;">Biaya BI-FAST</td><td style="padding:8px 0; text-align:right; color:#B91C1C;">-Rp${params.transferFee.toLocaleString("id-ID")}</td></tr>
            <tr style="border-top:1px solid #E4E2DC;"><td style="padding:12px 0 0; font-weight:600;">Dana Bersih Diterima</td><td style="padding:12px 0 0; text-align:right; font-weight:700; font-size:15px; color:#047857;">Rp${params.netAmount.toLocaleString("id-ID")}</td></tr>
          </table>
          <p style="font-size:11px; color:#8C8A82; margin:24px 0 0; border-top:1px solid #E4E2DC; padding-top:14px;">Email ini dikirim otomatis oleh TUKERIN.</p>
        </div>
      </div>
    `,
  });
}

export async function sendRegisterOtpEmail(to: string, otp: string): Promise<void> {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    if (process.env.MAIL_DEV_MODE === "true") {
      console.log(`[EMAIL-DEV] OTP Registrasi ${otp} (berlaku 5 menit) ke ${to}`);
      return;
    }

    throw new Error("MAIL_CONFIG_MISSING");
  }

  const safeOtp = escapeHtml(otp);

  const result = await transporter.sendMail({
    from: `"TUKERIN" <${process.env.MAIL_USER}>`,
    to,
    subject: `Kode OTP Pendaftaran TUKERIN: ${otp}`,
    text: `Halo,\n\nBerikut kode OTP pendaftaran akun TUKERIN Anda:\n\n${otp}\n\nKode ini hanya berlaku selama 5 menit. Jangan bagikan kepada siapa pun.\n\nTerima kasih,\nTUKERIN`,
    html: emailShell(`
      <tr>
        <td style="overflow:hidden; border:1px solid #FED7AA; border-radius:18px; background:#FFFFFF;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="padding:24px 28px; background:${brandColor};">
                <div style="font-size:24px; line-height:30px; font-weight:800; letter-spacing:1px; color:#FFFFFF;">TUKERIN</div>
                <div style="margin-top:4px; font-size:12px; line-height:18px; color:#FFF7ED;">Verifikasi akun baru</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 8px; font-size:20px; line-height:28px; font-weight:700; color:#292524;">Selesaikan pendaftaran</p>
                <p style="margin:0 0 22px; font-size:14px; line-height:22px; color:#57534E;">Masukkan kode verifikasi berikut untuk menyelesaikan pendaftaran akun TUKERIN Anda.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="center" style="padding:20px 12px; border:2px dashed #FDBA74; border-radius:14px; background:#FFF7ED;">
                      <div style="font-size:11px; line-height:16px; font-weight:700; letter-spacing:1.2px; color:#9A3412;">KODE OTP</div>
                      <div style="margin-top:8px; font-size:32px; line-height:40px; font-weight:800; letter-spacing:8px; color:#1C1917;">${safeOtp}</div>
                    </td>
                  </tr>
                </table>
                <p style="margin:22px 0 0; padding:14px 16px; border-radius:10px; background:#FFF7ED; font-size:13px; line-height:20px; color:#9A3412;"><strong>Berlaku selama 5 menit.</strong> Jangan bagikan kode ini kepada siapa pun.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `),
  });

  const recipientAccepted = result.accepted.some(
    (recipient) => recipient.toLowerCase() === to.toLowerCase()
  );
  if (!recipientAccepted) {
    throw new Error("MAIL_RECIPIENT_REJECTED");
  }
}

export async function sendResetPasswordOtpEmail(to: string, otp: string): Promise<void> {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    if (process.env.MAIL_DEV_MODE === "true") {
      console.log(`[EMAIL-DEV] OTP Reset Password ${otp} (berlaku 5 menit) ke ${to}`);
      return;
    }

    throw new Error("MAIL_CONFIG_MISSING");
  }

  const safeOtp = escapeHtml(otp);

  const result = await transporter.sendMail({
    from: `"TUKERIN" <${process.env.MAIL_USER}>`,
    to,
    subject: "Reset Password TUKERIN - Kode OTP",
    text: `Halo,\n\nKami menerima permintaan untuk mengatur ulang password akun TUKERIN Anda.\n\nKode OTP Anda: ${otp}\n\nKode ini hanya berlaku selama 5 menit. Jika Anda tidak meminta reset password, abaikan email ini. Jangan bagikan kode ini kepada siapa pun.\n\nTerima kasih,\nTUKERIN`,
    html: emailShell(`
      <tr>
        <td style="overflow:hidden; border:1px solid #FED7AA; border-radius:18px; background:#FFFFFF;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="padding:24px 28px; background:${brandColor};">
                <div style="font-size:24px; line-height:30px; font-weight:800; letter-spacing:1px; color:#FFFFFF;">TUKERIN</div>
                <div style="margin-top:4px; font-size:12px; line-height:18px; color:#FFF7ED;">Keamanan akun Anda</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 8px; font-size:20px; line-height:28px; font-weight:700; color:#292524;">Atur ulang password</p>
                <p style="margin:0 0 22px; font-size:14px; line-height:22px; color:#57534E;">Gunakan kode verifikasi berikut untuk melanjutkan pengaturan ulang password akun TUKERIN Anda.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="center" style="padding:20px 12px; border:2px dashed #FDBA74; border-radius:14px; background:#FFF7ED;">
                      <div style="font-size:11px; line-height:16px; font-weight:700; letter-spacing:1.2px; color:#9A3412;">KODE OTP</div>
                      <div style="margin-top:8px; font-size:32px; line-height:40px; font-weight:800; letter-spacing:8px; color:#1C1917;">${safeOtp}</div>
                    </td>
                  </tr>
                </table>
                <p style="margin:22px 0 0; padding:14px 16px; border-radius:10px; background:#FFF7ED; font-size:13px; line-height:20px; color:#9A3412;"><strong>Berlaku selama 5 menit.</strong> Jangan bagikan kode ini kepada siapa pun.</p>
                <p style="margin:16px 0 0; font-size:12px; line-height:18px; color:#78716C;">Jika Anda tidak meminta reset password, abaikan email ini. Password Anda tidak akan berubah.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `),
  });

  const recipientAccepted = result.accepted.some(
    (recipient) => recipient.toLowerCase() === to.toLowerCase()
  );
  if (!recipientAccepted) {
    throw new Error("MAIL_RECIPIENT_REJECTED");
  }
}
