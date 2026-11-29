import "server-only";
import { db } from "@/lib/db";
import { monthStart } from "@/domain/package-plan";
import { buildMonthlySummary, type MonthlySummary, type SummaryInputItem } from "@/domain/monthly-summary";

const itemSelect = {
  id: true,
  clientId: true,
  type: true,
  topic: true,
  status: true,
  plannedDate: true,
  deliveredAt: true,
  editor: { select: { name: true } },
} as const;

type Row = Omit<SummaryInputItem, "editorName"> & { clientId: string; editor: { name: string } | null };

const toInput = ({ editor, ...rest }: Row): SummaryInputItem => ({ ...rest, editorName: editor?.name ?? null });

/** FR-34: the summary of one client and one package month, or null if the client does not exist. */
export async function loadMonthlySummary(
  clientId: string,
  month: Date,
  now: Date = new Date(),
): Promise<{ client: { id: string; companyName: string }; summary: MonthlySummary } | null> {
  const period = monthStart(month);
  const client = await db.client.findUnique({ where: { id: clientId }, select: { id: true, companyName: true } });
  if (!client) return null;
  const items = await db.contentItem.findMany({ where: { clientId, periodMonth: period }, select: itemSelect });
  return { client, summary: buildMonthlySummary(items.map(toInput), period, now) };
}

/** FR-34: one summary per client that has items in the month, for the overview page. */
export async function listMonthlySummaries(
  month: Date,
  now: Date = new Date(),
): Promise<{ client: { id: string; companyName: string }; summary: MonthlySummary }[]> {
  const period = monthStart(month);
  const [clients, items] = await Promise.all([
    db.client.findMany({ select: { id: true, companyName: true } }),
    db.contentItem.findMany({ where: { periodMonth: period }, select: itemSelect }),
  ]);

  const byClient = new Map<string, Row[]>();
  for (const item of items) byClient.set(item.clientId, [...(byClient.get(item.clientId) ?? []), item]);

  return clients
    .filter((c) => byClient.has(c.id))
    .map((client) => ({ client, summary: buildMonthlySummary(byClient.get(client.id)!.map(toInput), period, now) }))
    .sort((a, b) => a.client.companyName.localeCompare(b.client.companyName, "tr"));
}
