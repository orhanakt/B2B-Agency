import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { erasePersonalData } from "@/lib/clients";
import { resetDatabase, seedTwoClients } from "./fixtures";

let data: Awaited<ReturnType<typeof seedTwoClients>>;

beforeEach(async () => {
  await resetDatabase();
  data = await seedTwoClients();
  const { acme, globex } = data;
  await db.session.create({ data: { userId: acme.user.id, tokenHash: "acme-session" } });
  await db.session.create({ data: { userId: globex.user.id, tokenHash: "globex-session" } });
  await db.emailOutbox.create({ data: { to: acme.user.email, template: "approved", payload: { topic: "x", link: "y" } } });
  await db.emailOutbox.create({ data: { to: globex.user.email, template: "approved", payload: { topic: "x", link: "y" } } });
  await db.auditLog.create({
    data: { actorId: data.actors.admin.id, action: "client.created", entityType: "Client", entityId: acme.client.id, data: { contactEmail: acme.client.contactEmail } },
  });
});

describe("NFR-9: KVKK personal data erasure", () => {
  it("anonymises the client's users and contact and removes their sessions, emails and audit details", async () => {
    const { acme, actors } = data;
    await erasePersonalData(actors.admin.id, acme.client.id);

    const user = await db.user.findUniqueOrThrow({ where: { id: acme.user.id } });
    expect(user).toMatchObject({ name: "Deleted user", passwordHash: null, isActive: false });
    expect(user.email).toMatch(/@deleted\.invalid$/);

    const client = await db.client.findUniqueOrThrow({ where: { id: acme.client.id } });
    expect(client.contactName).toBe("Deleted");
    expect(client.contactEmail).toMatch(/@deleted\.invalid$/);

    expect(await db.session.count({ where: { userId: acme.user.id } })).toBe(0);
    expect(await db.emailOutbox.count({ where: { to: acme.user.email } })).toBe(0);
    const created = await db.auditLog.findFirstOrThrow({ where: { action: "client.created" } });
    expect(created.data).toBeNull();
    expect(await db.auditLog.count({ where: { action: "client.personal_data_erased", entityId: acme.client.id } })).toBe(1);
  });

  it("keeps the delivered work as an anonymous record", async () => {
    await erasePersonalData(data.actors.admin.id, data.acme.client.id);
    expect(await db.contentItem.count({ where: { clientId: data.acme.client.id } })).toBe(1);
    expect(await db.contentVersion.count({ where: { contentItemId: data.acme.item.id } })).toBe(1);
  });

  it("does not touch any other client", async () => {
    const { globex } = data;
    await erasePersonalData(data.actors.admin.id, data.acme.client.id);
    expect(await db.user.findUniqueOrThrow({ where: { id: globex.user.id } })).toMatchObject({ name: "Globex User", isActive: true });
    expect(await db.session.count({ where: { userId: globex.user.id } })).toBe(1);
    expect(await db.emailOutbox.count({ where: { to: globex.user.email } })).toBe(1);
  });
});
