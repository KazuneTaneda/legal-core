import "server-only";
import type { AiProvider } from "./provider";

export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  constructor(private apiKey: string, private model = process.env.AI_MODEL ?? "claude-sonnet-5-5") {}

  async complete({ system, messages, maxTokens = 4096 }: Parameters<AiProvider["complete"]>[0]) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: this.model, max_tokens: maxTokens, system, messages }),
    });
    if (!res.ok) throw new Error(`AI provider error: ${res.status}`);
    const json = await res.json();
    return (json.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
  }
}
