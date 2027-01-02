#!/usr/bin/env python3
"""Read-only Bitburner Remote API -> private GitHub diagnostics archive."""
import argparse
import asyncio
import base64
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote

from websockets.asyncio.server import serve

DEFAULT_REPO = "Cloudninjakip/nexus-diagnostics"
ARCHIVE = re.compile(r"nexus-diagnostics-v(?:\d+\.\d+\.\d+|unknown)-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}(?:-\d+)?\.txt\Z")
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\Z")
LIMIT = 5 * 1024 * 1024
LOG = logging.getLogger("nexus-bridge")


def validate_report(name, content):
    if not ARCHIVE.fullmatch(name) or not isinstance(content, str):
        raise ValueError("Invalid diagnostics filename or content")
    raw = content.encode("utf-8")
    if len(raw) > LIMIT:
        raise ValueError("Diagnostics file too large")
    report = json.loads(content)
    if (not isinstance(report, dict) or report.get("reportFile") != name
            or not isinstance(report.get("current"), dict)
            or not isinstance(report.get("timestamps"), dict)
            or not report["timestamps"].get("completedUTC")):
        raise ValueError("Not a completed NEXUS diagnostic")
    return raw


def atomic_write(path, data):
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)


async def rpc(ws, ident, method, params):
    await ws.send(json.dumps({"jsonrpc": "2.0", "id": ident, "method": method, "params": params}))
    # Ignore unrelated messages; do not accept a reply for a different request.
    async with asyncio.timeout(20):
        while True:
            response = json.loads(await ws.recv())
            if not isinstance(response, dict) or response.get("id") != ident:
                continue
            if response.get("error") is not None:
                raise RuntimeError("Remote API rejected " + method)
            return response.get("result")


class Bridge:
    def __init__(self, repo, state, poll=30):
        if not REPO.fullmatch(repo):
            raise ValueError("Repository must be owner/name")
        self.repo = repo
        self.state = state
        self.outbox = state / "reports"
        self.sent = state / "uploaded" / repo.replace("/", "__")
        self.poll = poll
        self.client = asyncio.Lock()
        for directory in (self.state, self.outbox, self.sent):
            directory.mkdir(parents=True, exist_ok=True, mode=0o700)

    async def game(self, ws):
        if self.client.locked():
            await ws.close(code=1013, reason="One Bitburner connection at a time")
            return
        async with self.client:
            LOG.info("Bitburner connected")
            ident = 0
            try:
                while True:
                    ident += 1
                    names = await rpc(ws, ident, "getFileNames", {"server": "home"})
                    if not isinstance(names, list):
                        raise ValueError("Unexpected file list")
                    for name in sorted({n for n in names if isinstance(n, str) and ARCHIVE.fullmatch(n)}):
                        path = self.outbox / name
                        if path.exists():
                            continue
                        try:
                            ident += 1
                            content = await rpc(ws, ident, "getFile", {"server": "home", "filename": name})
                            data = validate_report(name, content)
                            atomic_write(path, data)
                            LOG.info("Retrieved %s", name)
                        except (ValueError, RuntimeError) as e:
                            LOG.warning("Skipped %s: %s", name, e)
                    await asyncio.sleep(self.poll)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                LOG.info("Bitburner disconnected or unavailable (%s); waiting for reconnect", type(e).__name__)

    async def api(self, endpoint, method="GET", payload=None, allow_missing=False):
        cmd = ["gh", "api", "--hostname", "github.com", "--method", method, endpoint]
        if payload is not None:
            cmd += ["--input", "-"]
        proc = await asyncio.create_subprocess_exec(*cmd, stdin=asyncio.subprocess.PIPE,
                                                   stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
        try:
            out, err = await asyncio.wait_for(proc.communicate(
                json.dumps(payload).encode() if payload is not None else None), 90)
        except (TimeoutError, asyncio.CancelledError):
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            raise
        if proc.returncode:
            if allow_missing and b"HTTP 404" in err:
                return None
            # Avoid dumping potentially sensitive API response text to logs.
            raise RuntimeError("GitHub request failed; check gh auth status and repository access")
        return json.loads(out)

    async def ensure_private(self):
        meta = await self.api("repos/" + self.repo)
        if (meta.get("private") is not True or meta.get("visibility") != "private"
                or meta.get("full_name", "").lower() != self.repo.lower()):
            raise RuntimeError("Refusing upload: destination must be the specified PRIVATE repository")

    async def upload(self, path):
        await self.ensure_private()  # Fail closed on every upload attempt.
        data = validate_report(path.name, path.read_bytes().decode("utf-8"))
        digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        endpoint = "repos/" + self.repo + "/contents/reports/" + quote(path.name, safe="")
        existing = await self.api(endpoint, allow_missing=True)
        if existing is not None:
            if existing.get("sha") != digest:
                raise RuntimeError("Remote filename conflict; refusing to overwrite")
        else:
            await self.api(endpoint, "PUT", {"message": "NEXUS diagnostic: " + path.name,
                                            "content": base64.b64encode(data).decode("ascii")})
        atomic_write(self.sent / path.name, digest.encode("ascii"))
        LOG.info("Archived %s in private repository", path.name)

    async def uploader(self):
        while True:
            for path in sorted(self.outbox.glob("*.txt")):
                if not ARCHIVE.fullmatch(path.name) or (self.sent / path.name).exists():
                    continue
                try:
                    await self.upload(path)
                except asyncio.CancelledError:
                    raise
                except Exception as e:
                    LOG.warning("Upload deferred for %s: %s", path.name, e)
                    break
            await asyncio.sleep(self.poll)

    async def run(self, port):
        async with serve(self.game, "127.0.0.1", port, max_size=LIMIT * 2, ping_interval=20):
            LOG.info("Listening locally on 127.0.0.1:%d; connect Bitburner Remote API", port)
            await self.uploader()


def install_service(repo, port):
    if not REPO.fullmatch(repo):
        raise ValueError("Invalid repository")
    if subprocess.run(["gh", "auth", "status", "--hostname", "github.com"]).returncode:
        raise RuntimeError("Authenticate with gh auth login first")
    asyncio.run(Bridge(repo, Path.home() / ".local/state/nexus-bridge").ensure_private())
    src = Path(__file__).resolve()
    folder = Path.home() / ".local/share/nexus-bridge"
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / "nexus-diagnostics-bridge.py"
    if src != dest:
        atomic_write(dest, src.read_bytes())
    unit_path = Path.home() / ".config/systemd/user/nexus-bridge.service"
    unit_path.parent.mkdir(parents=True, exist_ok=True)
    # %h is resolved by systemd; repository name and numeric port are validated.
    unit = f"""[Unit]
Description=NEXUS diagnostics bridge to private GitHub
After=default.target

[Service]
Type=simple
ExecStart=/usr/bin/python3 "%h/.local/share/nexus-bridge/nexus-diagnostics-bridge.py" --repo {repo} --port {port}
Restart=on-failure
RestartSec=10
UMask=0077
NoNewPrivileges=yes

[Install]
WantedBy=default.target
"""
    # Avoid After=default.target combined with WantedBy=default.target dependency cycle.
    unit = unit.replace("After=default.target\n", "")
    atomic_write(unit_path, unit.encode())
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "nexus-bridge.service"], check=True)
    subprocess.run(["systemctl", "--user", "restart", "nexus-bridge.service"], check=True)
    print("Installed. Set Bitburner Remote API hostname=127.0.0.1, port=" + str(port) + " and Connect.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--port", type=int, default=12526)
    parser.add_argument("--state", type=Path, default=Path.home() / ".local/state/nexus-bridge")
    parser.add_argument("--poll", type=int, default=30)
    parser.add_argument("--install-service", action="store_true")
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535 or not 5 <= args.poll <= 3600:
        parser.error("port must be 1024–65535 and poll must be 5–3600 seconds")
    os.umask(0o077)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if args.install_service:
        install_service(args.repo, args.port)
    else:
        asyncio.run(Bridge(args.repo, args.state, args.poll).run(args.port))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
