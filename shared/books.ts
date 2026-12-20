/** Shared bookshelf types, limits and validation rules — used by the client, the Worker and the Durable Object. */

export const MAX_BOOK_BYTES = 20 * 1024 * 1024; // 20 MB per PDF
export const MAX_BOOKS_PER_ROOM = 50;
export const MAX_TITLE = 80;
export const MAX_AUTHOR = 60;
export const MAX_NOTE = 500;
export const MAX_READING_TITLE = 80;

/** room codes are uppercase letters/digits (see src/game/room-code.ts) */
export const ROOM_CODE_RE = /^[A-Z0-9]{1,12}$/;
/** anonymous per-browser id (crypto.randomUUID) */
export const CLIENT_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
/** book ids and comment ids (crypto.randomUUID) */
export const BOOK_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

/** error code the API uses when someone tries to read outside a break */
export const BREAK_ONLY_CODE = "break-only";
export const BREAK_ONLY_MESSAGE = "books can only be read during a break";

export interface BookSummary {
  id: string;
  title: string;
  author: string;
  uploaderName: string;
  size: number;
  createdAt: number;
  /** average stars, 0 when nobody rated yet */
  ratingAvg: number;
  ratingCount: number;
  commentCount: number;
  /** this browser's rating, null if not rated */
  myRating: number | null;
}

export interface BookComment {
  id: string;
  bookId: string;
  authorName: string;
  authorLook: number;
  body: string;
  createdAt: number;
  /** true when written by this browser */
  mine: boolean;
}

export interface BookDetail {
  book: BookSummary;
  comments: BookComment[];
  /** true when this browser uploaded the book */
  mine: boolean;
}

export type LibraryEventKind = "added" | "removed" | "rated" | "commented" | "uncommented";

/** pushed over the room socket whenever the shelf changes */
export interface LibraryEvent {
  t: "library";
  kind: LibraryEventKind;
  /** clientId of whoever made the change (so they don't toast themselves) */
  actorId: string;
  by: string;
  title: string;
}

/** where the PDF bytes live in the BOOKS KV namespace */
export function bookKey(room: string, bookId: string): string {
  return `rooms/${room}/${bookId}.pdf`;
}

/** a stable, colourful spine colour for a book on the shelf UI */
export function spineColour(id: string): string {
  const palette = ["#c96f5a", "#d9a94e", "#6f8f6a", "#5f8fa8", "#8a6fa8", "#d07a8a", "#b96a3c", "#7aa8a0", "#3f6b63"];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}
