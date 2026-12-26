type Page<T> = { items: T[]; nextCursor: string | null };

/**
 * Reads the first pages again as one list. Something that moved between two
 * pages meanwhile can come twice, and is kept once.
 */
export async function readPages<T extends { id: string }>(
  count: number,
  load: (cursor: string | undefined) => Promise<Page<T>>,
): Promise<{ items: T[]; more: boolean }> {
  const items = new Map<string, T>();
  let cursor: string | undefined;
  for (let page = 0; page < count; page++) {
    const result = await load(cursor);
    for (const item of result.items)
      if (!items.has(item.id)) items.set(item.id, item);
    if (!result.nextCursor) return { items: [...items.values()], more: false };
    cursor = result.nextCursor;
  }
  return { items: [...items.values()], more: true };
}
