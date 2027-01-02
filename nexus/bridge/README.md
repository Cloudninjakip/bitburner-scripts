# NEXUS diagnostics bridge

A separate, read-only bridge for the Steam/native Bitburner client on Linux. It watches completed timestamped NEXUS diagnostic reports on HOME via Bitburner's Remote API and archives them under `reports/` in a dedicated **private** GitHub repository. It does not read settings or saves, edit scripts, run game commands, or consume in-game RAM. The destination is checked for private visibility before every upload.

## CachyOS / Arch Linux setup

Run these in your Linux terminal (not the Bitburner terminal):

```sh
sudo pacman -S --needed github-cli python-websockets;
gh auth login --hostname github.com --web --git-protocol https;
gh repo create Cloudninjakip/nexus-diagnostics --private --add-readme;
curl -fL https://raw.githubusercontent.com/Cloudninjakip/bitburner-scripts/main/nexus/bridge/nexus-diagnostics-bridge.py -o /tmp/nexus-diagnostics-bridge.py;
python3 /tmp/nexus-diagnostics-bridge.py --install-service;
```

Skip login if `gh auth status` succeeds. Skip repository creation if it already exists and is private. Authenticate in the browser; do not put a GitHub token into Bitburner. The installed user service starts at login and restarts if it crashes. For a different repository, use `--repo OWNER/NAME` with the install command.

In Bitburner, open Options > Remote API, enter hostname `127.0.0.1` and port `12526`, then connect. If the Remote API disconnects after restarting Bitburner, reconnect there. The bridge listens only on the local loopback address; no router configuration is required. Reports already present in the game and newly completed reports are both eligible. Existing NEXUS diagnostics scheduling is unchanged.

Check service health:

```sh
systemctl --user status nexus-bridge.service;
journalctl --user -u nexus-bridge.service -f;
```

Expected logs: `Bitburner connected`, `Retrieved nexus-diagnostics-...`, `Archived nexus-diagnostics-... in private repository`. Local reports are kept at `~/.local/state/nexus-bridge/reports/`. Uploads retry on failure and do not overwrite a differing existing report. Do not make the report repository public. You can grant the ChatGPT GitHub connection access to the private repository separately.

Stop and disable:

```sh
systemctl --user disable --now nexus-bridge.service;
```

This does not delete archived reports or revoke GitHub access. Run the service install command again to update or re-enable it. Keep your normal GitHub CLI authentication available to the user service.

## Testing

`python3 test_nexus_bridge.py` runs a mock Remote API WebSocket client and mocked GitHub upload checks; it does not contact your game or GitHub.
