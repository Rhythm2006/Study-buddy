export type Jam = { host: string; url: string };
export function invite(raw: unknown) {
  if (typeof raw !== "string" || raw.length > 512) return "";
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port) return "";
    if (
      (u.hostname === "spotify.link" && /^\/[a-zA-Z0-9_-]+$/.test(u.pathname)) ||
      (u.hostname === "open.spotify.com" && /^\/(socialsession|jam)\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname))
    )
      return u.href;
  } catch {}
  return "";
}
