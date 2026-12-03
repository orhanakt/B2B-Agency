/**
 * Load test for NFR-1 and NFR-3 (run with `npm run test:load` after `npm run build`).
 *
 * Fills the separate test database with 30 client organisations and 500 content items for the
 * current month, starts the production build on port 3200 against it, and lets 50 signed-in users
 * (30 client users, 15 editors, 5 administrators) open the dashboard, calendar and content item
 * pages at the same time for DURATION_S seconds. It reports response times per page and writes
 * docs/test-reports/load-test.md. NFR-1: 95% of page loads within 3 seconds.
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import pg from "pg";
import { testDatabaseUrl } from "../tests/test-db";

const PORT = 3200;
const BASE = `http://localhost:${PORT}`;
const USERS = 50;
const CLIENTS = 30;
const ITEMS = 500;
const DURATION_S = Number(process.env.DURATION_S ?? 60);
const THINK_MS = Number(process.env.THINK_MS ?? 1000);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

async function seed(db: pg.Client) {
  const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'");
  await db.query(`truncate ${rows.map((r) => `"${r.tablename}"`).join(", ")} cascade`);

  const users: { id: string; role: "ADMIN" | "EDITOR" | "CLIENT"; clientId: string | null }[] = [];
  for (let i = 1; i <= 5; i++) users.push({ id: `lt_admin_${i}`, role: "ADMIN", clientId: null });
  for (let i = 1; i <= 15; i++) users.push({ id: `lt_editor_${i}`, role: "EDITOR", clientId: null });
  for (const u of users) {
    await db.query(`insert into "User" (id, email, name, role) values ($1, $2, $3, $4)`, [u.id, `${u.id}@load.test`, u.id, u.role]);
  }

  const itemsByClient = new Map<string, string[]>();
  let made = 0;
  for (let c = 1; c <= CLIENTS; c++) {
    const clientId = `lt_client_${c}`;
    const editorId = `lt_editor_${((c - 1) % 15) + 1}`;
    await db.query(
      `insert into "Client" (id, "companyName", sector, "contactName", "contactEmail", "assignedEditorId") values ($1, $2, 'Test', 'Contact', $3, $4)`,
      [clientId, `Load Client ${c}`, `contact${c}@load.test`, editorId],
    );
    await db.query(`insert into "User" (id, email, name, role, "clientId") values ($1, $2, $3, 'CLIENT', $4)`, [
      `lt_cuser_${c}`,
      `cuser${c}@load.test`,
      `Client User ${c}`,
      clientId,
    ]);
    users.push({ id: `lt_cuser_${c}`, role: "CLIENT", clientId });
    await db.query(
      `insert into "Brief" (id, "clientId", version, "authorId", "businessDescription", "targetAudience", "toneOfVoice", language, "topicsToCover")
       values ($1, $2, 1, $3, 'Business', 'Audience', 'Friendly', 'TR', 'Topics')`,
      [`lt_brief_${c}`, clientId, `lt_cuser_${c}`],
    );
    await db.query(
      `insert into "Package" (id, "clientId", "linkedinPosts", "blogArticles", "startMonth") values ($1, $2, 15, 2, date_trunc('month', now()))`,
      [`lt_pkg_${c}`, clientId],
    );
    const count = Math.floor(ITEMS / CLIENTS) + (c <= ITEMS % CLIENTS ? 1 : 0);
    const ids: string[] = [];
    const statuses = ["PLANNED", "DRAFTING", "CLIENT_REVIEW", "REVISION_REQUESTED", "APPROVED", "DELIVERED"];
    for (let i = 0; i < count; i++) {
      const id = `lt_item_${c}_${i}`;
      const status = statuses[i % statuses.length];
      await db.query(
        `insert into "ContentItem" (id, "clientId", "packageId", "periodMonth", type, status, topic, "plannedDate", "editorId", "updatedAt")
         values ($1, $2, $3, date_trunc('month', now()), $4, $5, $6, date_trunc('month', now()) + make_interval(days => $7), $8, now())`,
        [id, clientId, `lt_pkg_${c}`, i % 8 === 0 ? "BLOG_ARTICLE" : "LINKEDIN_POST", status, `Load topic ${c}-${i}`, i % 27, editorId],
      );
      if (status !== "PLANNED") {
        await db.query(
          `insert into "ContentVersion" (id, "contentItemId", number, body, source, "authorId") values ($1, $2, 1, $3, 'EDITOR', $4)`,
          [`${id}_v1`, id, `<h2>Başlık ${i}</h2>${"<p>Örnek paragraf metni, yük testi için. </p>".repeat(8)}`, editorId],
        );
        await db.query(`insert into "Comment" (id, "contentItemId", "authorId", body) values ($1, $2, $3, 'Yorum')`, [`${id}_c1`, id, editorId]);
      }
      ids.push(id);
      made++;
    }
    itemsByClient.set(clientId, ids);
  }

  // One session per user, inserted directly so the test measures page loads, not bcrypt logins.
  const sessions: { cookie: string; items: string[]; role: string }[] = [];
  for (const u of users) {
    const token = randomBytes(32).toString("base64url");
    await db.query(`insert into "Session" (id, "userId", "tokenHash") values ($1, $2, $3)`, [`lt_s_${u.id}`, u.id, sha256(token)]);
    const items =
      u.role === "CLIENT"
        ? itemsByClient.get(u.clientId!)!
        : u.role === "EDITOR"
          ? [...itemsByClient.entries()].filter(([cid]) => (Number(cid.split("_").pop()) - 1) % 15 + 1 === Number(u.id.split("_").pop())).flatMap(([, v]) => v)
          : [...itemsByClient.values()].flat();
    sessions.push({ cookie: `session=${token}`, items, role: u.role });
  }
  return { sessions, items: made };
}

type Sample = { page: string; ms: number; ok: boolean };

async function virtualUser(session: { cookie: string; items: string[] }, until: number, samples: Sample[]) {
  const pages = () => ["/dashboard", "/calendar", `/items/${session.items[Math.floor(Math.random() * session.items.length)]}`];
  while (Date.now() < until) {
    for (const path of pages()) {
      if (Date.now() >= until) break;
      const started = performance.now();
      let ok = false;
      try {
        const res = await fetch(BASE + path, { headers: { cookie: session.cookie }, redirect: "manual" });
        await res.arrayBuffer();
        ok = res.status === 200;
      } catch {
        ok = false;
      }
      samples.push({ page: path.startsWith("/items/") ? "/items/[id]" : path, ms: performance.now() - started, ok });
      await new Promise((r) => setTimeout(r, THINK_MS * (0.5 + Math.random())));
    }
  }
}

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function main() {
  const url = testDatabaseUrl();
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  console.log("Seeding test database …");
  const { sessions, items } = await seed(db);
  await db.end();

  console.log(`Starting production server on ${PORT} …`);
  const server = spawn(`npx next start -p ${PORT}`, {
    env: { ...process.env, DATABASE_URL: url, N8N_WEBHOOK_URL: "" },
    shell: true,
    stdio: "ignore",
  });
  try {
    for (let i = 0; ; i++) {
      try {
        if ((await fetch(`${BASE}/login`)).ok) break;
      } catch {}
      if (i > 120) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 1000));
    }
    // Warm-up: one request per page type, not measured.
    for (const p of ["/dashboard", "/calendar", `/items/${sessions[0].items[0]}`]) {
      await fetch(BASE + p, { headers: { cookie: sessions[0].cookie } }).then((r) => r.arrayBuffer());
    }

    console.log(`Running ${USERS} concurrent users for ${DURATION_S}s …`);
    const samples: Sample[] = [];
    const until = Date.now() + DURATION_S * 1000;
    await Promise.all(sessions.slice(0, USERS).map((s) => virtualUser(s, until, samples)));

    const rows = ["/dashboard", "/calendar", "/items/[id]", "all"].map((page) => {
      const set = page === "all" ? samples : samples.filter((s) => s.page === page);
      const ms = set.map((s) => s.ms).sort((a, b) => a - b);
      const within = set.filter((s) => s.ok && s.ms <= 3000).length / set.length;
      return {
        page,
        requests: set.length,
        errors: set.filter((s) => !s.ok).length,
        p50: Math.round(pct(ms, 50)),
        p95: Math.round(pct(ms, 95)),
        p99: Math.round(pct(ms, 99)),
        max: Math.round(ms[ms.length - 1]),
        within3s: `${(within * 100).toFixed(1)}%`,
      };
    });
    const all = rows[rows.length - 1];
    const pass = all.errors === 0 && all.p95 <= 3000;
    console.table(rows);

    const date = new Date().toISOString().slice(0, 16).replace("T", " ");
    const md = `# Yük testi raporu (NFR-1, NFR-3)

- **Tarih:** ${date} UTC
- **Ortam:** geliştirici bilgisayarı (Windows 11), \`next start\` production build, PostgreSQL 17 (Docker), aynı makine
- **Veri:** ${CLIENTS} müşteri organizasyonu, bu ay için ${items} içerik (taslak metinleri ve yorumlarıyla)
- **Yük:** ${USERS} eşzamanlı oturum açmış kullanıcı (30 müşteri, 15 editör, 5 yönetici), ${DURATION_S} saniye.
  Her kullanıcı sırayla Panel, Takvim ve kendi içeriklerinden birinin sayfasını açıyor; istekler arasında ortalama ${THINK_MS} ms bekleme.
- **Ölçüt (NFR-1):** sayfaların en az %95'i 3 saniye içinde.

| Sayfa | İstek | Hata | p50 (ms) | p95 (ms) | p99 (ms) | En yavaş (ms) | 3 sn içinde |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${rows.map((r) => `| ${r.page === "all" ? "**Hepsi**" : `\`${r.page}\``} | ${r.requests} | ${r.errors} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.max} | ${r.within3s} |`).join("\n")}

**Sonuç:** ${pass ? "NFR-1 ve NFR-3 bu ortamda **sağlandı**" : "NFR-1 bu ortamda **sağlanamadı**"}: tüm isteklerin %95'i ${all.p95} ms içinde yanıtlandı, ${all.errors} hata.

Ölçülen süre, sunucunun sayfanın HTML'ini tamamen göndermesine kadar geçen süredir (tarayıcının çizim süresi hariç).
Gerçek sunucuda ağ gecikmesi eklenir; üretim sunucusunda testin \`npm run test:load\` ile tekrarlanması önerilir.
`;
    writeFileSync("docs/test-reports/load-test.md", md);
    console.log("Report: docs/test-reports/load-test.md");
    process.exitCode = pass ? 0 : 1;
  } finally {
    server.kill();
    if (process.platform === "win32" && server.pid) spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
