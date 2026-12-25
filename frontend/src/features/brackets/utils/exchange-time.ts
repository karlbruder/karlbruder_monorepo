import { formatSignedClock } from "@/features/brackets/utils/match-clock";

type TimedAction = { side: string; kind: string; occurred_at?: string | null };

export function parseInstant(iso: string): number {
  return Date.parse(iso.replace(/(\.\d{3})\d+/, "$1"));
}

export function offsetSeconds(startedAt: string, occurredAt: string): number {
  return Math.floor((parseInstant(occurredAt) - parseInstant(startedAt)) / 1000);
}

export function instantAtOffset(startedAt: string, offset: number): string | null {
  const instant = new Date(parseInstant(startedAt) + offset * 1000);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

export function sameInstant(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return !a && !b;
  return parseInstant(a) === parseInstant(b);
}

export function sameTimedActions(a: TimedAction[], b: TimedAction[]): boolean {
  return a.length === b.length && a.every((item, index) => item.side === b[index].side
    && item.kind === b[index].kind && sameInstant(item.occurred_at, b[index].occurred_at));
}

export function actionTimeLabel(startedAt: string | null | undefined, occurredAt: string | null | undefined, locale: string): string | null {
  if (!occurredAt) return null;
  if (startedAt) return formatSignedClock(offsetSeconds(startedAt, occurredAt));
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(parseInstant(occurredAt)));
}
