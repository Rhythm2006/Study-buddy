import assert from "node:assert/strict";
import test from "node:test";
import { pdfRange, servePdf, storePdf, deletePdf } from "../party/pdf.ts";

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

test("HEAD and unsatisfiable ranges skip storage", async () => {
  const head = new Request("https://example.org/file", { method: "HEAD" });
  const check = await servePdf(head, null, "book", 10);
  assert.equal(check.status, 200);
  assert.equal(check.body, null);
  const res = await servePdf(request("bytes=11-"), null, "book", 10);
  assert.equal(res.status, 416);
  assert.equal(res.headers.get("content-range"), "bytes */10");
});

test("old KV books support ranges and full downloads", async () => {
  const kv = { get: () => new TextEncoder().encode("0123456789").buffer };
  const part = await servePdf(request("bytes=3-5"), kv, "book", 10);
  assert.equal(part.status, 206);
  assert.equal(await part.text(), "345");
  const full = await servePdf(new Request("https://example.org/file"), kv, "book", 10);
  assert.equal(full.status, 200);
  assert.equal(await full.text(), "0123456789");
});

const key = "rooms/ROOM/v1-example.pdf";
const part = 1024 * 1024;

test("chunked books only read intersecting parts and delete all keys", async () => {
  const data = new Uint8Array(2 * part + 17);
  data.set([1, 2, 3, 4], part - 2);
  const values = new Map();
  const reads = [];
  const kv = {
    put(k, bytes) { values.set(k, bytes.slice().buffer); },
    get(k) { reads.push(k); return values.get(k); },
    delete(k) { values.delete(k); },
  };
  await storePdf(kv, key, data);
  assert.equal(values.size, 3);
  const res = await servePdf(request(`bytes=${part - 2}-${part + 1}`), kv, key, data.length);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes ${part - 2}-${part + 1}/${data.length}`);
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [1, 2, 3, 4]);
  assert.deepEqual(reads, [key, key + ".part1"]);
  const full = await servePdf(new Request("https://example.org/file"), kv, key, data.length);
  assert.deepEqual(new Uint8Array(await full.arrayBuffer()), data);
  await deletePdf(kv, key, data.length);
  assert.equal(values.size, 0);
});

test("missing chunks fail without serving partial data", async () => {
  const res = await servePdf(request("bytes=-1"), { get: () => null }, key, part + 1);
  assert.equal(res.status, 503);
});

test("failed upload cleans up successful writes", async () => {
  const stored = new Set();
  const kv = {
    async put(k) {
      if (k.endsWith(".part1")) throw Error("quota");
      stored.add(k);
    },
    delete(k) { stored.delete(k); },
  };
  await assert.rejects(storePdf(kv, key, new Uint8Array(2 * part + 1)), /quota/);
  assert.equal(stored.size, 0);
});
