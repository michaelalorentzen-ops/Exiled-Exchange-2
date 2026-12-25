const { buildSync } = require("esbuild");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "craft-test-"));
const moduleFile = path.join(dir, "History.cjs");
buildSync({
  entryPoints: [path.join(__dirname, "../src/History.ts")],
  platform: "node",
  bundle: true,
  outfile: moduleFile,
});
const { historyStore, addHistory } = require(moduleFile);
const rows = [{ currency: "divine", low: 1, median: 2, sellers: 3 }];
test("SQLite persistence, isolation, TTL, cache deduplication and input checks", () => {
  const file = path.join(dir, "test.db");
  const store = historyStore(file);
  const key = "test league, shield";
  const now = Date.now();
  assert.deepEqual(store.run(key, rows, now), [{ at: now, rows }]);
  assert.equal(store.run(key, rows, now + 1000).length, 1);
  assert.throws(() => store.run(key, []));
  assert.throws(() => store.run(key, [{ ...rows[0], low: -1 }]));
  store.close();
  const again = historyStore(file);
  assert.equal(again.run("other league").length, 0);
  assert.equal(again.run(key, rows, now + 300000).length, 2);
  assert.equal(again.run(key, undefined, now + 31 * 86400000).length, 0);
  again.close();
});
test("local endpoint accepts the app origin only", async () => {
  const server = http.createServer();
  addHistory(server, ":memory:");
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    const post = (origin) =>
      fetch(base + "/craft-history", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ key: "a", rows }),
      });
    assert.equal((await post("https://example.com")).status, 403);
    const own = await post(base);
    assert.equal(own.status, 200);
    assert.deepEqual((await own.json())[0].rows, rows);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
