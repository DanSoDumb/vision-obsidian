// ---------- CSV import ----------
//
// Built around the TopstepX "Trades" export (one row per round-trip trade). Columns are matched by name through
// aliases, so small header changes and similar exports still import. Same rules as the web journal's importer.

const CSV_POINT_VALUES = {
  NQ: 20, MNQ: 2, ES: 50, MES: 5, YM: 5, MYM: 0.5, CL: 1000, MCL: 100, GC: 100, MGC: 10, SI: 5000, SIL: 1000,
};
const CSV_ALIASES = {
  id: ['id', 'tradeid', 'trade id'],
  symbol: ['contractname', 'contract', 'symbol', 'instrument', 'ticker'],
  enteredAt: ['enteredat', 'entrytime', 'entered', 'opentime', 'entry time', 'open time', 'date'],
  exitedAt: ['exitedat', 'exittime', 'exited', 'closetime', 'exit time', 'close time'],
  entry: ['entryprice', 'entry price', 'avgentry', 'open price', 'entry'],
  exit: ['exitprice', 'exit price', 'avgexit', 'close price', 'exit'],
  qty: ['size', 'qty', 'quantity', 'contracts', 'volume'],
  direction: ['type', 'side', 'direction', 'position'],
  fees: ['fees', 'fee'],
  commissions: ['commissions', 'commission'],
  pnl: ['pnl', 'p&l', 'profit', 'profitandloss', 'realizedpnl'],
};
const CSV_REQUIRED = ['symbol', 'enteredAt', 'entry', 'exit', 'qty', 'direction'];

/** RFC-4180 style parser: quoted fields, doubled quotes, commas and newlines inside quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = String(text).replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** "NQZ6", "MNQZ26", "/NQZ6", "CON.F.US.ENQ.Z26"-style names -> product root ("NQ"). */
function contractRoot(name) {
  const raw = String(name).trim().toUpperCase().replace(/^\//, '');
  const parts = raw.split(/[.\s]/).filter(Boolean);
  const dotted = raw.includes('.') && parts.length >= 2 ? parts[parts.length - 2] : raw;
  const root = dotted.replace(/[FGHJKMNQUVXZ]\d{1,2}$/, '');
  if (root === 'ENQ') return 'NQ';
  if (root === 'EP') return 'ES';
  return root || raw;
}

/** Keeps the wall-clock date and time exactly as written in the file (no timezone conversion). */
function parseStamp(value) {
  const v = String(value).trim();
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[,\s]+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (m) {
    let hour = Number(m[4]);
    if (m[6]) hour = (hour % 12) + (m[6].toUpperCase() === 'PM' ? 12 : 0);
    const pad = (n) => String(n).padStart(2, '0');
    const [mo, d] = Number(m[1]) > 12 ? [m[2], m[1]] : [m[1], m[2]]; // 14/12/2026 can only be day first
    return { date: `${m[3]}-${pad(mo)}-${pad(d)}`, time: `${pad(hour)}:${m[5]}` };
  }
  return null;
}

/** A timestamp cell -> milliseconds (seconds kept), for measuring how long a trade lasted. NaN if unreadable. */
function stampMs(value) {
  const v = String(value || '').trim();
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!m) return NaN;
  let hour = Number(m[4]);
  if (m[7]) hour = (hour % 12) + (m[7].toUpperCase() === 'PM' ? 12 : 0);
  const [mo, d] = +m[1] > 12 ? [+m[2], +m[1]] : [+m[1], +m[2]]; // 14/12/2026 can only be day first
  return Date.UTC(+m[3], mo - 1, d, hour, +m[5], +(m[6] || 0));
}

// ---------- time zones for imports ----------
//
// A platform writes its times in its own zone (often the computer's, or the exchange's). Import trades can read the
// file as one zone and keep the trades in another: a file in Vietnam time (GMT+7) kept in New York time, say. The
// clock moves with daylight saving where the zone has it (New York, London, Sydney); the trade's day moves with it.

/** The zones offered: [IANA name, label]. '' leaves the times as they are; 'local' is this computer's zone. */
const TIME_ZONES = [
  ['', 'As in the file'], ['Asia/Ho_Chi_Minh', 'Vietnam (GMT+7)'], ['America/New_York', 'New York (ET)'],
  ['America/Chicago', 'Chicago (CT)'], ['Europe/London', 'London (UK)'], ['UTC', 'UTC (GMT)'],
  ['Asia/Singapore', 'Singapore (GMT+8)'], ['Asia/Tokyo', 'Tokyo (GMT+9)'], ['Australia/Sydney', 'Sydney'], ['local', 'This computer'],
];

/** How many minutes `zone` is ahead of UTC at the moment `utcMs`. */
function zoneOffsetMinutes(zone, utcMs) {
  if (zone === 'UTC') return 0;
  if (zone === 'local') return -new Date(utcMs).getTimezoneOffset();
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - utcMs) / 60000);
}

/** "GMT−5", "GMT+7", "GMT+5:30": a UTC offset in minutes, as a clock reads it. */
function gmtLabel(minutes) {
  const a = Math.abs(minutes), h = Math.floor(a / 60), m = a % 60;
  return minutes ? `GMT${minutes < 0 ? '−' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}` : 'GMT';
}
// the zones whose clock moves with daylight saving, by city: their label shows today's offset, worked out each time
const DST_ZONES = { 'America/New_York': ['New York', 'ET'], 'America/Chicago': ['Chicago', 'CT'], 'Europe/London': ['London', 'UK'], 'Australia/Sydney': ['Sydney', 'AET'] };
/** A zone's name in the picker; New York and the other daylight-saving zones say their offset today ("New York (ET · GMT−5)"). */
function zoneLabel(zone, name, now = Date.now()) {
  const dst = DST_ZONES[zone];
  return dst ? `${dst[0]} (${dst[1]} · ${gmtLabel(zoneOffsetMinutes(zone, now))})` : name;
}
/** When `zone`'s clock next moves (daylight saving), within a year: { date: 'YYYY-MM-DD', offset } or null. */
function nextZoneChange(zone, now = Date.now()) {
  if (!zone || zone === 'UTC') return null;
  const DAY = 86400000, start = zoneOffsetMinutes(zone, now);
  for (let t = now + DAY; t < now + 370 * DAY; t += DAY) {
    const off = zoneOffsetMinutes(zone, t);
    if (off === start) continue;
    // the day it happened, in that zone's own calendar
    let lo = t - DAY, hi = t;
    while (hi - lo > 3600000) { const mid = (lo + hi) / 2; if (zoneOffsetMinutes(zone, mid) === start) lo = mid; else hi = mid; }
    return { date: new Date(hi + off * 60000).toISOString().slice(0, 10), offset: off };
  }
  return null;
}

/** A wall-clock date and time ("2026-10-28", "21:18" or "21:18:05") read in `from`, as the wall clock in `to`. */
function convertWallTime(date, time, from, to) {
  const m = String(time || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/), d = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || !d || !from || !to || from === to) return { date, time };
  const naive = Date.UTC(+d[1], +d[2] - 1, +d[3], +m[1], +m[2], +(m[3] || 0));
  // the offset at the moment itself: guess with the naive time, then check once (right except inside a DST jump)
  let utc = naive - zoneOffsetMinutes(from, naive) * 60000;
  utc = naive - zoneOffsetMinutes(from, utc) * 60000;
  const wall = new Date(utc + zoneOffsetMinutes(to, utc) * 60000).toISOString();
  return { date: wall.slice(0, 10), time: wall.slice(11, m[3] === undefined ? 16 : 19) };
}

/** A trade moved from zone `from` to zone `to`: its day and time, and the times of its pyramid entries and partial
 *  exits ("20:56:29 · 1 @ 29529.25") by the same amount. Its id stays, so importing the file again finds it. */
function shiftTradeZone(t, from, to) {
  if (!from || !to || from === to) return t;
  const moved = convertWallTime(t.date, t.time, from, to);
  const minutes = (Date.parse(`${moved.date}T${moved.time.slice(0, 5)}:00Z`) - Date.parse(`${t.date}T${String(t.time).slice(0, 5)}:00Z`)) / 60000;
  if (!Number.isFinite(minutes)) return t;
  const leg = (s) => String(s).replace(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/, (all, h, mi, sec) => {
    const total = ((((+h * 60 + +mi + minutes) % 1440) + 1440) % 1440);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}${sec === undefined ? '' : `:${sec}`}`;
  });
  return { ...t, date: moved.date, time: moved.time, ...(t.entries ? { entries: t.entries.map(leg) } : {}), ...(t.exits ? { exits: t.exits.map(leg) } : {}) };
}
