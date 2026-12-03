import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { itemWhereForActor } from "@/lib/content/queries";
import { loadItemForActor, NotFoundOrForbidden } from "@/lib/content/items";
import { runTransition } from "@/lib/content/transition-service";
import { saveVersion, VersionError } from "@/lib/content/version-service";
import { resetDatabase, seedTwoClients } from "./fixtures";

let data: Awaited<ReturnType<typeof seedTwoClients>>;

beforeEach(async () => {
  await resetDatabase();
  data = await seedTwoClients();
});

const topics = async (actor: Parameters<typeof itemWhereForActor>[0]) =>
  (await db.contentItem.findMany({ where: itemWhereForActor(actor), select: { topic: true }, orderBy: { topic: "asc" } })).map(
    (i) => i.topic,
  );

describe("FR-5 / NFR-8: lists only show items the user may access", () => {
  it("admin sees every client's items", async () => {
    expect(await topics(data.actors.admin)).toEqual(["Acme topic", "Globex topic"]);
  });
  it("an editor sees only the clients assigned to them", async () => {
    expect(await topics(data.actors.editor1)).toEqual(["Acme topic"]);
    expect(await topics(data.actors.editor2)).toEqual(["Globex topic"]);
  });
  it("a client user sees only their own organisation", async () => {
    expect(await topics(data.actors.clientA)).toEqual(["Acme topic"]);
    expect(await topics(data.actors.clientB)).toEqual(["Globex topic"]);
  });
  it("a client user without an organisation sees nothing", async () => {
    expect(await topics({ ...data.actors.clientA, clientId: null })).toEqual([]);
  });
});

describe("NFR-8: opening another client's item is denied on the server", () => {
  it("a client user cannot load another client's item", async () => {
    await expect(loadItemForActor(data.actors.clientA, data.globex.item.id)).rejects.toBeInstanceOf(NotFoundOrForbidden);
  });
  it("an editor cannot load an item of a client they are not assigned to", async () => {
    await expect(loadItemForActor(data.actors.editor2, data.acme.item.id)).rejects.toBeInstanceOf(NotFoundOrForbidden);
  });
  it("a forbidden item looks exactly like a missing one", async () => {
    const forbidden = await loadItemForActor(data.actors.clientA, data.globex.item.id).catch((e: Error) => e.message);
    const missing = await loadItemForActor(data.actors.clientA, "does-not-exist").catch((e: Error) => e.message);
    expect(forbidden).toBe(missing);
  });
  it("own items load for client, assigned editor and admin", async () => {
    for (const actor of [data.actors.clientA, data.actors.editor1, data.actors.admin]) {
      await expect(loadItemForActor(actor, data.acme.item.id)).resolves.toMatchObject({ id: data.acme.item.id });
    }
  });
  it("a client user cannot approve another client's item", async () => {
    await expect(
      runTransition(data.actors.clientB, data.acme.item.id, { type: "APPROVE", versionId: data.acme.version.id }),
    ).rejects.toBeInstanceOf(NotFoundOrForbidden);
  });
  it("an editor cannot change the text of another editor's client", async () => {
    await expect(
      saveVersion(data.actors.editor2, data.acme.item.id, { body: "<p>Hijack</p>", baseVersionId: data.acme.version.id }),
    ).rejects.toBeInstanceOf(NotFoundOrForbidden);
  });
  it("a client user cannot edit the draft text even of their own item", async () => {
    await expect(
      saveVersion(data.actors.clientA, data.acme.item.id, { body: "<p>Changed</p>", baseVersionId: data.acme.version.id }),
    ).rejects.toBeInstanceOf(VersionError);
  });
  it("nothing changed in the database after the denied attempts", async () => {
    await runTransition(data.actors.clientB, data.acme.item.id, { type: "APPROVE", versionId: data.acme.version.id }).catch(() => {});
    const item = await db.contentItem.findUniqueOrThrow({ where: { id: data.acme.item.id } });
    expect(item.status).toBe("DRAFTING");
    expect(await db.contentVersion.count({ where: { contentItemId: data.acme.item.id } })).toBe(1);
  });
});

describe("Review workflow end to end (FR-24 .. FR-30, FR-35)", () => {
  const checklist = { factsVerified: true, readabilityChecked: true, toneMatchesBrief: true };

  it("submit → approve → deliver, with audit entries and emails to the right people", async () => {
    const { acme, actors } = data;
    await runTransition(actors.editor1, acme.item.id, { type: "SUBMIT_FOR_REVIEW", checklist });
    expect((await db.emailOutbox.findMany({ where: { template: "submitted_for_review" } })).map((e) => e.to)).toEqual([
      acme.user.email,
    ]);

    await runTransition(actors.clientA, acme.item.id, { type: "APPROVE", versionId: acme.version.id });
    await runTransition(actors.admin, acme.item.id, { type: "MARK_DELIVERED" });

    const item = await db.contentItem.findUniqueOrThrow({ where: { id: acme.item.id } });
    expect(item.status).toBe("DELIVERED");
    expect(item.approvedVersionId).toBe(acme.version.id);
    expect(item.approvedById).toBe(actors.clientA.id);
    expect(await db.auditLog.count({ where: { entityId: acme.item.id } })).toBe(3);
    // No email about Acme's item went to Globex.
    expect(await db.emailOutbox.count({ where: { to: { in: [data.globex.user.email, "editor2@test.local"] } } })).toBe(0);
  });

  it("the editorial checklist must be complete before review (FR-23)", async () => {
    await expect(
      runTransition(data.actors.editor1, data.acme.item.id, {
        type: "SUBMIT_FOR_REVIEW",
        checklist: { ...checklist, factsVerified: false },
      }),
    ).rejects.toThrow();
  });

  it("two included revision rounds, then the request goes to the agency (FR-26, FR-27)", async () => {
    const { acme, actors } = data;
    for (let round = 1; round <= 2; round++) {
      await runTransition(actors.editor1, acme.item.id, { type: "SUBMIT_FOR_REVIEW", checklist });
      await runTransition(actors.clientA, acme.item.id, { type: "REQUEST_REVISION", comment: `Please shorten it, round ${round}` });
      await runTransition(actors.editor1, acme.item.id, { type: "RESUME_EDITING" });
    }
    await runTransition(actors.editor1, acme.item.id, { type: "SUBMIT_FOR_REVIEW", checklist });
    await runTransition(actors.clientA, acme.item.id, { type: "REQUEST_REVISION", comment: "Please change it once more" });
    const item = await db.contentItem.findUniqueOrThrow({ where: { id: acme.item.id } });
    expect(item.status).toBe("AWAITING_AGENCY_DECISION");
    expect(await db.emailOutbox.count({ where: { template: "extra_revision_requested", to: "admin@test.local" } })).toBe(1);
  });
});
