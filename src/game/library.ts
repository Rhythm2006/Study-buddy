import {
  CLIENT_ID_RE,
  type BookComment,
  type BookDetail,
  type BookSummary,
} from "../../shared/books";

/** anonymous, stable per-browser id used for ratings, notes and "my upload" */
const CLIENT_KEY = "cozy-study:client";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getClientId(): string {
  let id = localStorage.getItem(CLIENT_KEY) ?? "";
  if (!CLIENT_ID_RE.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

function base(room: string) {
  return `/api/rooms/${encodeURIComponent(room)}/books`;
}

async function parse<T>(res: Response): Promise<T> {
  let data: { error?: string; code?: string } | null = null;
  try {
    data = (await res.json()) as { error?: string; code?: string };
  } catch {
    /* not json */
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `request failed (${res.status})`, res.status, data?.code);
  }
  return data as T;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError("the room server is unreachable", 0);
  }
  return parse<T>(res);
}

export async function listBooks(room: string): Promise<BookSummary[]> {
  const data = await request<{ books: BookSummary[] }>(
    `${base(room)}?clientId=${encodeURIComponent(getClientId())}`,
  );
  return data.books;
}

export function getBookDetail(room: string, bookId: string): Promise<BookDetail> {
  return request<BookDetail>(
    `${base(room)}/${encodeURIComponent(bookId)}?clientId=${encodeURIComponent(getClientId())}`,
  );
}

export function rateBook(
  room: string,
  bookId: string,
  stars: number,
  name: string,
): Promise<{ ok: true; ratingAvg: number; ratingCount: number; myRating: number }> {
  return request(`${base(room)}/${encodeURIComponent(bookId)}/rating`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId: getClientId(), name, stars }),
  });
}

export async function addComment(
  room: string,
  bookId: string,
  body: string,
  name: string,
  look: number,
): Promise<BookComment> {
  const data = await request<{ ok: true; comment: BookComment }>(
    `${base(room)}/${encodeURIComponent(bookId)}/comments`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: getClientId(), name, look, body }),
    },
  );
  return data.comment;
}

export async function deleteComment(
  room: string,
  bookId: string,
  commentId: string,
  name: string,
): Promise<void> {
  await request(`${base(room)}/${encodeURIComponent(bookId)}/comments/${encodeURIComponent(commentId)}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId: getClientId(), name }),
  });
}

export async function deleteBook(room: string, bookId: string, name: string): Promise<void> {
  await request(`${base(room)}/${encodeURIComponent(bookId)}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId: getClientId(), name }),
  });
}

/** fetches the PDF bytes; the server refuses unless the shared timer is on a break */
export async function downloadBook(room: string, bookId: string): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetch(`${base(room)}/${encodeURIComponent(bookId)}/file`);
  } catch {
    throw new ApiError("the room server is unreachable", 0);
  }
  if (!res.ok) {
    let data: { error?: string; code?: string } | null = null;
    try {
      data = (await res.json()) as { error?: string; code?: string };
    } catch {
      /* not json */
    }
    throw new ApiError(data?.error || "couldn't open the book", res.status, data?.code);
  }
  return res.arrayBuffer();
}

export interface UploadInput {
  file: File;
  title: string;
  author: string;
  name: string;
}

/** multipart upload via XHR so the progress bar is real */
export function uploadBook(
  room: string,
  input: UploadInput,
  onProgress?: (fraction: number) => void,
): Promise<BookSummary> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", input.file, input.file.name);
    form.append("title", input.title);
    form.append("author", input.author);
    form.append("name", input.name);
    form.append("clientId", getClientId());

    const xhr = new XMLHttpRequest();
    xhr.open("POST", base(room));
    xhr.responseType = "text";
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) onProgress?.(ev.loaded / ev.total);
    };
    xhr.onerror = () => reject(new ApiError("couldn't reach the room server", 0));
    xhr.onload = () => {
      let data: { book?: BookSummary; error?: string; code?: string } | null = null;
      try {
        data = JSON.parse(xhr.responseText) as { book?: BookSummary; error?: string; code?: string };
      } catch {
        /* not json */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.book) {
        resolve(data.book);
      } else {
        reject(new ApiError(data?.error || `upload failed (${xhr.status})`, xhr.status, data?.code));
      }
    };
    xhr.send(form);
  });
}
