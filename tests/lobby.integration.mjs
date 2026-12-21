// Run against a disposable local Wrangler instance. Never point this test at production.
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
const origin = "http://localhost:" + Number(process.env.LOBBY_PORT || 8787);
function account() {
  let cookie = "";
  const name = "User" + randomUUID().slice(0, 8),
    password = randomUUID();
  async function request(path, options = {}) {
    const response = await fetch(origin + path, { ...options, headers: { ...options.headers, cookie } });
    if (response.headers.has("Set-Cookie")) cookie = response.headers.get("Set-Cookie").split(";")[0];
    return response;
  }
  async function api(action, data = {}, status = 200) {
    const response = await request("/api/lobby", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...data }),
    });
    assert.equal(response.status, status, action);
    return response.json();
  }
  return { name, password, api, request };
}
test("private membership gates PDF access and identity, even with a valid code", async () => {
  const a = account(),
    b = account();
  const owner = (await a.api("signup", a)).user;
  const guest = (await b.api("signup", b)).user;
  const { code } = await a.api("create", { title: "Private test" });
  const path = "/api/rooms/" + code + "/books";
  assert.equal(
    (await b.api("home")).rooms.some((r) => r.code === code),
    false,
  );
  await b.api("join", { code }, 403);
  assert.equal((await b.request(path)).status, 403);
  const { invite } = await a.api("manage", { code });
  await b.api("join", { code, invite });
  await b.api("manage", { code }, 403);
  const form = new FormData();
  form.set("file", new Blob(["%PDF-1.4\n" + "a".repeat(1100000)]), "test.pdf");
  form.set("clientId", owner.id);
  const response = await b.request(path, { method: "POST", body: form });
  assert.equal(response.status, 201);
  const { book } = await response.json();
  assert.equal(book.uploaderName, b.name);
  const item = path + "/" + book.id;
  const attempted = await a.request(item, { method: "DELETE", body: JSON.stringify({ clientId: guest.id }) });
  assert.equal(attempted.status, 400);
  await a.api("block", { code, uid: guest.id });
  assert.equal((await b.request(item + "/file")).status, 403);
  await b.api("join", { code, invite }, 403);
  await a.api("restore", { code, uid: guest.id });
  assert.equal((await b.request(item, { method: "DELETE", body: "{}" })).status, 200);
  await b.api("logout");
  assert.equal((await b.request(path)).status, 403);
  await b.api("login", { name: b.name, password: randomUUID() }, 401);
  await b.api("login", b);
  assert.equal((await b.request(path)).status, 200);
  const pub = await a.api("create", { title: "Public test", mode: "public" });
  assert.ok((await b.api("home")).rooms.some((r) => r.code === pub.code));
  await b.api("join", { code: pub.code });
});

test("world is fixed by the room creator for all guests", async () => {
  const a = account(), b = account();
  await a.api("signup", a);
  await b.api("signup", b);
  for (const world of ["night", "sakura"]) {
    const { code } = await a.api("create", { title: world, mode: "public", world: world === "night" ? world : undefined });
    const listed = (await b.api("home")).rooms.find(r => r.code === code);
    assert.equal(listed.world, world);
    const joined = await b.api("join", { code, world: world === "night" ? "sakura" : "night" });
    assert.equal(joined.world, world);
  }
});

test("only the owner can delete a room and old invites stop working", async () => {
  const owner = account(), guest = account();
  await owner.api("signup", owner);
  await guest.api("signup", guest);
  for (const world of ["night", "sakura"]) {
    const { code } = await owner.api("create", { title: "Delete test", world });
    const { invite } = await owner.api("manage", { code });
    await guest.api("join", { code, invite });
    await guest.api("delete", { code }, 403);
    await owner.api("delete", { code });
    for (const user of [owner, guest]) {
      assert.ok(!(await user.api("home")).rooms.some(r => r.code === code));
      await user.api("join", { code, invite }, 404);
    }
  }
});
