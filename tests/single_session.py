"""Run against disposable local Wrangler with the same setup as movement.py."""
import asyncio
import json
import uuid
import websockets
from movement import HOST, lobby


async def main():
    credentials = dict(name="solo" + uuid.uuid4().hex[:8], password=uuid.uuid4().hex)
    cookie = lobby("signup", **credentials)[1]
    other = lobby("login", **credentials)[1]
    assert cookie != other
    code = lobby("create", cookie, title="Single session")[0]["code"]

    async def connect(key):
        return await websockets.connect("ws://" + HOST + "/parties/main/" + code,
                                        additional_headers={"Cookie": key}, proxy=None)

    async def attempt(key):
        ws = await connect(key)
        try:
            frame = json.loads(await asyncio.wait_for(ws.recv(), 5))
            assert frame["t"] == "snapshot" and len(frame["players"]) == 1
            return ws
        except websockets.ConnectionClosed:
            assert (ws.close_code, ws.close_reason) == (4003, "Already in room")

    results = await asyncio.gather(attempt(cookie), attempt(cookie), attempt(other))
    active, = [ws for ws in results if ws is not None]
    await active.send(json.dumps(dict(t="gate", outside=True)))
    await active.send(json.dumps(dict(t="sit", seat=8)))
    async with asyncio.timeout(5):
        while True:
            frame = json.loads(await active.recv())
            if frame["t"] == "snapshot" and frame["seatedCount"]:
                assert frame["seats"][8] == frame["you"] and len(frame["roster"]) == 1
                break
    assert await attempt(other) is None
    await active.close()
    replacement = await attempt(cookie)
    assert replacement
    await replacement.close()
    print("Three simultaneous joins, two logins, pond seat and re-entry passed")


if __name__ == "__main__":
    asyncio.run(main())
