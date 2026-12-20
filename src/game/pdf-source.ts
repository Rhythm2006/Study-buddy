import { cachedRange, saveRange } from "./pdf-cache";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ApiError } from "./library";

const CHUNK = 256 * 1024;

export async function loadPdfJs() {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdf;
}

// Keep only the last immutable book in this tab. PDF.js transfers buffers to
// its worker, so pass copies and keep the originals for authorized reopens.
let cached: { url: string; size: number; chunks: Map<number, Uint8Array> } | undefined;

async function fetchPdf(url: string, signal: AbortSignal, range?: string) {
  const response = await fetch(url, {
    signal,
    method: range ? "GET" : "HEAD",
    headers: range ? { Range: range } : {},
    cache: "no-store",
  });
  if (response.status === 503) {
    throw new ApiError("book temporarily unavailable — try again in a moment", 503);
  }
  if (!response.ok) {
    throw new ApiError("couldn't load the book — try again", response.status,
      response.status === 403 ? "break-only" : undefined);
  }
  return response;
}

export async function openPdf(
  url: string,
  size: number,
  controller: AbortController,
  fail: (error: unknown) => void,
  progress: (loaded: number) => void,
) {
  const { signal } = controller;
  if (cached?.url !== url || cached.size !== size) {
    cached = { url, size, chunks: new Map() };
  }
  const { chunks } = cached;
  const cacheKey = `${document.body.dataset.user}:${url}:${size}`;

  async function getBytes(begin: number, end: number) {
    const saved = chunks.get(begin) ?? await cachedRange(cacheKey, begin, end - begin);
    signal.throwIfAborted();
    if (saved?.length === end - begin) {
      // A cold GET checks access itself. A cached open must do so explicitly.
      if (begin === 0) await fetchPdf(url, signal);
      chunks.set(begin, saved);
      return saved.slice();
    }
    const res = await fetchPdf(url, signal, `bytes=${begin}-${end - 1}`);
    const expected = `bytes ${begin}-${end - 1}/${size}`;
    if (res.status !== 206 || res.headers.get("Content-Range") !== expected) {
      throw new ApiError("unexpected PDF range — try reopening the book", res.status);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length !== end - begin) throw new ApiError("incomplete book download", 0);
    chunks.set(begin, bytes);
    void saveRange(cacheKey, begin, bytes);
    return bytes.slice();
  }

  let loaded = 0;
  async function read(begin: number, end: number) {
    const bytes = await getBytes(begin, end);
    loaded += bytes.length;
    progress(loaded);
    return bytes;
  }

  const [pdf, first] = await Promise.all([loadPdfJs(), read(0, Math.min(CHUNK, size))]);
  signal.throwIfAborted();
  if (first.length === size) return pdf.getDocument({ data: first });

  class BookTransport extends pdf.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      void read(begin, end).then(bytes => {
        if (!signal.aborted) this.onDataRange(begin, bytes);
      }).catch(error => {
        if (!signal.aborted) fail(error);
      });
    }

    abort() {
      controller.abort();
    }
  }

  return pdf.getDocument({
    range: new BookTransport(size, first, true),
    rangeChunkSize: CHUNK,
    disableStream: true,
    disableAutoFetch: true,
  });
}

// Read slices directly from the selected File. Never use shelf URLs or the range cache.
export async function openLocalPdf(file: File, controller: AbortController, fail: (error: unknown) => void) {
  const { signal } = controller;
  const read = async (start: number, end: number) => {
    const bytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
    signal.throwIfAborted();
    return bytes;
  };
  const [pdf, first] = await Promise.all([loadPdfJs(), read(0, CHUNK)]);
  signal.throwIfAborted();
  if (first.length === file.size) return pdf.getDocument({ data: first });

  class LocalTransport extends pdf.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      void read(begin, end).then(bytes => this.onDataRange(begin, bytes)).catch(error => {
        if (!signal.aborted) fail(error);
      });
    }
    abort() {
      controller.abort();
    }
  }
  return pdf.getDocument({
    range: new LocalTransport(file.size, first, true),
    rangeChunkSize: CHUNK,
    disableStream: true,
    disableAutoFetch: true,
  });
}
