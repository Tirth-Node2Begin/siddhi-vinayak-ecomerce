import { describe, expect, it } from "vitest";

import { BodyError, isSameOrigin, readJsonBody } from "@/server/http/api";

function streamedRequest(totalBytes: number, chunk = 1024) {
  let sent = 0;
  let pulls = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      if (sent >= totalBytes) return controller.close();
      const size = Math.min(chunk, totalBytes - sent);
      sent += size;
      controller.enqueue(new Uint8Array(size).fill(0x20));
    },
  });
  const request = new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    duplex: "half",
  } as RequestInit);
  return { request, pulls: () => pulls };
}

describe("readJsonBody", () => {
  it("stops reading as soon as a streamed body passes the cap", async () => {
    const { request, pulls } = streamedRequest(1024 * 1024);
    await expect(readJsonBody(request, 16 * 1024)).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
    expect(pulls()).toBeLessThan(40); // ~17 chunks, not 1024
  });

  it("rejects a declared Content-Length above the cap without reading", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "999999" },
      body: "{}",
    });
    await expect(readJsonBody(request, 1024)).rejects.toBeInstanceOf(BodyError);
  });

  it("requires JSON and parses it", async () => {
    const ok = new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json" }, body: '{"a":1}' });
    await expect(readJsonBody(ok, 1024)).resolves.toEqual({ a: 1 });
    const form = new Request("http://localhost/api", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" });
    await expect(readJsonBody(form, 1024)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const bad = new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
    await expect(readJsonBody(bad, 1024)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });
});

describe("isSameOrigin", () => {
  const req = (headers: Record<string, string>) => new Request("http://localhost:3000/api", { method: "POST", headers });
  it("accepts our own origin and same-origin fetch metadata", () => {
    expect(isSameOrigin(req({ origin: "http://localhost:3000" }))).toBe(true);
    expect(isSameOrigin(req({ "sec-fetch-site": "same-origin" }))).toBe(true);
  });
  it("rejects other origins and requests with no proof", () => {
    expect(isSameOrigin(req({ origin: "https://evil.example" }))).toBe(false);
    expect(isSameOrigin(req({ origin: "https://evil.example", "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isSameOrigin(req({}))).toBe(false);
  });
});

it("a phone reaches the dev server by its network address, and another site is still refused", () => {
  const from = (origin: string) =>
    isSameOrigin(new Request("http://0.0.0.0:3030/api", { headers: { host: "192.168.1.5:3030", origin } }));
  expect(from("http://192.168.1.5:3030")).toBe(true);
  expect(from("https://evil.example")).toBe(false);
});
