import "server-only";
import nodemailer from "nodemailer";

/**
 * メール送信。次のどちらかを環境変数で設定する(秘密情報はサーバー専用。NEXT_PUBLIC_ は付けない)。
 *  A) SMTP(Gmail/Google Workspace など): SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM
 *  B) Resend: RESEND_API_KEY, MAIL_FROM
 * 両方ある場合はSMTPを優先する。
 */
const smtpConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.MAIL_FROM);
const resendConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

export function mailConfigured() {
  return smtpConfigured() || resendConfigured();
}

export async function sendMail(to: string, subject: string, text: string) {
  const from = process.env.MAIL_FROM;
  if (!mailConfigured() || !from) throw new Error("メール送信の設定が未設定です");

  if (smtpConfigured()) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    try {
      await transport.sendMail({ from, to, subject, text });
    } catch (e) {
      // 原因調査用の記録。パスワード等の秘密情報は含めない(エラーの種類・応答コードのみ)
      const err = e as { code?: string; command?: string; responseCode?: number; response?: string };
      console.error("SMTP send failed", { code: err.code, command: err.command, responseCode: err.responseCode, response: String(err.response ?? "").slice(0, 200), host: process.env.SMTP_HOST, port, user: process.env.SMTP_USER });
      throw new Error("メール送信に失敗しました(SMTPのログイン情報を確認してください)");
    }
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!res.ok) throw new Error(`メール送信に失敗しました(${res.status})`);
}
