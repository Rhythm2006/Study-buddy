/** Room code lives in the URL so inviting someone is just sharing the link. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function resolveRoom(): string {
  const params = new URLSearchParams(location.search);
  let code = (params.get("room") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  if (!code) {
    code = Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
    params.set("room", code);
    history.replaceState(null, "", `${location.pathname}?${params.toString()}${location.hash}`);
  }
  return code;
}
