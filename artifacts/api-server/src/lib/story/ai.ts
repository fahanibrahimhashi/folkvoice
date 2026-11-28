import { openai } from "@workspace/integrations-openai-ai-server";
import { batchProcess } from "@workspace/integrations-openai-ai-server/batch";
import { VoiceError } from "../voice/errors";

export const storyModel = "gpt-5.4-mini";

export async function askJson<T>(name: string, schema: Record<string, unknown>, system: string, data: unknown, signal?: AbortSignal): Promise<T> {
  const [result] = await batchProcess([data], async item => {
    const response = await openai.chat.completions.create({
      model: storyModel,
      max_completion_tokens: 8192,
      reasoning_effort: "low",
      messages: [
        { role: "system", content: system },
        { role: "user", content: JSON.stringify(item) },
      ],
      response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
    }, { signal, timeout: 60_000, maxRetries: 0 });
    const message = response.choices[0]?.message;
    if (message?.refusal || !message?.content || response.choices[0]?.finish_reason !== "stop") {
      throw new VoiceError(502, "The storyteller could not verify a complete response. Please try again; no narration or video was requested.");
    }
    try { return JSON.parse(message.content) as T; }
    catch { throw new VoiceError(502, "The storyteller returned an unreadable response. Please try again; no narration or video was requested."); }
  }, { concurrency: 1, retries: 2, minTimeout: 1000, maxTimeout: 4000 });
  return result!;
}
