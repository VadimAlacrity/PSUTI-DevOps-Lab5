export const dayLength = 24 * 60 * 60 * 1000;
export const zone = "Europe/Moscow";
const dayFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
});

export function localDate(instant) {
  return dayFormat.format(instant);
}

export function dayStart(date) {
  return Date.parse(date + "T00:00:00+03:00");
}

export function buildTimeline(events, start, end) {
  const visible = events
    .map(event => ({
      event,
      start: Math.max(start, Date.parse(event.starts_at)),
      end: Math.min(end, Date.parse(event.ends_at)),
    }))
    .filter(slot => slot.end > slot.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const timeline = [];
  let cursor = start;
  for (const slot of visible) {
    if (slot.start > cursor) {
      timeline.push({ start: cursor, end: slot.start });
    }
    timeline.push(slot);
    cursor = Math.max(cursor, slot.end);
  }
  if (cursor < end) timeline.push({ start: cursor, end });
  return timeline;
}
