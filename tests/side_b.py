"""Run against disposable local Wrangler, with the same setup as movement.py."""
import asyncio
import json
import uuid

import websockets

from movement import HOST, lobby


async def send(ws, t, **fields):
    await ws.send(json.dumps(dict(t=t, **fields)))


async def until(ws, kind, check=lambda frame: True):
    async with asyncio.timeout(6):
        async for raw in ws:
            msg = json.loads(raw)
            if msg["t"] == kind and check(msg):
                return msg
    raise AssertionError("room closed")


async def main():
    a, b = [
        lobby("signup", name="DJ" + uuid.uuid4().hex[:8], password=uuid.uuid4().hex)[1]
        for _ in range(2)
    ]
    code = lobby("create", a, title="Side B", world="night", mode="public")[0]["code"]
    lobby("join", b, code=code)

    def connect(cookie):
        return websockets.connect(
            "ws://" + HOST + "/parties/main/" + code,
            additional_headers={"Cookie": cookie},
            proxy=None,
        )

    async with connect(a) as left, connect(b) as right:
        initial = await until(left, "snapshot")
        other = await until(right, "snapshot")
        assert len(initial["seats"]) == 8
        await send(left, "pad", pad=0)
        await send(right, "pad", pad=47)
        for client in (left, right):
            await until(client, "snapshot", lambda s: s["pattern"] == [1, 0, 32768])
        await send(left, "gate", outside=True)
        await until(left, "snapshot", lambda s: len(s["seats"]) == 9)
        await send(left, "move", outside=True, x=190, y=124, dir="up", moving=False)
        await send(left, "phone", to=other["you"], text="Pool?")
        received = await until(right, "phone")
        assert received["text"] == "Pool?" and received["from"] == initial["you"]
        await send(right, "phone", to=initial["you"], text="OK")
        assert (await until(left, "phone"))["text"] == "OK"
        await send(left, "sit", seat=8)
        await send(left, "tape", track=2)
        await send(right, "gate", outside=True)
        await until(right, "snapshot", lambda s: s.get("tape") == 2 and s["seats"][8] == initial["you"])
        await send(right, "sit", seat=8)
        await send(right, "sit", seat=7)
        joined = await until(left, "snapshot", lambda s: s["seatedCount"] == 2)
        assert joined["seats"][7:] == [other["you"], initial["you"]]
        assert joined["track"] == 0 and joined["tape"] == 2
        await send(left, "gate", outside=False)
        await until(right, "snapshot", lambda s: s["seats"][8] is None)
        print("Shared pattern, cross-floor text, pool seating, tape sync and lift passed")


asyncio.run(main())
