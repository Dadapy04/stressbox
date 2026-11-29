#!/usr/bin/env python3
"""CDP screenshot + canvas inspection for the STRESSBOX game.
Usage: python3 cdp-shot.py <url> <out.png>
Starts (or reuses) the harness Chrome on :9333, navigates, waits, then
captures a screenshot and reports the canvas state.
"""
import asyncio
import json
import sys
import urllib.request

CDP_HTTP = "http://127.0.0.1:9333"

async def main():
    url, out = sys.argv[1], sys.argv[2]
    # Find the CDP WebSocket endpoint.
    with urllib.request.urlopen(CDP_HTTP + "/json/version", timeout=5) as r:
        ver = json.load(r)
    ws_url = ver["webSocketDebuggerUrl"]
    import websockets
    async with websockets.connect(ws_url, max_size=64 * 1024 * 1024) as ws:
        mid = 0

        async def call(method, params=None):
            nonlocal mid
            mid += 1
            await ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
            while True:
                msg = json.loads(await ws.recv())
                if msg.get("id") == mid:
                    return msg.get("result", {})

        # Create a fresh target.
        with urllib.request.urlopen(
            urllib.request.Request(CDP_HTTP + "/json/new?about:blank", method="PUT"),
            timeout=5,
        ) as r:
            target = json.load(r)
        tws = target["webSocketDebuggerUrl"]
        async with websockets.connect(tws, max_size=64 * 1024 * 1024) as page:
            pid = 0

            async def pcall(method, params=None):
                nonlocal pid
                pid += 1
                await page.send(json.dumps({"id": pid, "method": method, "params": params or {}}))
                while True:
                    msg = json.loads(await page.recv())
                    if msg.get("id") == pid:
                        return msg.get("result", {})

            await pcall("Page.enable")
            await pcall("Runtime.enable")
            await pcall("Emulation.setDeviceMetricsOverride", {
                "width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False,
            })
            await pcall("Page.navigate", {"url": url})
            await asyncio.sleep(6)
            # Inspect the canvas + game state.
            ev = await pcall("Runtime.evaluate", {
                "expression": """(() => {
                  const c = document.getElementById('game');
                  if (!c) return 'NO CANVAS';
                  const ctx = c.getContext('2d');
                  const d = ctx.getImageData(0, 0, c.width, c.height).data;
                  let nonBg = 0, sample = [];
                  for (let i = 0; i < d.length; i += 4) {
                    const r = d[i], g = d[i+1], b = d[i+2];
                    // background is #0b1220 (11,18,32) or #070b14 (7,11,20)
                    if (!((r===11&&g===18&&b===32)||(r===7&&g===11&&b===20))) nonBg++;
                    if (sample.length < 5 && (r>40||g>40||b>60)) sample.push([r,g,b]);
                  }
                  return JSON.stringify({
                    w: c.width, h: c.height,
                    cssW: c.style.width, cssH: c.style.height,
                    nonBgPixels: nonBg, sample: sample,
                    hasSB: typeof window.SB !== 'undefined',
                    title: document.title,
                  });
                })()""",
                "returnByValue": True,
            })
            print("CANVAS:", ev.get("result", {}).get("value"))
            shot = await pcall("Page.captureScreenshot", {"format": "png"})
            import base64
            with open(out, "wb") as f:
                f.write(base64.b64decode(shot["data"]))
            print("WROTE", out)

asyncio.run(main())
