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
