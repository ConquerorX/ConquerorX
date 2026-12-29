// Takes website screenshots with the Chrome already on the machine, over the DevTools protocol.
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Returns a Map of url to WebP buffer. Pages that fail or do not answer 200 are left out. */
export async function capture(urls) {
  const shots = new Map();
  if (!urls.length) return shots;
  const dir = await mkdtemp(join(tmpdir(), "shots-"));
  const chrome = spawn(process.env.CHROME ?? "google-chrome",
    ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let log = "";
      const timer = setTimeout(() => reject(new Error("Chrome did not start")), 20_000);
      chrome.on("error", reject);
      chrome.stderr.on("data", (d) => {
        const m = (log += d).match(/ws:\/\/\S+/);
        if (m) { clearTimeout(timer); resolve(m[0]); }
      });
    });
    const ws = new WebSocket(endpoint);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0;
    const pending = new Map();
    const status = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      } else if (m.method === "Network.responseReceived" && m.params.type === "Document" && !status.has(m.sessionId)) {
        status.set(m.sessionId, m.params.response.status);
      }
    };
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 30_000);
      pending.set(++id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
    const { userAgent } = await send("Browser.getVersion");
    await Promise.all(urls.map(async (url) => {
      try {
        const { targetId } = await send("Target.createTarget", { url: "about:blank" });
        const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
        await send("Network.enable", {}, sessionId);
        await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
        // Reduced motion settles animated pages into their finished state.
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: "dark" }] }, sessionId);
        // Visitors see the Turkish, dark version wherever the runner happens to be.
        await send("Emulation.setUserAgentOverride", { userAgent: userAgent.replace("Headless", ""), acceptLanguage: "tr-TR,tr" }, sessionId);
        await send("Page.navigate", { url }, sessionId);
        await sleep(18_000);
        if (status.get(sessionId) !== 200) throw new Error(`status ${status.get(sessionId)}`);
        const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 82 }, sessionId);
        shots.set(url, Buffer.from(data, "base64"));
        await send("Target.closeTarget", { targetId });
      } catch (e) {
        console.warn(`No screenshot of ${url}: ${e.message}`);
      }
    }));
    ws.close();
  } finally {
    const gone = new Promise((r) => chrome.once("exit", r));
    chrome.kill();
    await Promise.race([gone, sleep(5000)]);
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
  return shots;
}
