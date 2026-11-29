import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { readSession } from "./session";
import type { Actor } from "@/domain/access";
import type { Role } from "@/domain/content-status";

export type CurrentUser = Actor & { name: string; email: string; locale: "TR" | "EN" };

/**
 * Data Access Layer entry point: the one place that turns a request into a user.
 * `cache` dedupes the lookup within a single request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.isActive) return null;
  return { id: user.id, role: user.role, clientId: user.clientId, name: user.name, email: user.email, locale: user.locale };
});

/** For pages: send anonymous visitors to the login page. */
export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect("/dashboard");
  return user;
}
