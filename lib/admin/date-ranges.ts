const london = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function parts(date: Date) {
  return Object.fromEntries(london.formatToParts(date).map(part => [part.type, Number(part.value)]));
}

// Convert London midnight to UTC without relying on installed MySQL zone tables.
function midnight(year: number, month: number, day: number) {
  const wallTime = Date.UTC(year, month - 1, day);
  let timestamp = wallTime;
  for (let attempt = 0; attempt < 3; attempt++) {
    const p = parts(new Date(timestamp));
    const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - timestamp;
    timestamp = wallTime - offset;
  }
  return new Date(timestamp);
}

export function getLondonDateRanges(now = new Date()) {
  const { year, month, day } = parts(now);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const monday = day - ((weekday + 6) % 7);
  return {
    today: [midnight(year, month, day), midnight(year, month, day + 1)],
    week: [midnight(year, month, monday), midnight(year, month, monday + 7)],
    month: [midnight(year, month, 1), midnight(year, month + 1, 1)],
  };
}
