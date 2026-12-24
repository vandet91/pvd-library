/** Minimal iCalendar writer for all-day reminders (RFC 5545). */
export interface IcsEvent { uid: string; title: string; date: Date }

const pad = (n: number) => String(n).padStart(2, "0");
const day = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** Lines may be at most 75 bytes; Khmer characters take three bytes each. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "", size = 0;
  for (const ch of line) {
    const bytes = enc.encode(ch).length;
    if (size + bytes > 74) { out += "\r\n "; size = 1; }
    out += ch; size += bytes;
  }
  return out;
}

export function buildIcs(events: IcsEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PVD Library//Loans//EN",
    ...events.flatMap((e) => {
      const end = new Date(e.date);
      end.setDate(end.getDate() + 1);
      return [
        "BEGIN:VEVENT",
        `UID:${e.uid}@pvd-library`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(end)}`,
        `SUMMARY:${esc(e.title)}`,
        // 9 am the day before
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, "TRIGGER:-PT15H", "END:VALARM",
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}

export function downloadIcs(filename: string, events: IcsEvent[]) {
  const url = URL.createObjectURL(new Blob([buildIcs(events)], { type: "text/calendar;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
