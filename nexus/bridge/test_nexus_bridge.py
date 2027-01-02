import asyncio
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import AsyncMock
from websockets.asyncio.client import connect
from websockets.asyncio.server import serve

spec = importlib.util.spec_from_file_location("bridge", Path(__file__).with_name("nexus-diagnostics-bridge.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
NAME = "nexus-diagnostics-v3.1.16-2027-01-01_20-00-00-001.txt"
CONTENT = json.dumps({"reportFile": NAME, "current": {"cash": 100},
                      "timestamps": {"completedUTC": "2027-01-02T01:00:00Z"}})

class BridgeTests(unittest.IsolatedAsyncioTestCase):
    async def test_read_only_remote_and_private_upload(self):
        with tempfile.TemporaryDirectory() as tmp:
            b = mod.Bridge("Owner/Private", Path(tmp), 5)
            async with serve(b.game, "127.0.0.1", 0) as server:
                port = server.sockets[0].getsockname()[1]
                async with connect(f"ws://127.0.0.1:{port}") as socket:
                    req = json.loads(await socket.recv())
                    self.assertEqual(req["method"], "getFileNames")
                    await socket.send(json.dumps({"jsonrpc":"2.0","id": req["id"], "result": ["secret.txt", NAME, "../" + NAME]}))
                    req = json.loads(await socket.recv())
                    self.assertEqual(req["method"], "getFile")
                    self.assertEqual(req["params"]["filename"], NAME)
                    await socket.send(json.dumps({"jsonrpc":"2.0","id":req["id"],"result":CONTENT}))
                    for _ in range(100):
                        if (b.outbox / NAME).exists():
                            break
                        await asyncio.sleep(.01)
                    self.assertEqual((b.outbox / NAME).read_text(), CONTENT)
                # Stop the poll loop promptly on closing the server.
            private = {"private":True,"visibility":"private","full_name":"Owner/Private"}
            b.api = AsyncMock(side_effect=[private, None, {"content": {}}])
            await b.upload(b.outbox / NAME)
            self.assertEqual(b.api.await_args_list[2].args[1], "PUT")
            self.assertTrue((b.sent / NAME).exists())
            # A public destination must never receive a write.
            b.api = AsyncMock(return_value={"private":False,"visibility":"public","full_name":"Owner/Private"})
            with self.assertRaisesRegex(RuntimeError, "Refusing upload"):
                await b.upload(b.outbox / NAME)
            self.assertEqual(b.api.await_count, 1)
            # Existing identical data is deduplicated; differing data is untouched.
            raw = CONTENT.encode()
            sha = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
            b.api = AsyncMock(side_effect=[private, {"sha":sha}])
            await b.upload(b.outbox / NAME)
            self.assertEqual(b.api.await_count, 2)
            b.api = AsyncMock(side_effect=[private, {"sha":"different"}])
            with self.assertRaisesRegex(RuntimeError, "conflict"):
                await b.upload(b.outbox / NAME)
            self.assertEqual(b.api.await_count, 2)

    async def test_validation(self):
        self.assertEqual(mod.validate_report(NAME, CONTENT), CONTENT.encode())
        for name, content in [("../"+NAME, CONTENT), ("nexus-settings.txt", CONTENT), (NAME, "{}"), (NAME, "not json")]:
            with self.assertRaises(ValueError):
                mod.validate_report(name, content)

if __name__ == "__main__":
    unittest.main()
