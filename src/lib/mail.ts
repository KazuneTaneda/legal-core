import "server-only";

/** メール送信(Resend)。APIキーは環境変数 RESEND_API_KEY(サーバー専用)。未設定なら送信しない。 */
export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export async function sendMail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error("メール送信の設定(RESEND_API_KEY / MAIL_FROM)が未設定です");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!res.ok) throw new Error(`メール送信に失敗しました(${res.status})`);
}
