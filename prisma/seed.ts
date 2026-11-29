/**
 * Local development seed. Creates one agency (admin + editor), one client with a brief,
 * a 12 + 2 package and this month's planned items.
 *
 * DEV-ONLY test accounts (never use these anywhere else):
 *   admin@agency.test   / DevPassword2026
 *   editor@agency.test  / DevPassword2026
 *   client@client.test  / DevPassword2026
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { monthStart, planMonthlyItems } from "../src/domain/package-plan";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const DEV_PASSWORD = "DevPassword2026";

async function main() {
  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 12);

  const admin = await db.user.upsert({
    where: { email: "admin@agency.test" },
    update: {},
    create: { email: "admin@agency.test", name: "Agency Admin", role: "ADMIN", passwordHash },
  });
  const editor = await db.user.upsert({
    where: { email: "editor@agency.test" },
    update: {},
    create: { email: "editor@agency.test", name: "Ece Editor", role: "EDITOR", passwordHash },
  });

  const existing = await db.client.findFirst({ where: { companyName: "Örnek Yazılım A.Ş." } });
  const client =
    existing ??
    (await db.client.create({
      data: {
        companyName: "Örnek Yazılım A.Ş.",
        sector: "Software",
        contactName: "Deniz Kaya",
        contactEmail: "client@client.test",
        assignedEditorId: editor.id,
      },
    }));

  const clientUser = await db.user.upsert({
    where: { email: "client@client.test" },
    update: {},
    create: { email: "client@client.test", name: "Deniz Kaya", role: "CLIENT", clientId: client.id, passwordHash },
  });

  if (!(await db.brief.findFirst({ where: { clientId: client.id } }))) {
    await db.brief.create({
      data: {
        clientId: client.id,
        version: 1,
        authorId: clientUser.id,
        businessDescription: "İzmir'de KOBİ'lere stok ve sipariş yönetimi yazılımı geliştiren bir firma.",
        targetAudience: "Üretim ve perakende sektöründeki işletme sahipleri",
        toneOfVoice: "Samimi ama profesyonel, teknik jargon az",
        language: "TR",
        topicsToCover: "Dijital dönüşüm, stok optimizasyonu, müşteri başarı hikayeleri",
        topicsToAvoid: "Rakip firma isimleri, fiyat karşılaştırmaları",
        confidentialFields: ["topicsToAvoid"],
      },
    });
  }

  const month = monthStart(new Date());
  const pkg =
    (await db.package.findFirst({ where: { clientId: client.id } })) ??
    (await db.package.create({ data: { clientId: client.id, linkedinPosts: 12, blogArticles: 2, startMonth: month } }));

  if ((await db.contentItem.count({ where: { packageId: pkg.id, periodMonth: month } })) === 0) {
    const topics = ["Stok sayımında 5 yaygın hata", "Bir müşterimizin dijital dönüşüm hikayesi", "Sipariş takibini otomatikleştirmek"];
    const planned = planMonthlyItems(pkg, month);
    for (const [i, item] of planned.entries()) {
      await db.contentItem.create({
        data: {
          ...item,
          clientId: client.id,
          packageId: pkg.id,
          editorId: editor.id,
          topic: topics[i] ?? null,
          plannedDate: new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), Math.min(28, 2 + i * 2))),
        },
      });
    }
  }

  console.log("Seeded:", { admin: admin.email, editor: editor.email, client: clientUser.email, password: "see prisma/seed.ts" });
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
