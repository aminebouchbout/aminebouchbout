import { PrismaService } from './prisma.service';
import type { RatingSummary } from './presenters';

/** Note moyenne et nombre d'avis visibles, pour plusieurs boutiques ou prestataires à la fois. */
export async function ratingsFor(
  prisma: PrismaService,
  field: 'shopId' | 'providerId',
  ids: string[],
): Promise<Map<string, RatingSummary>> {
  const result = new Map<string, RatingSummary>();
  if (ids.length === 0) return result;
  const groups = await prisma.review.groupBy({
    by: [field],
    where: { [field]: { in: ids }, moderation: 'VISIBLE' },
    _avg: { rating: true },
    _count: { _all: true },
  });
  for (const g of groups) {
    const id = g[field];
    if (!id) continue;
    result.set(id, {
      average: g._avg.rating === null ? null : Math.round(g._avg.rating * 10) / 10,
      count: g._count._all,
    });
  }
  for (const id of ids) if (!result.has(id)) result.set(id, { average: null, count: 0 });
  return result;
}
