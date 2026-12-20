import { loadPdfJs } from "./pdf-source";
import {
  MAX_AUTHOR,
  MAX_BOOK_BYTES,
  MAX_NOTE,
  MAX_TITLE,
  spineColour,
  type BookComment,
  type BookDetail,
  type BookSummary,
  type LibraryEvent,
} from "../../shared/books";
import { LOOKS } from "./art/characters";
import {
  ApiError,
  addComment,
  deleteBook,
  deleteComment,
  getBookDetail,
  getClientId,
  listBooks,
  rateBook,
  uploadBook,
} from "./library";

export interface ShelfBook {
  size: number;
  id: string;
  title: string;
  author: string;
}

export interface ShelfHost {
  room: string;
  playerName(): string;
  look(): number;
  canRead(): boolean;
  openReader(book: ShelfBook): void;
  toast(text: string): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function stars(avg: number, count: number): string {
  if (!count) return "☆☆☆☆☆";
  const full = Math.max(1, Math.min(5, Math.round(avg)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

function fmtBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function timeAgo(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const hours = Math.round(m / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days <= 1 ? "yesterday" : `${days}d ago`;
}

function lookColour(look: number): string {
  const l = LOOKS[Math.abs(look | 0) % LOOKS.length];
  return l?.shirt ?? "#ffc98a";
}

/** the room's bookshelf: browse, upload, rate, leave notes, and open the reader */
export class Shelf {
  private root = el<HTMLDivElement>("shelf-modal");
  private closeBtn = el<HTMLButtonElement>("shelf-close");
  private noteEl = el<HTMLDivElement>("shelf-note");
  private errorEl = el<HTMLDivElement>("shelf-error");
  private listView = el<HTMLDivElement>("shelf-list-view");
  private detailView = el<HTMLDivElement>("shelf-detail-view");
  private listEl = el<HTMLDivElement>("shelf-list");
  private emptyEl = el<HTMLDivElement>("shelf-empty");
  private detailBody = el<HTMLDivElement>("shelf-detail-body");
  private backBtn = el<HTMLButtonElement>("shelf-back");

  private addForm = el<HTMLFormElement>("book-add");
  private fileInput = el<HTMLInputElement>("book-file");
  private fileBtn = el<HTMLButtonElement>("book-file-btn");
  private fileNameEl = el<HTMLSpanElement>("book-file-name");
  private titleInput = el<HTMLInputElement>("book-title");
  private authorInput = el<HTMLInputElement>("book-author");
  private uploadBtn = el<HTMLButtonElement>("book-upload-btn");
  private progressEl = el<HTMLProgressElement>("book-progress");
  private addErrorEl = el<HTMLDivElement>("book-error");

  private viewer: "list" | "detail" = "list";
  private books: BookSummary[] = [];
  private detail: BookDetail | null = null;
  private detailId: string | null = null;
  private canRead = false;
  private chosenFile: File | null = null;
  private uploading = false;
  private loadError = "";
  private addError = "";
  private detailError = "";
  private noteDraft = "";
  private reloadSeq = 0;
  private detailSeq = 0;
  private onKey = (ev: KeyboardEvent) => {
    if (!this.isOpen) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      this.close();
    }
  };

  constructor(private host: ShelfHost) {
    this.closeBtn.addEventListener("click", () => this.close());
    this.root.addEventListener("click", (ev) => {
      if (ev.target === this.root) this.close();
    });
    this.backBtn.addEventListener("click", () => this.showList());

    this.fileBtn.addEventListener("click", () => this.fileInput.click());
    this.fileInput.addEventListener("change", () => {
      const file = this.fileInput.files?.[0] ?? null;
      this.chooseFile(file);
    });
    this.addForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void this.submitUpload();
    });
    this.updateTimer(this.host.canRead());
  }

  get isOpen() {
    return !this.root.classList.contains("hidden");
  }

  open() {
    void loadPdfJs().catch(() => {}); // retry on Read if preloading fails
    this.viewer = "list";
    this.detailId = null;
    this.detail = null;
    this.loadError = "";
    this.detailError = "";
    this.addError = "";
    this.noteDraft = "";
    this.root.classList.remove("hidden");
    window.addEventListener("keydown", this.onKey, true);
    this.render();
    void this.reload();
    this.titleInput.value = "";
    this.authorInput.value = "";
    this.resetFile();
  }

  close() {
    window.removeEventListener("keydown", this.onKey, true);
    this.root.classList.add("hidden");
    this.detail = null;
    this.detailId = null;
    this.noteDraft = "";
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  }

  updateTimer(canRead: boolean) {
    if (this.canRead === canRead) return;
    this.canRead = canRead;
    if (this.isOpen) this.render();
  }

  onLibraryEvent(ev: LibraryEvent) {
    if (ev.actorId === getClientId()) return;
    this.host.toast(
      ev.kind === "added"
        ? `${ev.by} added “${ev.title}” to the shelf`
        : ev.kind === "removed"
          ? `${ev.by} took “${ev.title}” off the shelf`
          : ev.kind === "rated"
            ? `${ev.by} rated “${ev.title}”`
            : ev.kind === "commented"
              ? `${ev.by} left a note on “${ev.title}”`
              : `${ev.by} removed a note on “${ev.title}”`,
    );
    if (this.isOpen) void this.reload();
  }

  /* ---------------- data ---------------- */

  private async reload() {
    const seq = ++this.reloadSeq;
    try {
      const books = await listBooks(this.host.room);
      if (seq !== this.reloadSeq) return;
      this.books = books;
      this.loadError = "";
      if (this.detailId) await this.fetchDetail(this.detailId, seq);
    } catch (err) {
      if (seq !== this.reloadSeq) return;
      this.loadError = (err as Error).message;
    }
    if (seq === this.reloadSeq) this.render();
  }

  private async fetchDetail(bookId: string, reloadSeq?: number) {
    const seq = ++this.detailSeq;
    try {
      const detail = await getBookDetail(this.host.room, bookId);
      if (seq !== this.detailSeq || this.detailId !== bookId) return;
      if (reloadSeq !== undefined && reloadSeq !== this.reloadSeq) return;
      this.detail = detail;
      this.detailError = "";
    } catch (err) {
      if (seq !== this.detailSeq || this.detailId !== bookId) return;
      if (err instanceof ApiError && err.status === 404) {
        this.showList();
        this.host.toast("that book isn't on the shelf anymore");
        return;
      }
      this.detailError = (err as Error).message;
    }
  }

  private openDetail(bookId: string) {
    this.viewer = "detail";
    this.detailId = bookId;
    this.detail = null;
    this.detailError = "";
    this.noteDraft = "";
    this.render();
    void this.fetchDetail(bookId).then(() => {
      if (this.viewer === "detail") this.render();
    });
  }

  private showList() {
    this.viewer = "list";
    this.detailId = null;
    this.detail = null;
    this.detailError = "";
    this.noteDraft = "";
    this.render();
  }

  /* ---------------- rendering ---------------- */

  private render() {
    this.noteEl.textContent = this.canRead
      ? "it's break time — pick a book and read a few pages."
      : "reading opens during a break of the shared timer. until then: browse, add books, rate and leave notes.";
    this.noteEl.classList.toggle("break", this.canRead);

    this.listView.classList.toggle("hidden", this.viewer !== "list");
    this.detailView.classList.toggle("hidden", this.viewer !== "detail");

    this.errorEl.textContent = this.viewer === "detail" ? this.detailError : this.loadError;
    this.errorEl.classList.toggle("hidden", !(this.viewer === "detail" ? this.detailError : this.loadError));

    if (this.viewer === "list") this.renderList();
    else this.renderDetail();
  }

  private renderList() {
    this.listEl.replaceChildren();
    this.emptyEl.classList.toggle("hidden", this.books.length > 0 || !!this.loadError);
    for (const book of this.books) {
      const row = h("div", "book-row");

      const spine = h("span", "book-spine");
      spine.style.backgroundColor = spineColour(book.id);

      const main = h("div", "book-main");
      const title = h("button", "book-title", book.title);
      title.type = "button";
      title.addEventListener("click", () => this.openDetail(book.id));
      const meta = h(
        "div",
        "book-meta",
        `${book.author ? `by ${book.author} · ` : ""}added by ${book.uploaderName} · ${fmtBytes(book.size)}`,
      );
      const rate = h(
        "div",
        "book-rate",
        book.ratingCount
          ? `${stars(book.ratingAvg, book.ratingCount)} ${book.ratingAvg.toFixed(1)} · ${book.ratingCount} ${book.ratingCount === 1 ? "rating" : "ratings"}${book.commentCount ? ` · ${book.commentCount} ${book.commentCount === 1 ? "note" : "notes"}` : ""}`
          : `no ratings yet${book.commentCount ? ` · ${book.commentCount} ${book.commentCount === 1 ? "note" : "notes"}` : ""}`,
      );
      main.append(title, meta, rate);

      const actions = h("div", "book-actions");
      // "read" is only live during a break; clicking it early explains why instead of doing nothing
      const read = h("button", "btn ghost" + (this.canRead ? "" : " locked"), "read");
      read.type = "button";
      read.setAttribute("aria-disabled", String(!this.canRead));
      read.title = this.canRead ? `read ${book.title}` : "reading opens during breaks";
      read.addEventListener("click", () => this.host.openReader(book));
      const open = h("button", "btn ghost", "open");
      open.type = "button";
      open.addEventListener("click", () => this.openDetail(book.id));
      actions.append(read, open);

      row.append(spine, main, actions);
      this.listEl.appendChild(row);
    }
    this.renderAddState();
  }

  private renderDetail() {
    const active = document.activeElement;
    const restoreNoteFocus =
      active instanceof HTMLTextAreaElement && active.classList.contains("note-input");
    const selStart = restoreNoteFocus ? active.selectionStart : null;
    const selEnd = restoreNoteFocus ? active.selectionEnd : null;

    this.detailBody.replaceChildren();
    if (!this.detail) {
      this.detailBody.appendChild(
        h("div", "shelf-loading", this.detailError ? "couldn't open this book" : "opening…"),
      );
      return;
    }
    const { book, comments, mine } = this.detail;

    const head = h("div", "detail-head");
    const spine = h("span", "book-spine big");
    spine.style.backgroundColor = spineColour(book.id);
    const headText = h("div", "detail-head-text");
    headText.append(
      h("h2", "detail-title", book.title),
      h("div", "book-meta", book.author ? `by ${book.author}` : "author unknown"),
      h(
        "div",
        "book-meta",
        `added by ${book.uploaderName} · ${fmtBytes(book.size)} · ${timeAgo(book.createdAt)}`,
      ),
      h(
        "div",
        "book-rate",
        book.ratingCount
          ? `${stars(book.ratingAvg, book.ratingCount)} ${book.ratingAvg.toFixed(1)} · ${book.ratingCount} ${book.ratingCount === 1 ? "rating" : "ratings"}`
          : "no ratings yet",
      ),
    );
    head.append(spine, headText);

    const actions = h("div", "detail-actions");
    const read = h(
      "button",
      this.canRead ? "btn primary" : "btn ghost locked",
      this.canRead ? "read this book" : "read during breaks",
    );
    read.type = "button";
    read.setAttribute("aria-disabled", String(!this.canRead));
    read.title = this.canRead ? "open the reader" : "reading opens during breaks";
    read.addEventListener("click", () => this.host.openReader(book));
    actions.appendChild(read);
    if (!this.canRead) {
      actions.appendChild(h("span", "detail-hint", "the reader opens on the room's break"));
    }
    if (mine) {
      const remove = h("button", "btn ghost danger", "remove from shelf");
      remove.type = "button";
      remove.addEventListener("click", () => void this.removeBook(book));
      actions.appendChild(remove);
    }

    const rating = h("div", "detail-rating");
    rating.appendChild(h("span", "detail-label", "your rating"));
    const starRow = h("div", "stars");
    for (let i = 1; i <= 5; i++) {
      const b = h("button", "star" + (book.myRating && i <= book.myRating ? " on" : ""), "★");
      b.type = "button";
      b.title = `${i} star${i === 1 ? "" : "s"}`;
      b.setAttribute("aria-label", `${i} star${i === 1 ? "" : "s"}`);
      b.addEventListener("mouseenter", () => this.paintStars(starRow, i));
      b.addEventListener("focus", () => this.paintStars(starRow, i));
      b.addEventListener("click", () => void this.rate(book, i, starRow));
      starRow.appendChild(b);
    }
    starRow.addEventListener("mouseleave", () => this.paintStars(starRow, book.myRating ?? 0));
    rating.append(
      starRow,
      h(
        "span",
        "detail-hint",
        book.myRating ? `you rated it ${book.myRating} / 5 — tap to change` : "tap a star to rate",
      ),
    );

    const notes = h("div", "notes");
    notes.appendChild(h("h3", "notes-title", `notes${comments.length ? ` (${comments.length})` : ""}`));
    if (!comments.length) {
      notes.appendChild(h("p", "notes-empty", "no notes yet — leave the first one for the next reader."));
    } else {
      for (const c of comments) notes.appendChild(this.renderNote(c, book));
    }
    const form = h("form", "note-form");
    const area = h("textarea", "note-input");
    area.maxLength = MAX_NOTE;
    area.placeholder = "leave a note for the next reader…";
    area.value = this.noteDraft;
    area.addEventListener("input", () => {
      this.noteDraft = area.value;
    });
    const post = h("button", "btn primary", "post note");
    post.type = "submit";
    form.append(area, post);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void this.postNote(book, area.value);
    });
    notes.appendChild(form);

    this.detailBody.append(head, actions, rating, notes);

    if (restoreNoteFocus) {
      area.focus();
      if (selStart !== null && selEnd !== null) {
        area.setSelectionRange(selStart, selEnd);
      }
    }
  }

  private renderNote(c: BookComment, book: BookSummary): HTMLElement {
    const wrap = h("div", "note");
    const head = h("div", "note-head");
    const who = h("span", "note-who");
    const dot = h("span", "note-dot");
    dot.style.background = lookColour(c.authorLook);
    who.append(dot, h("b", "", c.authorName));
    const when = h("span", "note-when", timeAgo(c.createdAt));
    head.append(who, when);
    if (c.mine) {
      const del = h("button", "note-del", "remove");
      del.type = "button";
      del.addEventListener("click", () => void this.removeNote(book, c.id));
      head.appendChild(del);
    }
    wrap.append(head, h("p", "note-body", c.body));
    return wrap;
  }

  private paintStars(row: HTMLElement, value: number) {
    row.querySelectorAll<HTMLButtonElement>(".star").forEach((b, i) => {
      b.classList.toggle("on", i < value);
    });
  }

  /* ---------------- actions ---------------- */

  private async rate(book: BookSummary, starsWanted: number, row: HTMLElement) {
    this.paintStars(row, starsWanted);
    try {
      const res = await rateBook(this.host.room, book.id, starsWanted, this.host.playerName());
      const cached = this.books.find((b) => b.id === book.id);
      for (const target of [book, cached]) {
        if (!target) continue;
        target.ratingAvg = res.ratingAvg;
        target.ratingCount = res.ratingCount;
        target.myRating = res.myRating;
      }
      if (this.detail) {
        this.detail.book.ratingAvg = res.ratingAvg;
        this.detail.book.ratingCount = res.ratingCount;
        this.detail.book.myRating = res.myRating;
      }
      this.renderDetail();
    } catch (err) {
      this.detailError = (err as Error).message;
      this.render();
    }
  }

  private async postNote(book: BookSummary, body: string) {
    const text = body.trim();
    if (!text) {
      this.detailError = "write a note first";
      this.render();
      return;
    }
    try {
      await addComment(this.host.room, book.id, text, this.host.playerName(), this.host.look());
      this.noteDraft = "";
      this.detailError = "";
      await this.fetchDetail(book.id);
      this.render();
    } catch (err) {
      this.detailError = (err as Error).message;
      this.render();
    }
  }

  private async removeNote(book: BookSummary, commentId: string) {
    try {
      await deleteComment(this.host.room, book.id, commentId, this.host.playerName());
      this.detailError = "";
      await this.fetchDetail(book.id);
      this.render();
    } catch (err) {
      this.detailError = (err as Error).message;
      this.render();
    }
  }

  private async removeBook(book: BookSummary) {
    if (!window.confirm(`remove “${book.title}” from the shelf?`)) return;
    try {
      await deleteBook(this.host.room, book.id, this.host.playerName());
      this.host.toast(`“${book.title}” is off the shelf`);
      this.showList();
      await this.reload();
    } catch (err) {
      this.detailError = (err as Error).message;
      this.render();
    }
  }

  /* ---------------- uploading ---------------- */

  private chooseFile(file: File | null) {
    this.chosenFile = file;
    this.addError = "";
    if (file) {
      this.fileNameEl.textContent = `${file.name} · ${fmtBytes(file.size)}`;
      if (!this.titleInput.value.trim()) {
        this.titleInput.value = file.name.replace(/\.pdf$/i, "").replace(/_+/g, " ").slice(0, MAX_TITLE);
      }
    } else {
      this.resetFile();
    }
    this.renderAddState();
  }

  private resetFile() {
    this.chosenFile = null;
    this.fileInput.value = "";
    this.fileNameEl.textContent = `no file chosen · up to ${Math.round(MAX_BOOK_BYTES / (1024 * 1024))} MB`;
  }

  private renderAddState() {
    this.addErrorEl.textContent = this.addError;
    this.addErrorEl.classList.toggle("hidden", !this.addError);
    this.progressEl.classList.toggle("hidden", !this.uploading);
    this.uploadBtn.disabled = this.uploading;
    this.fileBtn.disabled = this.uploading;
    this.uploadBtn.textContent = this.uploading ? "uploading…" : "add to shelf";
  }

  private async submitUpload() {
    if (this.uploading) return;
    const file = this.chosenFile;
    this.addError = "";
    if (!file) {
      this.addError = "choose a PDF first";
      this.renderAddState();
      return;
    }
    if (file.size > MAX_BOOK_BYTES) {
      this.addError = `that PDF is too big — ${Math.round(MAX_BOOK_BYTES / (1024 * 1024))} MB max`;
      this.renderAddState();
      return;
    }
    this.uploading = true;
    this.progressEl.value = 0;
    this.renderAddState();
    try {
      const book = await uploadBook(
        this.host.room,
        {
          file,
          title: this.titleInput.value.trim().slice(0, MAX_TITLE),
          author: this.authorInput.value.trim().slice(0, MAX_AUTHOR),
          name: this.host.playerName(),
        },
        (fraction) => {
          this.progressEl.value = Math.round(fraction * 100);
        },
      );
      this.titleInput.value = "";
      this.authorInput.value = "";
      this.resetFile();
      this.host.toast(`“${book.title}” is on the shelf`);
      await this.reload();
    } catch (err) {
      this.addError = (err as Error).message;
    } finally {
      this.uploading = false;
      this.renderAddState();
    }
  }
}
