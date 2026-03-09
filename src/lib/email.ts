import nodemailer from "nodemailer";

const OTP_EXPIRY_MINUTES = 5;

export function getOtpExpiryMinutes() {
  return OTP_EXPIRY_MINUTES;
}

export function generateEmailOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function sendOtpEmail(to: string, code: string): Promise<{ sent: boolean; devOtp?: string }> {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT || "587", 10);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || "Zero Bank <noreply@zerobank.local>";

  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #0f766e;">Zero Bank</h2>
      <p>Mã xác thực đăng nhập của bạn là:</p>
      <p style="font-size: 28px; letter-spacing: 8px; font-weight: bold; color: #0f766e;">${code}</p>
      <p style="color: #666;">Mã có hiệu lực ${OTP_EXPIRY_MINUTES} phút. Không chia sẻ mã này với bất kỳ ai.</p>
      <p style="color: #999; font-size: 12px;">Đây là email tự động, vui lòng không trả lời.</p>
    </div>
  `;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from,
        to,
        subject: "Mã OTP đăng nhập - Zero Bank",
        html,
      });
      return { sent: true };
    } catch (err) {
      console.error("Send OTP email error:", err);
      return { sent: false };
    }
  }

  // Không cấu hình SMTP: log ra console (môi trường dev)
  console.log("[Zero Bank] OTP email (SMTP chưa cấu hình):");
  console.log("  To:", to);
  console.log("  OTP:", code);
  return { sent: true, devOtp: code };
}

export async function sendRegisterOtpEmail(
  to: string,
  code: string,
  fullName: string
): Promise<{ sent: boolean; devOtp?: string }> {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT || "587", 10);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || "Zero Bank <noreply@zerobank.local>";

  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #0f766e;">Zero Bank</h2>
      <p>Xin chào <strong>${fullName}</strong>,</p>
      <p>Mã xác thực đăng ký tài khoản Zero Bank của bạn là:</p>
      <p style="font-size: 28px; letter-spacing: 8px; font-weight: bold; color: #0f766e;">${code}</p>
      <p style="color: #666;">Mã có hiệu lực ${OTP_EXPIRY_MINUTES} phút. Không chia sẻ mã này với bất kỳ ai.</p>
      <p style="color: #999; font-size: 12px;">Đây là email tự động, vui lòng không trả lời.</p>
    </div>
  `;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from,
        to,
        subject: "Mã OTP đăng ký tài khoản - Zero Bank",
        html,
      });
      return { sent: true };
    } catch (err) {
      console.error("Send register OTP email error:", err);
      return { sent: false };
    }
  }

  console.log("[Zero Bank] OTP đăng ký (SMTP chưa cấu hình):");
  console.log("  To:", to, "| Họ tên:", fullName);
  console.log("  OTP:", code);
  return { sent: true, devOtp: code };
}

const TRANSFER_OTP_EXPIRY_MINUTES = 3;

export function getTransferOtpExpiryMinutes() {
  return TRANSFER_OTP_EXPIRY_MINUTES;
}

export async function sendTransferOtpEmail(
  to: string,
  code: string,
  amount: string,
  toAccount: string,
  recipientName?: string
): Promise<{ sent: boolean; devOtp?: string }> {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT || "587", 10);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || "Zero Bank <noreply@zerobank.local>";

  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2 style="color: #0f766e;">Zero Bank - OTP chuyển khoản</h2>
      <p>Mã xác thực <strong>chuyển khoản</strong> của bạn là:</p>
      <p style="font-size: 28px; letter-spacing: 8px; font-weight: bold; color: #0f766e;">${code}</p>
      <p style="color: #333;">Giao dịch: Chuyển <strong>${amount}</strong> đến TK <strong>${toAccount}</strong>${recipientName ? ` - ${recipientName}` : ""}.</p>
      <p style="color: #666;">Mã có hiệu lực ${TRANSFER_OTP_EXPIRY_MINUTES} phút. Không chia sẻ mã này với bất kỳ ai.</p>
      <p style="color: #999; font-size: 12px;">Đây là email tự động, vui lòng không trả lời.</p>
    </div>
  `;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from,
        to,
        subject: "Mã OTP chuyển khoản - Zero Bank",
        html,
      });
      return { sent: true };
    } catch (err) {
      console.error("Send transfer OTP email error:", err);
      return { sent: false };
    }
  }

  console.log("[Zero Bank] OTP chuyển khoản (SMTP chưa cấu hình):", { to, amount, toAccount, code });
  return { sent: true, devOtp: code };
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***@***";
  if (local.length <= 2) return local[0] + "***@" + domain;
  return local[0] + "***" + local[local.length - 1] + "@" + domain;
}

/**
 * Gửi email cảnh báo bảo mật (thiết bị mới, đăng nhập sai, khóa tài khoản).
 * Dùng chung cấu hình SMTP với OTP. Nếu chưa cấu hình SMTP thì chỉ log ra console.
 */
export async function sendSecurityAlertEmail(
  to: string,
  subject: string,
  html: string
): Promise<{ sent: boolean }> {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT || "587", 10);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || "Zero Bank <noreply@zerobank.local>";

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({ from, to, subject, html });
      return { sent: true };
    } catch (err) {
      console.error("Send security alert email error:", err);
      return { sent: false };
    }
  }

  console.log("[Zero Bank] Security alert email (SMTP chưa cấu hình):");
  console.log("  To:", to);
  console.log("  Subject:", subject);
  return { sent: true };
}

/** Cảnh báo đăng nhập từ thiết bị/IP mới */
export async function sendNewDeviceLoginAlert(
  to: string,
  fullName: string,
  ip: string,
  device: string,
  time: string
): Promise<{ sent: boolean }> {
  const subject = "Cảnh báo: Đăng nhập từ thiết bị/IP mới - Zero Bank";
  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2 style="color: #0f766e;">Zero Bank - Cảnh báo bảo mật</h2>
      <p>Xin chào <strong>${fullName}</strong>,</p>
      <p>Chúng tôi phát hiện đăng nhập vào tài khoản của bạn từ <strong>thiết bị hoặc địa chỉ IP mới</strong>.</p>
      <ul style="color: #333;">
        <li><strong>Thời gian:</strong> ${time}</li>
        <li><strong>Địa chỉ IP:</strong> ${ip}</li>
        <li><strong>Thiết bị:</strong> ${device}</li>
      </ul>
      <p>Nếu đây là bạn, bạn có thể bỏ qua email này. Nếu không phải, vui lòng đổi mật khẩu ngay và liên hệ hỗ trợ.</p>
      <p style="color: #999; font-size: 12px;">Đây là email tự động, vui lòng không trả lời.</p>
    </div>
  `;
  return sendSecurityAlertEmail(to, subject, html);
}

/** Cảnh báo đăng nhập thất bại (sai mật khẩu) */
export async function sendFailedLoginAlert(
  to: string,
  fullName: string,
  ip: string,
  attemptsRemaining: number
): Promise<{ sent: boolean }> {
  const subject = "Cảnh báo: Đăng nhập thất bại - Zero Bank";
  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2 style="color: #b91c1c;">Zero Bank - Cảnh báo bảo mật</h2>
      <p>Xin chào <strong>${fullName}</strong>,</p>
      <p>Có ai đó đã nhập <strong>sai mật khẩu</strong> khi đăng nhập vào tài khoản của bạn.</p>
      <ul style="color: #333;">
        <li><strong>Địa chỉ IP:</strong> ${ip}</li>
        <li><strong>Còn ${attemptsRemaining} lần thử</strong> trước khi tài khoản bị khóa tạm thời (15 phút).</li>
      </ul>
      <p>Nếu không phải bạn, vui lòng đổi mật khẩu ngay.</p>
      <p style="color: #999; font-size: 12px;">Đây là email tự động, vui lòng không trả lời.</p>
    </div>
  `;
  return sendSecurityAlertEmail(to, subject, html);
}

/** Cảnh báo tài khoản bị khóa tạm thời do đăng nhập sai quá nhiều lần */
export async function sendAccountLockedAlert(
  to: string,
  fullName: string,
  ip: string,
  lockedMinutes: number
): Promise<{ sent: boolean }> {
  const subject = "Tài khoản tạm thời bị khóa - Zero Bank";
  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2 style="color: #b91c1c;">Zero Bank - Tài khoản bị khóa tạm thời</h2>
      <p>Xin chào <strong>${fullName}</strong>,</p>
      <p>Tài khoản của bạn đã bị <strong>khóa tạm thời ${lockedMinutes} phút</strong> do đăng nhập sai mật khẩu quá nhiều lần.</p>
      <ul style="color: #333;">
        <li><strong>Địa chỉ IP:</strong> ${ip}</li>
        <li><strong>Thời gian khóa:</strong> ${lockedMinutes} phút</li>
      </ul>
      <p>Sau ${lockedMinutes} phút bạn có thể thử đăng nhập lại. Nếu không phải bạn thực hiện, vui lòng đổi mật khẩu ngay khi mở khóa.</p>
      <p style="color: #999; font-size: 12px;">Đây là email tự động, vui lòng không trả lời.</p>
    </div>
  `;
  return sendSecurityAlertEmail(to, subject, html);
}
