// Serves the screenshot build, opens a route at a phone's size, taps through it and saves a PNG.
// node capture.mjs DIST ROUTE OUT [LABEL...]
import { createServer } from "node:http";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const [dist, route, out, ...taps] = process.argv.slice(2);
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".ttf": "font/ttf", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json" };

const server = createServer(async (req, res) => {
    let file = path.join(dist, path.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!path.extname(file)) file = path.join(dist, "index.html");
    // The database (SQLite in a worker) needs these two headers.
    const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
    try {
        const body = await readFile(file);
        res.writeHead(200, { ...headers, "Content-Type": types[path.extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
        res.writeHead(404, headers).end();
    }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

function browserPath() {
    if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
    const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(homedir(), ".cache/ms-playwright"), "/opt/pw-browsers"];
    for (const root of roots.filter((r) => r && existsSync(r))) {
        for (const dir of readdirSync(root).filter((d) => d.startsWith("chromium")).sort().reverse()) {
            for (const bin of ["chrome-headless-shell-linux64/chrome-headless-shell", "chrome-linux64/chrome", "chrome-linux/headless_shell", "chrome-linux/chrome"]) {
                if (existsSync(path.join(root, dir, bin))) return path.join(root, dir, bin);
            }
        }
    }
    for (const bin of ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"]) {
        if (existsSync(`/usr/bin/${bin}`)) return `/usr/bin/${bin}`;
    }
    throw new Error("no Chromium found: run `npx playwright install chromium-headless-shell`, or set CHROME_PATH");
}

const browser = await chromium.launch({ executablePath: browserPath() });
let failed = false;
try {
    const context = await browser.newContext({ viewport: { width: 411, height: 914 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, colorScheme: "dark" });
    // Nothing may leave this machine: no sync, no crash reports.
    await context.route((url) => url.origin !== origin && !["blob:", "data:"].includes(url.protocol), (r) => r.abort());
    // With Atomics.pause, expo-sqlite gives up on a synchronous query after a few milliseconds.
    await context.addInitScript(() => delete Atomics.pause);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
        if (m.type() !== "error") return;
        errors.push(m.text());
        if (m.text().startsWith("SHOT")) console.error(m.text());
    });
    await page.goto(origin + route);
    const ready = () => page.waitForFunction(() => document.getElementById("root")?.innerText.trim().length > 20, null, { timeout: 30_000 });
    try {
        await ready();
    } catch {
        throw new Error(`the screen stayed empty. Errors:\n${errors.slice(0, 5).join("\n")}`);
    }
    await page.waitForTimeout(1500);
    for (const label of taps) {
        const target = page.getByText(label, { exact: true }).or(page.getByLabel(label, { exact: true })).filter({ visible: true }).first();
        try {
            await target.click({ timeout: 5000 });
        } catch {
            throw new Error(`nothing to tap named "${label}". On screen:\n${(await page.innerText("#root")).slice(0, 800)}`);
        }
        await page.waitForTimeout(1200);
    }
    await page.screenshot({ path: out });
} catch (e) {
    failed = true;
    console.error(e.message);
} finally {
    await browser.close();
    server.close();
}
process.exit(failed ? 1 : 0);
