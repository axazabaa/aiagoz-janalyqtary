import { and, count, desc, eq, ne, or } from "drizzle-orm";
import { type Actor, assertCan, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { articles, auditLog, type Issue, issues } from "./db/schema";
import type { IssueInput } from "./validation";

/** Номера газеты в панели: новый выходит раз в неделю-две, к нему привязывают статьи. */
export async function listIssuesForDesk(actor: Actor): Promise<(Issue & { articles: number })[]> {
  assertCan(isEditor(actor));
  const db = await getDb();
  const rows = await db
    .select({ issue: issues, n: count(articles.id) })
    .from(issues)
    .leftJoin(articles, eq(articles.issueId, issues.id))
    .groupBy(issues.id)
    .orderBy(desc(issues.publishedOn), desc(issues.totalNumber));
  return rows.map(({ issue, n }) => ({ ...issue, articles: n }));
}

export class IssueTakenError extends Error {}

export async function saveIssue(actor: Actor, id: number | null, input: IssueInput): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.transaction(async (tx) => {
    const year = input.publishedOn.slice(0, 4);
    const others = await tx
      .select({ number: issues.number, totalNumber: issues.totalNumber, publishedOn: issues.publishedOn })
      .from(issues)
      .where(and(or(eq(issues.totalNumber, input.totalNumber), eq(issues.number, input.number)), id ? ne(issues.id, id) : undefined));
    // Сквозной номер не повторяется никогда, номер в году – в пределах одного года.
    if (others.some((other) => other.totalNumber === input.totalNumber || other.publishedOn.startsWith(year))) throw new IssueTakenError();

    const [saved] = id
      ? await tx.update(issues).set(input).where(eq(issues.id, id)).returning({ id: issues.id })
      : await tx.insert(issues).values(input).returning({ id: issues.id });
    assertCan(Boolean(saved));
    await tx.insert(auditLog).values({
      userId: actor.id,
      action: id ? "update" : "create",
      entity: "issue",
      entityId: String(saved?.id),
      meta: { title: `№ ${input.number} (${input.totalNumber})` },
    });
  });
}
