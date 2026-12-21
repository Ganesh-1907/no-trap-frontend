import { afterEach, describe, expect, it, vi } from "vitest";
import { storeFiles, uploadFileToR2 } from "@/lib/api";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const mockFetch = () => {
  const fn = vi.fn(async () => json(200, { assetId: "a1", r2Key: "k" }));
  vi.stubGlobal("fetch", fn);
  return fn;
};
const lastRequest = (fn: ReturnType<typeof mockFetch>) => {
  const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string> };
};

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("uploadFileToR2", () => {
  it("sends the project id as x-agreement-id so the file belongs to the project", async () => {
    const fn = mockFetch();
    const file = new File(["hello"], "my brief.pdf", { type: "application/pdf" });
    await uploadFileToR2(file, { agreementId: "NT0000042" });
    const { url, init, headers } = lastRequest(fn);
    expect(url).toMatch(/\/files\/upload$/);
    expect(init.method).toBe("POST");
    expect(headers["x-agreement-id"]).toBe("NT0000042");
    expect(headers["x-filename"]).toBe(encodeURIComponent("my brief.pdf"));
    expect(headers["x-kind"]).toBe("document");
    expect(headers["Content-Type"]).toBe("application/pdf");
  });

  it("omits x-agreement-id for a personal upload and honours an explicit kind", async () => {
    const fn = mockFetch();
    await uploadFileToR2(new File(["x"], "a.bin"), { kind: "other" });
    const { headers } = lastRequest(fn);
    expect(headers).not.toHaveProperty("x-agreement-id");
    expect(headers["x-kind"]).toBe("other");
    expect(headers["Content-Type"]).toBe("application/octet-stream");
  });

  it("keeps the signed-out demo path of storeFiles (names only, no request)", async () => {
    const fn = mockFetch();
    const out = await storeFiles([new File(["x"], "a.png", { type: "image/png" })]);
    expect(out).toEqual([{ name: "a.png" }]);
    expect(fn).not.toHaveBeenCalled();
  });
});
