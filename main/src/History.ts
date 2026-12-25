import type { Server } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

type Summary = {
  currency: string;
  sellers: number;
  low: number;
  median: number;
};

function valid(row: Summary) {
  return (
    typeof row.currency === "string" &&
    /^[a-zA-Z0-9_. -]{1,64}$/.test(row.currency) &&
    Number.isSafeInteger(row.sellers) &&
    row.sellers > 0 &&
    row.sellers <= 100 &&
    Number.isFinite(row.low) &&
    row.low > 0 &&
    Number.isFinite(row.median) &&
    row.median >= row.low
  );
}

export function historyStore(file: string) {
  // Open only on first use. A storage error must never prevent trade searches.
  let db: DatabaseSync | undefined;
  return {
    run(key: string, rows?: Summary[], now = Date.now()) {
      if (typeof key !== "string" || !key || key.length > 60000)
        throw Error("Invalid key");
      if (
        rows !== undefined &&
        (!Array.isArray(rows) ||
          !rows.length ||
          rows.length > 100 ||
          !rows.every(valid))
      )
        throw Error("Invalid sample");
      const id = createHash("sha256").update(key).digest("hex");
      if (!db) {
        const { DatabaseSync } =
          require("node:sqlite") as typeof import("node:sqlite");
        const store = new DatabaseSync(file);
        store.exec(
          "CREATE TABLE IF NOT EXISTS prices (id TEXT, at INTEGER, data TEXT, PRIMARY KEY(id, at))",
        );
        db = store;
      }
      const cutoff = now - 30 * 86400000;
      if (rows) {
        db.prepare("DELETE FROM prices WHERE at < ?").run(cutoff);
        // EE2 caches listings for five minutes.
        db.prepare(
          "INSERT INTO prices SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM prices WHERE id=? AND at>?)",
        ).run(
          id,
          now,
          JSON.stringify(
            rows.map(({ currency, sellers, low, median }) => ({
              currency,
              sellers,
              low,
              median,
            })),
          ),
          id,
          now - 300000,
        );
        db.exec(
          "DELETE FROM prices WHERE rowid IN (SELECT rowid FROM prices ORDER BY at DESC LIMIT -1 OFFSET 5000)",
        );
      }
      return db
        .prepare(
          "SELECT at,data FROM prices WHERE id=? AND at>=? ORDER BY at DESC LIMIT 12",
        )
        .all(id, cutoff)
        .map((row) => ({
          at: row.at,
          rows: JSON.parse(String(row.data)) as Summary[],
        }));
    },
    close() {
      db?.close();
      db = undefined;
    },
  };
}

export function addHistory(server: Server, file: string) {
  const history = historyStore(file);
  server.on("close", () => history.close());
  server.on("request", async (req, res) => {
    if (req.url !== "/craft-history") return;
    const port = req.socket.localPort;
    const host = req.headers.host;
    if (
      req.method !== "POST" ||
      ![`localhost:${port}`, `127.0.0.1:${port}`].includes(host ?? "") ||
      req.headers.origin !== `http://${host}` ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 80000) {
          res.writeHead(413).end();
          return;
        }
      }
      const { key, rows } = JSON.parse(body);
      const result = history.run(key, rows);
      res
        .writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify(result));
    } catch {
      res.writeHead(400).end();
    }
  });
}
