import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/current-user";

/** Empties every table of the test database. */
export async function resetDatabase() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  await db.$executeRawUnsafe(`truncate ${tables.map((t) => `"${t.tablename}"`).join(", ")} cascade`);
}

const month = new Date(Date.UTC(2026, 11, 1));

/**
 * Two agencies' worth of data: Acme (editor 1, client user A) and Globex (editor 2, client user B),
 * each with one content item, one version and one internal plus one public comment.
 */
export async function seedTwoClients() {
  const passwordHash = "$2b$04$abcdefghijklmnopqrstuuJ8QO3G0b3rTQq6m7m1Jk2bCq7d2bUu6"; // not a real password
  const admin = await db.user.create({ data: { email: "admin@test.local", name: "Admin", role: "ADMIN", passwordHash } });
  const editor1 = await db.user.create({ data: { email: "editor1@test.local", name: "Editor One", role: "EDITOR", passwordHash } });
  const editor2 = await db.user.create({ data: { email: "editor2@test.local", name: "Editor Two", role: "EDITOR", passwordHash } });

  const makeClient = async (name: string, editorId: string, userEmail: string) => {
    const client = await db.client.create({
      data: { companyName: name, sector: "Test", contactName: `${name} Contact`, contactEmail: `contact@${name.toLowerCase()}.test`, assignedEditorId: editorId },
    });
    const user = await db.user.create({
      data: { email: userEmail, name: `${name} User`, role: "CLIENT", clientId: client.id, passwordHash },
    });
    const pkg = await db.package.create({ data: { clientId: client.id, linkedinPosts: 1, blogArticles: 0, startMonth: month } });
    const item = await db.contentItem.create({
      data: { clientId: client.id, packageId: pkg.id, periodMonth: month, type: "LINKEDIN_POST", topic: `${name} topic`, editorId, status: "DRAFTING" },
    });
    const version = await db.contentVersion.create({
      data: { contentItemId: item.id, number: 1, body: "<p>Draft</p>", source: "EDITOR", authorId: editorId },
    });
    await db.comment.create({ data: { contentItemId: item.id, authorId: editorId, body: "internal note", internal: true } });
    await db.comment.create({ data: { contentItemId: item.id, authorId: editorId, body: "public note" } });
    return { client, user, pkg, item, version };
  };

  const acme = await makeClient("Acme", editor1.id, "a@acme.test");
  const globex = await makeClient("Globex", editor2.id, "b@globex.test");

  const actor = (u: { id: string; role: "ADMIN" | "EDITOR" | "CLIENT"; clientId: string | null; name: string; email: string }): CurrentUser => ({
    id: u.id,
    role: u.role,
    clientId: u.clientId,
    name: u.name,
    email: u.email,
    locale: "TR",
  });

  return {
    acme,
    globex,
    actors: {
      admin: actor(admin),
      editor1: actor(editor1),
      editor2: actor(editor2),
      clientA: actor(acme.user),
      clientB: actor(globex.user),
    },
  };
}
