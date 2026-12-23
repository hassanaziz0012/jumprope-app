// Google Play from the command line, with the Play Developer API and no dependencies.
//   node scripts/play.mjs access                                   can the service account manage the app?
//   node scripts/play.mjs upload FILE.aab NOTES.txt TRACK VERSION  upload and roll out to everyone on TRACK
// Needs GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY (scripts/release.sh passes them on).
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";

const pkg = JSON.parse(await readFile("app.json", "utf8")).expo.android.package;
const host = "https://androidpublisher.googleapis.com";
const api = `${host}/androidpublisher/v3/applications/${pkg}`;
const { GOOGLE_SERVICE_ACCOUNT_EMAIL: email, GOOGLE_PRIVATE_KEY: key } = process.env;

function fail(message) {
    console.error(message);
    process.exit(1);
}

async function login() {
    if (!email || !key) fail("GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY aren't set");
    const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3000 };
    const body = `${part({ alg: "RS256", typ: "JWT" })}.${part(claims)}`;
    const assertion = `${body}.${createSign("RSA-SHA256").update(body).sign(key.replaceAll("\\n", "\n"), "base64url")}`;
    const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) });
    const token = (await res.json()).access_token;
    return token ?? fail("Google refused the service account's key");
}

const token = await login();
async function call(url, options = {}) {
    const res = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Google Play answered ${res.status}: ${data.error?.message ?? "no reason given"}`);
    return data;
}
const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const [command, ...args] = process.argv.slice(2);
try {
    if (command === "access") {
        await call(`${api}/reviews?maxResults=1`);
    } else if (command === "upload") {
        const [file, notesFile, track, version] = args;
        const notes = (await readFile(notesFile, "utf8")).trim();
        const edit = (await call(`${api}/edits`, json("POST", {}))).id;
        const { defaultLanguage } = await call(`${api}/edits/${edit}/details`);
        const { versionCode } = await call(`${host}/upload/androidpublisher/v3/applications/${pkg}/edits/${edit}/bundles?uploadType=media`, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: await readFile(file),
        });
        await call(`${api}/edits/${edit}/tracks/${track}`, json("PUT", {
            track,
            releases: [{ name: version, versionCodes: [String(versionCode)], status: "completed", releaseNotes: [{ language: defaultLanguage, text: notes }] }],
        }));
        await call(`${api}/edits/${edit}:commit`, { method: "POST" });
        console.log(`sent ${version} (${versionCode}) to Google Play's ${track} track; it goes live when Google approves it`);
    } else {
        fail("usage: play.mjs access | upload FILE.aab NOTES.txt TRACK VERSION");
    }
} catch (e) {
    fail(e.message);
}
