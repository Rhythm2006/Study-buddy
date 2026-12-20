// The version prefix cannot occur in a legacy UUID. No extra manifest read.
const PART = 1024 * 1024;
function partSize(key: string, size: number) {
  return key.includes("/v1-") ? PART : size;
}

function partKey(key: string, index: number) {
  return index === 0 ? key : `${key}.part${index}`;
}

export async function deletePdf(kv: KVNamespace, key: string, size: number) {
  const count = Math.ceil(size / partSize(key, size));
  await Promise.all(Array.from({ length: count }, (_, i) => kv.delete(partKey(key, i))));
}

export async function storePdf(kv: KVNamespace, key: string, bytes: Uint8Array) {
  const count = Math.ceil(bytes.length / PART);
  // Wait for every write before cleanup so late completions cannot leak parts.
  const results = await Promise.allSettled(Array.from({ length: count }, (_, i) =>
    kv.put(partKey(key, i), bytes.subarray(i * PART, (i + 1) * PART))
  ));
  const failure = results.find(result => result.status === "rejected");
  if (failure) {
    await Promise.allSettled(results.map((result, i) =>
      result.status === "fulfilled" ? kv.delete(partKey(key, i)) : undefined
    ));
    throw failure.reason;
  }
}

/** A single HTTP byte range. Ignore unsupported units and multipart requests. */
export function pdfRange(header: string | null, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const offset = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (offset > end) return "unsatisfiable";
  return { offset, length: end - offset + 1 };
}

/** Called only after checking the room timer and the book's catalogue entry. */
export async function servePdf(request: Request, kv: KVNamespace, key: string, size: number) {
  const headers = new Headers({
    "content-type": "application/pdf",
    "content-length": String(size),
    "accept-ranges": "bytes",
    "cache-control": "private, no-store, no-transform",
    "content-disposition": 'inline; filename="book.pdf"',
    "x-content-type-options": "nosniff",
  });
  // Reauthorize cached bytes without reading storage.
  if (request.method === "HEAD") return new Response(null, { headers });
  const range = pdfRange(request.headers.get("range"), size);
  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${size}`);
    headers.set("content-length", "0");
    return new Response(null, { status: 416, headers });
  }
  if (range) {
    const { offset, length } = range;
    headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${size}`);
    headers.set("content-length", String(length));
  }
  const init = { status: range ? 206 : 200, headers };
  const offset = range?.offset ?? 0;
  const length = range?.length ?? size;
  const stride = partSize(key, size);
  const first = Math.floor(offset / stride);
  const last = Math.floor((offset + length - 1) / stride);
  const parts = await Promise.all(Array.from({ length: last - first + 1 }, (_, i) =>
    kv.get(partKey(key, first + i), "arrayBuffer")
  ));
  const output = new Uint8Array(length);
  for (const [i, bytes] of parts.entries()) {
    const start = (first + i) * stride;
    if (!bytes || bytes.byteLength !== Math.min(stride, size - start)) {
      // A new KV write can take time to reach another region.
      return Response.json({ error: "book temporarily unavailable" }, {
        status: 503, headers: { "Retry-After": "5", "Cache-Control": "no-store" },
      });
    }
    const from = Math.max(offset, start);
    const until = Math.min(offset + length, start + bytes.byteLength);
    output.set(new Uint8Array(bytes, from - start, until - from), from - offset);
  }
  return new Response(output, init);
}
