"""Local Wrangler smoke test. Requires Python 3.11+ and websockets 16.
Run with a disposable local Worker and fresh rate limits. Creates 16 test users.
"""
import asyncio
import json
import os
import urllib.request
import uuid
import websockets

HOST = "localhost:" + str(int(os.getenv("LOBBY_PORT", "8787")))


def lobby(action, cookie="", **fields):
    request = urllib.request.Request(
        "http://" + HOST + "/api/lobby",
        json.dumps(dict(action=action, **fields)).encode(),
        {"Content-Type": "application/json", "Cookie": cookie},
    )
    with urllib.request.urlopen(request) as res:
        return json.load(res), res.headers.get("Set-Cookie", "").split(";")[0]


async def main():
    count = 16
    cookies = [
        lobby("signup", name="bench" + uuid.uuid4().hex[:8], password=uuid.uuid4().hex)[1]
        for _ in range(count)
    ]
    code = lobby("create", cookies[0], title="Movement test")[0]["code"]
    invite = lobby("manage", cookies[0], code=code)[0]["invite"]
    for cookie in cookies[1:]:
        lobby("join", cookie, code=code, invite=invite)

    clients, readers = [], []
    viewers = set()
    positions = [dict() for _ in cookies]
    sizes = []

    async def receive(ws, i):
        async for raw in ws:
            sizes.append(len(raw.encode()))
            frame = json.loads(raw)
            if frame["t"] == "snapshot":
                positions[i] = {p["id"]:p["x"] for p in frame["players"]}
                if len(positions[i]) == count:
                    viewers.add(i)
            elif frame["t"] == "positions":
                for player, x, *_ in frame["moves"]:
                    positions[i][player] = x

    try:
        for i, cookie in enumerate(cookies):
            ws = await websockets.connect(
                f"ws://{HOST}/parties/main/{code}", additional_headers={"Cookie": cookie}, proxy=None
            )
            clients.append(ws)
            readers.append(asyncio.create_task(receive(ws, i)))
            await ws.send(json.dumps(dict(t="hello", compact=True, look=i % 8)))
        await asyncio.sleep(1)
        assert len(viewers) == count
        sizes.clear()
        for step in range(36):
            for i, ws in enumerate(clients):
                await ws.send(json.dumps(dict(t="move", x=50+step*3, y=155+i, dir="right", moving=step<35)))
            await asyncio.sleep(0.085)
        await asyncio.sleep(0.5)
        print(count, "connections,", len(sizes), "messages,", sum(sizes), "payload bytes")
        assert all(ws.close_code is None for ws in clients)
        assert all(len(p) == count and set(p.values()) == {155} for p in positions)
        assert len(sizes) < count * 75
    finally:
        await asyncio.gather(*(ws.close() for ws in clients))
        await asyncio.gather(*readers)


if __name__ == "__main__":
    asyncio.run(main())
