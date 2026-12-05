export const AI_DISCLAIMER =
  "本結果はAIによる参考情報であり、法的な最終判断ではありません。重要な判断は必ず弁護士・法務担当者が確認してください。";

export interface AiMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiProvider {
  readonly name: string;
  complete(input: { system: string; messages: AiMessage[]; maxTokens?: number }): Promise<string>;
}

/** 外部AI送信前の最小限マスキング(メール・電話番号)。 */
export function maskPersonalData(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[EMAIL]")
    .replace(/\b0\d{1,4}[-(]?\d{1,4}[-)]?\d{3,4}\b/g, "[TEL]");
}
