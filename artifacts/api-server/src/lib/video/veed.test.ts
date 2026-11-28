import { test } from "node:test";
import assert from "node:assert/strict";
import { veedRequest, veedFailure } from "./veed";

const id = "123e4567-e89b-12d3-a456-426614174000";
test("VEED Fabric submit and poll use documented 480p API envelopes", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; method: string; body?: string }[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), method: init?.method ?? "GET", body: init?.body as string | undefined });
    assert.ok((init?.headers as Record<string, string>).Authorization?.startsWith("Bearer "));
    return Response.json({ data: { job_id: id, status: calls.length === 1 ? "PROCESSING" : "COMPLETED", ...(calls.length > 1 ? { result: { video: { url: "https://example.com/video.mp4" } } } : {}) } }, { status: calls.length === 1 ? 202 : 200 });
  };
  try {
    const job = await veedRequest(undefined, { image_url: "https://example.com/photo.jpg", audio_url: "https://example.com/audio.mp3" });
    assert.equal(job.status, "PROCESSING");
    assert.deepEqual(JSON.parse(calls[0]!.body!), { image_url: "https://example.com/photo.jpg", audio_url: "https://example.com/audio.mp3", resolution: "480p" });
    const done = await veedRequest(id);
    assert.equal(calls[1]!.url, `https://api.veed.io/v1/fabric-1.0/${id}`);
    assert.equal(calls[1]!.method, "GET");
    assert.equal(done.result?.video?.url, "https://example.com/video.mp4");
  } finally { globalThis.fetch = original; }
});
test("VEED authentication and credit failures do not expose provider bodies", async () => {
  const original = globalThis.fetch;
  try {
    for (const status of [401, 403, 402, 429, 500]) {
      globalThis.fetch = async () => Response.json({ sensitiveProviderDetail: "not-for-the-client" }, { status });
      await assert.rejects(() => veedRequest(id), error => {
        assert.ok(error instanceof Error);
        assert.ok(!error.message.includes("not-for-the-client"));
        assert.match(error.message, /VEED/);
        return true;
      });
    }
    globalThis.fetch = async () => Response.json({ data: { request_id: id, status: "unknown" } });
    await assert.rejects(() => veedRequest(id), /unexpected job response/);
    assert.match(veedFailure("audio_too_long"), /too long/);
    assert.match(veedFailure("content_moderation"), /permission/);
  } finally { globalThis.fetch = original; }
});
