import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

test("the page is an installable PWA, including iPhone meta tags", () => {
  const html = read("index.html");
  for (const snippet of [
    "Spanish Flashcards",
    'rel="manifest"',
    "manifest.json",
    "apple-mobile-web-app-capable",
    'content="yes"',
    "apple-mobile-web-app-title",
    "Español",
    "apple-mobile-web-app-status-bar-style",
    "apple-touch-icon",
    'name="theme-color"',
    'content="#1b3f46"',
    "viewport-fit=cover",
  ]) {
    assert.ok(html.includes(snippet), snippet);
  }

  const manifest = JSON.parse(read("manifest.json"));
  assert.equal(manifest.name, "Spanish Flashcards");
  assert.equal(manifest.short_name, "Español");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.theme_color, "#1b3f46");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  const icons = manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`);
  assert.deepEqual(icons, ["192x192 any", "512x512 any", "512x512 maskable"]);
});

test("icons are real PNGs at the sizes the manifest and Apple expect", () => {
  const expected = {
    "icons/icon-192.png": 192,
    "icons/icon-512.png": 512,
    "icons/icon-maskable-512.png": 512,
    "icons/apple-touch-icon.png": 180,
    "icons/favicon-32.png": 32,
  };
  for (const [path, size] of Object.entries(expected)) {
    const bytes = readFileSync(join(root, path));
    assert.equal(bytes[0], 0x89, path);
    assert.equal(bytes.subarray(1, 4).toString(), "PNG");
    assert.equal(bytes.readUInt32BE(16), size, path);
    assert.equal(bytes.readUInt32BE(20), size, path);
  }
});

test("the service worker serves cards network-first and can drop old caches", () => {
  const worker = read("sw.js");
  assert.match(worker, /CACHE_VERSION = "v1"/);
  assert.match(worker, /endsWith\("\/cards\.csv"\)/);
  assert.match(worker, /cacheMode: "no-store"/);
  assert.match(worker, /caches\.open\(CACHE\)/);
  assert.match(worker, /addEventListener\("fetch"/);
  assert.match(worker, /caches\.match\(request\)/);
  assert.match(worker, /"\.\/cards\.csv"/);
});

test("Pages deploys from main with the required Actions", () => {
  const workflow = read(".github/workflows/pages.yml");
  assert.match(workflow, /branches:\s*\n\s*- main/);
  assert.match(workflow, /actions\/configure-pages@v5/);
  assert.match(workflow, /enablement:\s*true/);
  assert.match(workflow, /actions\/upload-pages-artifact@v3/);
  assert.match(workflow, /actions\/deploy-pages@v5/);
  assert.match(workflow, /path:\s*_site/);
  assert.match(workflow, /pages:\s*write/);
  assert.match(workflow, /id-token:\s*write/);
});
