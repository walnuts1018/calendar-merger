import type { CalendarEvent, MergeGroup } from "./model";

const privateTitles = new Set(["busy", "private", "予定あり"]);

function ownershipRank(ownership: CalendarEvent["ownership"]): number {
  return ownership === "mine" ? 0 : ownership === "other" ? 1 : 2;
}

export function normalizeTitle(title: string): string {
  return title.normalize("NFKC").trim().replace(/\s+/gu, " ");
}

const freeTimeTitles = new Set(["空き時間", "free", "free time", "available"]);

/**
 * タイトルが空き時間の表示であることを返す。
 * 空き時間は、予定が入っていないことを示すブロックで、他の予定と同じ重さで並べると実際の予定を細くしてしまう。
 */
export function isFreeTimeTitle(title: string): boolean {
  return freeTimeTitles.has(normalizeTitle(title).toLowerCase());
}

export function createMergeKey(event: CalendarEvent): string | null {
  const title = normalizeTitle(event.title);
  if (
    !title ||
    privateTitles.has(title.toLowerCase()) ||
    /^(?:busy|private|予定あり)(?:$|[\s,、:：])/iu.test(title) ||
    event.view === "unknown" ||
    !event.dateKey ||
    (!event.layoutKey && (!event.start || !event.end)) ||
    event.calendarConfidence === "weak" ||
    event.eventConfidence === "weak"
  ) {
    return null;
  }

  return JSON.stringify([
    event.view,
    event.dateKey,
    event.allDay ? "all-day" : "timed",
    event.layoutKey ?? [event.start, event.end],
    title,
  ]);
}

export function chooseCanonicalEvent(events: readonly CalendarEvent[]): CalendarEvent | null {
  let canonical: CalendarEvent | null = null;
  for (const event of events) {
    if (!canonical) {
      canonical = event;
      continue;
    }
    const rankDelta = ownershipRank(event.ownership) - ownershipRank(canonical.ownership);
    if (
      rankDelta < 0 ||
      (rankDelta === 0 &&
        (event.calendarKey.localeCompare(canonical.calendarKey) < 0 ||
          (event.calendarKey === canonical.calendarKey &&
            event.ref.localeCompare(canonical.ref) < 0)))
    ) {
      canonical = event;
    }
  }
  return canonical;
}

export function groupMergeCandidates(
  events: readonly CalendarEvent[],
  getMergeKey: (event: CalendarEvent) => string | null = createMergeKey,
): MergeGroup[] {
  const candidates = new Map<string, CalendarEvent[]>();

  for (const event of events) {
    const key = getMergeKey(event);
    if (!key) continue;
    const members = candidates.get(key);
    if (members) members.push(event);
    else candidates.set(key, [event]);
  }

  const groups: MergeGroup[] = [];
  for (const [key, members] of candidates) {
    const calendarKeys = members.map(({ calendarKey }) => calendarKey);
    if (new Set(calendarKeys).size !== members.length) continue;

    const canonical = chooseCanonicalEvent(members);
    if (!canonical || members.length < 2) continue;
    groups.push({ key, canonical, members, calendarKeys });
  }

  return groups;
}
