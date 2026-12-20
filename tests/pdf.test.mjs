import assert from "node:assert/strict";
import test from "node:test";
import { pdfRange, servePdf } from "../party/pdf.ts";

test("normalize inclusive, open, suffix and unsatisfiable ranges", () => {
  assert.deepEqual(pdfRange("bytes=2-4", 10), { offset: 2, length: 3 });
  assert.deepEqual(pdfRange("bytes=7-", 10), { offset: 7, length: 3 });
  assert.deepEqual(pdfRange("bytes=-4", 10), { offset: 6, length: 4 });
  assert.deepEqual(pdfRange("bytes=0-999", 10), { offset: 0, length: 10 });
  for (const range of ["bytes=10-", "bytes=-0", "bytes=5-3"]) {
    assert.equal(pdfRange(range, 10), "unsatisfiable");
  }
  assert.equal(pdfRange("bytes=1-2,4-5", 10), null);
});

const request = range => new Request("https://example.org/file", { headers: { range } });

test("read only the requested bytes from R2", async () => {
  const bucket = { get(key, options) {
    assert.equal(key, "book");
    assert.deepEqual(options.range, { offset: 7, length: 3 });
    return { body: "789" };
  } };
  const res = await servePdf(request("bytes=7-"), bucket, null, "book", 10);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), "bytes 7-9/10");
  assert.equal(res.headers.get("content-length"), "3");
  assert.equal(await res.text(), "789");
});

test("HEAD and unsatisfiable ranges skip storage", async () => {
  const head = new Request("https://example.org/file", { method: "HEAD" });
  const check = await servePdf(head, null, null, "book", 10);
  assert.equal(check.status, 200);
  assert.equal(check.body, null);
  const res = await servePdf(request("bytes=11-"), null, null, "book", 10);
  assert.equal(res.status, 416);
  assert.equal(res.headers.get("content-range"), "bytes */10");
});

test("old KV books support ranges and full downloads", async () => {
  const bucket = { get: () => null };
  const kv = { get: () => new TextEncoder().encode("0123456789").buffer };
  const part = await servePdf(request("bytes=3-5"), bucket, kv, "book", 10);
  assert.equal(part.status, 206);
  assert.equal(await part.text(), "345");
  const full = await servePdf(new Request("https://example.org/file"), bucket, kv, "book", 10);
  assert.equal(full.status, 200);
  assert.equal(await full.text(), "0123456789");
});
