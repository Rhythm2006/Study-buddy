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
export async function servePdf(request: Request, bucket: R2Bucket, legacy: KVNamespace, key: string, size: number) {
  const headers = new Headers({
    "content-type": "application/pdf",
    "content-length": String(size),
    "accept-ranges": "bytes",
    "cache-control": "private, no-store, no-transform",
    "content-disposition": 'inline; filename="book.pdf"',
    "x-content-type-options": "nosniff",
  });
  // Reauthorize the tab's memory cache without reading storage.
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
  const object = await bucket.get(key, range ? { range } : undefined);
  if (object) return new Response(object.body, init);

  // Books uploaded before R2 have the same immutable key in KV.
  const bytes = await legacy.get(key, "arrayBuffer");
  if (!bytes) return Response.json({ error: "this book's file is missing from the shelf" }, { status: 404 });
  return new Response(range ? new Uint8Array(bytes, range.offset, range.length) : bytes, init);
}
