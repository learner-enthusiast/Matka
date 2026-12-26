import type { TimelineEvent } from "@matka/protocol";

type Page = { items: TimelineEvent[]; nextCursor: string | null };
type Load = (cursor: string | undefined) => Promise<Page>;
const seq = ({ seq: value }: { seq: string }) => Number(value);

/**
 * The events of one session, newest first and without a gap. Events never
 * change once stored, so only new ones are read again, however far back the
 * person scrolled.
 */
export class Timeline {
  private events: TimelineEvent[] = [];
  private cursor: string | null = null;
  get items(): readonly TimelineEvent[] {
    return this.events;
  }
  get more(): boolean {
    return this.cursor !== null;
  }

  /** Reads until what is new joins what is known. */
  async readNew(load: Load): Promise<void> {
    const known = this.events[0];
    const fresh: TimelineEvent[] = [];
    let cursor: string | undefined;
    for (;;) {
      const page = await load(cursor);
      fresh.push(...page.items);
      if (!known) {
        this.cursor = page.nextCursor;
        break;
      }
      const joined = page.items.some((item) => seq(item) <= seq(known));
      if (joined || !page.nextCursor) break;
      cursor = page.nextCursor;
    }
    const newest = this.events[0];
    this.events = [
      ...fresh.filter((item) => !newest || seq(item) > seq(newest)),
      ...this.events,
    ];
  }

  async readOlder(load: Load): Promise<void> {
    if (this.cursor === null) return;
    const page = await load(this.cursor);
    const oldest = this.events.at(-1);
    this.events = [
      ...this.events,
      ...page.items.filter((item) => !oldest || seq(item) < seq(oldest)),
    ];
    this.cursor = page.nextCursor;
  }
}
