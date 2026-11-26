import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class PageQuery {
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

/** Pagination par curseur : on demande limit + 1 éléments pour savoir s'il en reste. */
export function pageArgs(q: PageQuery) {
  const take = q.limit ?? 20;
  return {
    take: take + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
  };
}

export function toPage<T extends { id: string }, R>(rows: T[], q: PageQuery, map: (row: T) => R) {
  const take = q.limit ?? 20;
  const hasMore = rows.length > take;
  const items = hasMore ? rows.slice(0, take) : rows;
  return {
    items: items.map(map),
    nextCursor: hasMore ? items[items.length - 1].id : null,
  };
}
