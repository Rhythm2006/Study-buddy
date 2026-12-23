import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { openLocalPdf, openPdf } from "./pdf-source";
import { ApiError, bookUrl } from "./library";

export interface ReaderBook {
  size: number;
  id: string;
  title: string;
  author: string;
}

type PdfJs = typeof import("pdfjs-dist");
type LoadingTask = ReturnType<PdfJs["getDocument"]>;

const PAGE_KEY = (bookId: string) => `cozy-study:page:${bookId}`;
const FALLBACK_WIDTH = 620;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}

function savedPage(bookId: string): number {
  const n = Number(localStorage.getItem(PAGE_KEY(bookId)) ?? "1");
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

function savePage(bookId: string, page: number) {
  localStorage.setItem(PAGE_KEY(bookId), String(page));
}

/** full-screen PDF.js reader. Shared books download during breaks. Local files stay on this device. */
export class Reader {
  /** fired when a document is actually open (presence: others see 📖) */
  onReadStart: (title: string) => void = () => {};
  onReadEnd: () => void = () => {};
  onPageTurn: () => void = () => {};

  private root = el<HTMLDivElement>("reader-modal");
  private titleEl = el<HTMLElement>("reader-title");
  private authorEl = el<HTMLElement>("reader-author");
  private pagesEl = el<HTMLElement>("reader-pages");
  private viewEl = el<HTMLDivElement>("reader-view");
  private canvas = el<HTMLCanvasElement>("reader-canvas");
  private statusEl = el<HTMLDivElement>("reader-status");
  private bannerEl = el<HTMLDivElement>("reader-banner");
  private prevBtn = el<HTMLButtonElement>("reader-prev");
  private nextBtn = el<HTMLButtonElement>("reader-next");
  private zoomOutBtn = el<HTMLButtonElement>("reader-zoom-out");
  private zoomInBtn = el<HTMLButtonElement>("reader-zoom-in");
  private closeBtn = el<HTMLButtonElement>("reader-close");

  private book: ReaderBook | null = null;
  private doc: PDFDocumentProxy | null = null;
  /** the pdf.js loading task (owns the worker port + document lifetime in v6) */
  private task: LoadingTask | null = null;
  private renderTask: RenderTask | null = null;
  private controller: AbortController | null = null;
  private page = 1;
  private zoom = 1;
  private seq = 0;
  private announced = false;
  private breakActive = true;
  private resizeTimer: number | null = null;

  constructor() {
    this.prevBtn.addEventListener("click", () => this.turn(-1));
    this.nextBtn.addEventListener("click", () => this.turn(1));
    this.zoomOutBtn.addEventListener("click", () => this.zoomBy(1 / 1.15));
    this.zoomInBtn.addEventListener("click", () => this.zoomBy(1.15));
    this.closeBtn.addEventListener("click", () => this.close());
    window.addEventListener("resize", () => {
      if (!this.isOpen || !this.doc) return;
      if (this.resizeTimer !== null) window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => void this.render(), 180);
    });
  }

  get isOpen() {
    return !this.root.classList.contains("hidden");
  }

  private local = false;
  get isLocal() { return this.local; }

  openLocal(file: File) {
    return this.load({ title: file.name, id: "", size: file.size, author: "" }, "", file);
  }

  open(book: ReaderBook, room: string) {
    return this.load(book, room);
  }

  private async load(book: ReaderBook, room: string, file?: File) {
    this.teardown();
    this.seq += 1;
    const seq = this.seq;

    this.local = !!file;
    this.book = book;
    this.page = 1;
    this.zoom = 1;
    this.announced = false;
    this.titleEl.textContent = book.title;
    this.authorEl.textContent = file ? "Private PDF · only you can see this file" : book.author ? `by ${book.author}` : "";
    this.pagesEl.textContent = "– / –";
    this.root.classList.remove("hidden");
    this.bannerEl.classList.add("hidden");
    this.setControls(false);
    this.canvas.classList.add("hidden");
    this.statusEl.classList.remove("hidden");
    this.statusEl.textContent = "opening book…";
    window.addEventListener("keydown", this.onKey, true);

    try {
      const controller = new AbortController();
      this.controller = controller;
      const task = file ? await openLocalPdf(file, controller, error => {
        if (seq === this.seq) this.showError(error);
      }) : await openPdf(
        bookUrl(room, book.id), book.size, controller,
        error => {
          if (seq === this.seq) this.showError(error);
        },
        loaded => {
          if (seq === this.seq) {
            this.statusEl.textContent = `opening book… ${Math.ceil(loaded / 1024)} of ${Math.ceil(book.size / 1024)} KB loaded`;
          }
        },
      );
      if (seq !== this.seq) {
        void task.destroy().catch(() => {});
        return;
      }
      this.task = task;
      const doc = await task.promise;
      if (seq !== this.seq) {
        void task.destroy().catch(() => {});
        return;
      }
      this.doc = doc;
      this.page = file ? 1 : Math.min(Math.max(1, savedPage(book.id)), doc.numPages);
      this.zoom = 1;
      this.statusEl.classList.add("hidden");
      this.canvas.classList.remove("hidden");
      this.setControls(true);
      this.announced = true;
      this.onReadStart(file ? "a private PDF" : book.title);
      await this.render();
    } catch (err) {
      if (seq !== this.seq) return;
      this.showError(err);
    }
  }

  close() {
    if (!this.isOpen) return;
    this.seq += 1;
    window.removeEventListener("keydown", this.onKey, true);
    this.teardown();
    this.book = null;
    this.local = false;
    this.titleEl.textContent = "";
    this.authorEl.textContent = "";
    this.canvas.width = this.canvas.height = 0;
    this.root.classList.add("hidden");
    this.bannerEl.classList.add("hidden");
    this.zoom = 1;
    if (this.announced) {
      this.announced = false;
      this.onReadEnd();
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  }

  /** cancel any in-flight render and release the pdf.js document/worker */
  private teardown() {
    this.controller?.abort();
    this.controller = null;
    if (this.renderTask) {
      try {
        this.renderTask.cancel();
      } catch {
        /* already finished */
      }
      this.renderTask = null;
    }
    if (this.task) {
      void this.task.destroy().catch(() => {});
      this.task = null;
    }
    this.doc = null;
  }

  /** called as the shared timer changes; only shows a nudge, never yanks the page away */
  setBreakActive(active: boolean) {
    if (this.breakActive === active) return;
    this.breakActive = active;
    if (!this.isOpen) return;
    this.bannerEl.classList.toggle("hidden", active || this.local);
  }

  private turn(delta: number) {
    const doc = this.doc;
    if (!doc) return;
    const next = Math.min(doc.numPages, Math.max(1, this.page + delta));
    if (next === this.page) return;
    this.page = next;
    if (!this.local) savePage(this.book!.id, next);
    this.onPageTurn();
    void this.render();
  }

  private zoomBy(factor: number) {
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor));
    if (this.doc) void this.render();
  }

  private async render() {
    const doc = this.doc;
    if (!doc) return;
    if (this.renderTask) {
      try {
        this.renderTask.cancel();
      } catch {
        /* already done */
      }
      this.renderTask = null;
    }
    let page;
    try {
      page = await doc.getPage(this.page);
    } catch (error) {
      if (this.doc === doc) this.showError(error);
      return;
    }
    if (this.doc !== doc || this.page !== page.pageNumber) return;

    const base = page.getViewport({ scale: 1 });
    const available = Math.max(280, Math.min(this.viewEl.clientWidth - 28 || FALLBACK_WIDTH, 920));
    const scale = (available / base.width) * this.zoom;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: scale * dpr });
    const canvas = this.canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
    canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const task = page.render({ canvas, canvasContext: ctx, viewport });
    this.renderTask = task;
    try {
      await task.promise;
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name !== "RenderingCancelledException") console.warn("pdf page render failed", err);
    }
    if (this.renderTask === task) this.renderTask = null;
    if (this.doc !== doc || this.page !== page.pageNumber) return;
    this.updatePages();
    if ((this.local || this.breakActive) && this.page < doc.numPages) {
      void doc.getPage(this.page + 1).catch(() => {});
    }
  }

  private updatePages() {
    const total = this.doc?.numPages ?? 0;
    this.pagesEl.textContent = total ? `${this.page} / ${total}` : "– / –";
    this.prevBtn.disabled = !total || this.page <= 1;
    this.nextBtn.disabled = !total || this.page >= total;
  }

  private setControls(enabled: boolean) {
    this.prevBtn.disabled = !enabled;
    this.nextBtn.disabled = !enabled;
    this.zoomInBtn.disabled = !enabled;
    this.zoomOutBtn.disabled = !enabled;
  }

  private showError(err: unknown) {
    this.seq += 1;
    this.teardown();
    this.canvas.classList.add("hidden");
    this.setControls(false);
    this.statusEl.classList.remove("hidden");
    this.statusEl.textContent = readerError(err);
    if (this.announced) {
      this.announced = false;
      this.onReadEnd();
    }
  }

  private onKey = (ev: KeyboardEvent) => {
    if (!this.isOpen) return;
    // the reader owns the keyboard while it is open
    ev.stopPropagation();
    if (ev.key === "Escape") {
      ev.preventDefault();
      this.close();
      return;
    }
    if (ev.key === "ArrowLeft" || ev.key === "PageUp") {
      ev.preventDefault();
      this.turn(-1);
      return;
    }
    if (ev.key === "ArrowRight" || ev.key === "PageDown") {
      ev.preventDefault();
      this.turn(1);
      return;
    }
    if (ev.key === "+" || ev.key === "=") {
      ev.preventDefault();
      this.zoomBy(1.15);
      return;
    }
    if (ev.key === "-" || ev.key === "_") {
      ev.preventDefault();
      this.zoomBy(1 / 1.15);
    }
  };
}

function readerError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "break-only") return "books can only be read during a break";
    if (err.status === 404) return "this book isn't on the shelf anymore";
    return err.message;
  }
  const name = (err as { name?: string } | null)?.name;
  if (name === "PasswordException") return "this PDF is locked with a password — Study Buddy can't open it";
  return "couldn't open this PDF — it may be damaged";
}
