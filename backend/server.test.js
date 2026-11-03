const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

const port = 9100 + Math.floor(Math.random() * 500);
const baseUrl = `http://127.0.0.1:${port}`;
let backend;

before(async () => {
  backend = spawn(process.execPath, ["server.js"], {
    cwd: __dirname,
    env: { ...process.env, NODE_ENV: "production", PORT: String(port), NOVA_DOWNLOAD_ALLOWLIST: "" },
    stdio: "ignore"
  });

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (backend.exitCode !== null) throw new Error(`Backend exited with code ${backend.exitCode}`);
    try {
      await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1000) });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Backend did not become ready within 10 seconds");
});

after(() => {
  if (backend && backend.exitCode === null) backend.kill("SIGTERM");
});

test("health endpoint responds and sends security headers", async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.ok([200, 503].includes(response.status), "health reports runtime availability");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
});

test("trending rejects invalid region codes before running yt-dlp", async () => {
  const response = await fetch(`${baseUrl}/api/trending?category=music&region=MAR`);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: "Region must be a two-letter country code"
  });
});

test("search rejects blank queries before running yt-dlp", async () => {
  const response = await fetch(`${baseUrl}/api/search?q=%20%20`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).ok, false);
});

test("video metadata rejects invalid ids instead of passing arbitrary URLs to yt-dlp", async () => {
  const response = await fetch(`${baseUrl}/api/video/not-a-video-id`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).ok, false);
});

test("download endpoint rejects malformed format ids before running yt-dlp", async () => {
  const response = await fetch(`${baseUrl}/api/download/dQw4w9WgXcQ?formatId=../../etc/passwd`);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: "A valid video id and format id are required"
  });
});

test("download endpoint denies items without an explicit rights allowlist entry", async () => {
  const response = await fetch(`${baseUrl}/api/download/dQw4w9WgXcQ?formatId=18`);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).ok, false);
});
