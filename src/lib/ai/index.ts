import "server-only";
import type { AiProvider } from "./provider";
import { AnthropicProvider } from "./anthropic";

export function getAiProvider(): AiProvider {
  const name = process.env.AI_PROVIDER ?? "anthropic";
  if (name === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new Error("ANTHROPIC_API_KEY が未設定です");
    return new AnthropicProvider(key);
  }
  throw new Error(`未対応のAI_PROVIDER: ${name}`);
}
