import test from "node:test";
import assert from "node:assert/strict";
import { invite } from "../shared/jam.ts";

test("Spotify invites preserve query strings and reject unrelated destinations", () => {
  for (const url of ["https://spotify.link/abc123", "https://open.spotify.com/socialsession/abc?si=abc"]) {
    assert.equal(invite(url), url);
  }
  for (const url of [null, "javascript:alert(1)", "https://spotify.link.example.org/a",
    "https://open.spotify.com/track/abc", "http://spotify.link/abc", "https://me@spotify.link/a"]) {
    assert.equal(invite(url), "");
  }
});
