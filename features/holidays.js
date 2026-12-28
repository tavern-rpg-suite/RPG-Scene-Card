/* ============================================================
   RPG SCENE CARD — HOLIDAYS & SPECIAL DATES (1.7.0)
   ------------------------------------------------------------
   Per-chat manual dates/birthdays + seasonal world pool + smart
   random dice with cooldown, quiet window before manual dates,
   and a day-before anticipation hint for the main model.
   Zero extra tokens on ordinary days; zero changes to core prompts.
   ============================================================ */

import { getContext } from '../../../../extensions.js';
import {
    HOLIDAY_POOL_PROMPT_RU,
    HOLIDAY_POOL_PROMPT_EN,
    HOLIDAY_ONE_PROMPT_RU,
    HOLIDAY_ONE_PROMPT_EN,
} from '../core/constants.js';
import { state } from '../core/state.js';
import { apiKey, apiUrl, apiModel, wantsStrictJson } from '../core/api.js';
import { cardNorm, storyCards } from '../core/utils.js';

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const META_KEY = 'rpg_scene_holidays';
const MAX_MANUAL = 100;
const MAX_POOL_PER_SEASON = 30;
const MAX_LOG = 500;
const MAX_CARD_CHARS = 5000;
const MAX_LORE_CHARS = 5000;
const MAX_SCENE_CHARS = 2000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const LETTER = 'A-Za-zА-Яа-яЁё';

const MONTHS_EN_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTHS_EN_SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTHS_RU_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_RU_NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS_RU_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTHS_EN_SEPT = ['sept'];
const MONTHS_RU_SENT = ['сент'];

const DAYS_IN_MONTH_REF = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const SEASON_LABELS = {
    ru: { winter: 'зима', spring: 'весна', summer: 'лето', autumn: 'осень' },
    en: { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn' },
};

const BASIC_HOLIDAYS = {
    ru: [
        { day: 1, month: 1, emoji: '🎆', name: 'Новый год' },
        { day: 14, month: 2, emoji: '💝', name: 'День всех влюблённых' },
        { day: 1, month: 5, emoji: '🌸', name: 'Праздник весны' },
        { day: 21, month: 6, emoji: '☀️', name: 'Летнее солнцестояние' },
        { day: 31, month: 10, emoji: '🎃', name: 'Канун всех святых' },
        { day: 25, month: 12, emoji: '🎄', name: 'Рождество' },
    ],
    en: [
        { day: 1, month: 1, emoji: '🎆', name: 'New Year' },
        { day: 14, month: 2, emoji: '💝', name: 'Valentine\'s Day' },
        { day: 1, month: 5, emoji: '🌸', name: 'May Day' },
        { day: 21, month: 6, emoji: '☀️', name: 'Summer Solstice' },
        { day: 31, month: 10, emoji: '🎃', name: 'All Hallows\' Eve' },
        { day: 25, month: 12, emoji: '🎄', name: 'Christmas' },
    ],
};

function uid(prefix = 'h') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function cleanStr(v, max = 100) {
    return String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanEmoji(v) {
    return cleanStr(v, 16);
}

function cleanDay(v) {
    const n = parseInt(v, 10);
    if (!Number.isFinite(n)) return 1;
    return Math.max(1, Math.min(31, n));
}

function cleanMonth(v) {
    const n = parseInt(v, 10);
    if (!Number.isFinite(n)) return 1;
    return Math.max(1, Math.min(12, n));
}

function cleanId(v, prefix = 'h') {
    const raw = String(v ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
    if (!raw || FORBIDDEN_KEYS.has(raw)) return uid(prefix);
    return raw;
}

function lower(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е');
}

function emptyMeta() {
    return {
        manual: [],
        pool: { winter: [], spring: [], summer: [], autumn: [] },
        log: {},
        daySeq: 0,
        lastHolidayOrdinal: null,
        lastHolidaySeq: null,
    };
}

function sanitizeManualList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const name = cleanStr(item.name, 100);
        if (!name) continue;
        const month = cleanMonth(item.month);
        const maxD = month === 2 ? 29 : DAYS_IN_MONTH_REF[month - 1];
        const day = Math.min(cleanDay(item.day), maxD);
        out.push({
            id: cleanId(item.id, 'hm'),
            day,
            month,
            emoji: cleanEmoji(item.emoji) || '🎉',
            name,
            note: cleanStr(item.note, 140),
        });
        if (out.length >= MAX_MANUAL) break;
    }
    return out;
}

function sanitizePool(poolObj) {
    const out = { winter: [], spring: [], summer: [], autumn: [] };
    if (!poolObj || typeof poolObj !== 'object' || Array.isArray(poolObj)) return out;
    for (const season of SEASONS) {
        const arr = poolObj[season];
        if (!Array.isArray(arr)) continue;
        for (const item of arr) {
            if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
            const name = cleanStr(item.name, 100);
            if (!name) continue;
            out[season].push({
                id: cleanId(item.id, 'hp'),
                emoji: cleanEmoji(item.emoji) || '🎉',
                name,
                note: cleanStr(item.note, 140),
                used: !!item.used,
            });
            if (out[season].length >= MAX_POOL_PER_SEASON) break;
        }
    }
    return out;
}

function sanitizeLog(logObj) {
    const out = Object.create(null);
    if (!logObj || typeof logObj !== 'object' || Array.isArray(logObj)) return {};
    const keys = Object.keys(logObj).filter(k => !FORBIDDEN_KEYS.has(k));
    const keep = keys.slice(-MAX_LOG);
    const plain = {};
    for (const k of keep) {
        const v = logObj[k];
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        const kind = v.kind === 'manual' || v.kind === 'random' ? v.kind : 'none';
        plain[cleanStr(k, 80)] = {
            kind,
            text: kind === 'none' ? '' : cleanStr(v.text, 200),
            at: Number.isFinite(Number(v.at)) ? Number(v.at) : 0,
        };
    }
    void out;
    return plain;
}

export function getHolidayMeta() {
    const ctx = getContext();
    const md = ctx.chatMetadata;
    if (!md || typeof md !== 'object') return emptyMeta();
    const raw = md[META_KEY];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        const fresh = emptyMeta();
        md[META_KEY] = fresh;
        return fresh;
    }
    const clean = {
        manual: sanitizeManualList(raw.manual),
        pool: sanitizePool(raw.pool),
        log: sanitizeLog(raw.log),
        daySeq: Number.isFinite(Number(raw.daySeq)) ? Math.max(0, Math.floor(Number(raw.daySeq))) : 0,
        lastHolidayOrdinal: Number.isFinite(Number(raw.lastHolidayOrdinal)) ? Number(raw.lastHolidayOrdinal) : null,
        lastHolidaySeq: Number.isFinite(Number(raw.lastHolidaySeq)) ? Number(raw.lastHolidaySeq) : null,
    };
    md[META_KEY] = clean;
    return clean;
}

export function saveHolidayMeta(meta) {
    const ctx = getContext();
    if (ctx.chatMetadata && typeof ctx.chatMetadata === 'object' && meta) {
        ctx.chatMetadata[META_KEY] = meta;
    }
    try {
        if (typeof ctx.saveMetadata === 'function') ctx.saveMetadata();
    } catch (e) {
        console.warn('[RPG Scene Card] holiday metadata save failed:', e);
    }
}

export function formatHoliday(item) {
    if (!item) return '';
    const name = cleanStr(item.name, 100);
    if (!name) return '';
    const emoji = cleanEmoji(item.emoji);
    const note = cleanStr(item.note, 140);
    return `${emoji ? emoji + ' ' : ''}${name}${note ? ` (${note})` : ''}`;
}

/* ===================== CRUD: MANUAL ===================== */
export function addManualHoliday({ day, month, emoji, name, note }) {
    const cleanName = cleanStr(name, 100);
    if (!cleanName) return null;
    const meta = getHolidayMeta();
    if (meta.manual.length >= MAX_MANUAL) return null;
    const m = cleanMonth(month);
    const maxD = m === 2 ? 29 : DAYS_IN_MONTH_REF[m - 1];
    const d = Math.min(cleanDay(day), maxD);
    const entry = { id: uid('hm'), day: d, month: m, emoji: cleanEmoji(emoji) || '🎉', name: cleanName, note: cleanStr(note, 140) };
    meta.manual.push(entry);
    meta.manual.sort((a, b) => a.month - b.month || a.day - b.day);
    // Drop cached 'none' decision for any same month/day key so newly added date applies cleanly
    clearMatchingNoneLogs(meta, m, d);
    saveHolidayMeta(meta);
    return entry;
}

export function updateManualHoliday(id, patch = {}) {
    const meta = getHolidayMeta();
    const item = meta.manual.find(x => x.id === id);
    if (!item) return null;
    if (patch.name !== undefined) {
        const nm = cleanStr(patch.name, 100);
        if (!nm) return null;
        item.name = nm;
    }
    if (patch.emoji !== undefined) item.emoji = cleanEmoji(patch.emoji) || '🎉';
    if (patch.note !== undefined) item.note = cleanStr(patch.note, 140);
    if (patch.month !== undefined) item.month = cleanMonth(patch.month);
    if (patch.day !== undefined) item.day = cleanDay(patch.day);
    const maxD = item.month === 2 ? 29 : DAYS_IN_MONTH_REF[item.month - 1];
    item.day = Math.min(item.day, maxD);
    meta.manual.sort((a, b) => a.month - b.month || a.day - b.day);
    clearMatchingNoneLogs(meta, item.month, item.day);
    saveHolidayMeta(meta);
    return item;
}

export function removeManualHoliday(id) {
    const meta = getHolidayMeta();
    const idx = meta.manual.findIndex(x => x.id === id);
    if (idx < 0) return false;
    meta.manual.splice(idx, 1);
    saveHolidayMeta(meta);
    return true;
}

export function addBasicHolidays(lang = 'en') {
    const meta = getHolidayMeta();
    const presets = BASIC_HOLIDAYS[lang === 'ru' ? 'ru' : 'en'];
    let added = 0;
    for (const p of presets) {
        if (meta.manual.length >= MAX_MANUAL) break;
        if (meta.manual.some(x => x.month === p.month && x.day === p.day)) continue;
        meta.manual.push({ id: uid('hm'), day: p.day, month: p.month, emoji: p.emoji, name: p.name });
        clearMatchingNoneLogs(meta, p.month, p.day);
        added++;
    }
    if (added) {
        meta.manual.sort((a, b) => a.month - b.month || a.day - b.day);
        saveHolidayMeta(meta);
    }
    return added;
}

function clearMatchingNoneLogs(meta, month, day) {
    const suffix = `-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    for (const k of Object.keys(meta.log)) {
        if (k.endsWith(suffix) && meta.log[k]?.kind === 'none') delete meta.log[k];
    }
}

/* ===================== CRUD: SEASONAL POOL ===================== */
export function addPoolHoliday(season, { emoji, name, note }) {
    if (!SEASONS.includes(season)) return null;
    const cleanName = cleanStr(name, 100);
    if (!cleanName) return null;
    const meta = getHolidayMeta();
    if (meta.pool[season].length >= MAX_POOL_PER_SEASON) return null;
    const entry = { id: uid('hp'), emoji: cleanEmoji(emoji) || '🎉', name: cleanName, note: cleanStr(note, 140), used: false };
    meta.pool[season].push(entry);
    saveHolidayMeta(meta);
    return entry;
}

export function updatePoolHoliday(season, id, patch = {}) {
    if (!SEASONS.includes(season)) return null;
    const meta = getHolidayMeta();
    const item = meta.pool[season].find(x => x.id === id);
    if (!item) return null;
    if (patch.name !== undefined) {
        const nm = cleanStr(patch.name, 100);
        if (!nm) return null;
        item.name = nm;
    }
    if (patch.emoji !== undefined) item.emoji = cleanEmoji(patch.emoji) || '🎉';
    if (patch.note !== undefined) item.note = cleanStr(patch.note, 140);
    if (patch.used !== undefined) item.used = !!patch.used;
    saveHolidayMeta(meta);
    return item;
}

export function removePoolHoliday(season, id) {
    if (!SEASONS.includes(season)) return false;
    const meta = getHolidayMeta();
    const idx = meta.pool[season].findIndex(x => x.id === id);
    if (idx < 0) return false;
    meta.pool[season].splice(idx, 1);
    saveHolidayMeta(meta);
    return true;
}

export function clearPoolHolidays() {
    const meta = getHolidayMeta();
    for (const k of SEASONS) meta.pool[k] = [];
    saveHolidayMeta(meta);
    return true;
}

export function pinPoolHolidayToDate(season, id, { day, month }) {
    if (!SEASONS.includes(season)) return null;
    const meta = getHolidayMeta();
    if (meta.manual.length >= MAX_MANUAL) return null;
    const idx = meta.pool[season].findIndex(x => x.id === id);
    if (idx < 0) return null;
    const item = meta.pool[season][idx];
    const m = cleanMonth(month);
    const maxD = m === 2 ? 29 : DAYS_IN_MONTH_REF[m - 1];
    const d = Math.min(cleanDay(day), maxD);
    meta.pool[season].splice(idx, 1);
    const entry = {
        id: uid('hm'),
        day: d,
        month: m,
        emoji: cleanEmoji(item.emoji) || '🎉',
        name: item.name,
        note: cleanStr(item.note, 140),
    };
    meta.manual.push(entry);
    meta.manual.sort((a, b) => a.month - b.month || a.day - b.day);
    clearMatchingNoneLogs(meta, m, d);
    saveHolidayMeta(meta);
    return entry;
}

/* ===================== DATE & SEASON PARSER ===================== */
export function seasonOfMonth(month) {
    const m = Number(month);
    if (m === 12 || m === 1 || m === 2) return 'winter';
    if (m >= 3 && m <= 5) return 'spring';
    if (m >= 6 && m <= 8) return 'summer';
    if (m >= 9 && m <= 11) return 'autumn';
    return null;
}

export function seasonFromWeather(weatherStr) {
    const w = lower(weatherStr);
    if (!w) return null;
    if (/(snow|blizzard|frost|freez|ice|icy|sleet|❄️|🌨|☃|снег|мороз|метел|вьюг|гололед|иней|льдин)/.test(w)) return 'winter';
    if (/(blossom|bloom|cherry|sakura|spring|melt|🌸|🌷|цвет|весен|капел|сакур|сирен)/.test(w)) return 'spring';
    if (/(heatwave|scorching|swelter|humid|sunburn|sultry|summer|жар|зной|душно|лето|летн|солнцеп[её]к)/.test(w)) return 'summer';
    if (/(leaf|leaves|autumn|fall|october|november|drizzl|fog|mist|🍂|🍁|листопад|осен|сыро|туман|сентябр|октябр|ноябр)/.test(w)) return 'autumn';
    return null;
}

function findMonthWord(s) {
    const sets = [
        MONTHS_EN_FULL,
        MONTHS_RU_GEN,
        MONTHS_RU_NOM,
        MONTHS_EN_SHORT,
        MONTHS_RU_SHORT,
    ];
    for (const list of sets) {
        const re = new RegExp(`(^|[^${LETTER}])(${list.join('|')})\\.?(?![${LETTER}])`, 'i');
        const m = re.exec(s);
        if (m) {
            const idx = list.indexOf(lower(m[2]));
            if (idx >= 0) return { index: m.index + m[1].length, len: m[2].length, month: idx + 1 };
        }
    }
    if (new RegExp(`(^|[^${LETTER}])(${MONTHS_EN_SEPT.join('|')})\\.?(?![${LETTER}])`, 'i').test(s)) {
        const m = new RegExp(`(^|[^${LETTER}])(${MONTHS_EN_SEPT.join('|')})\\.?(?![${LETTER}])`, 'i').exec(s);
        return { index: m.index + m[1].length, len: m[2].length, month: 9 };
    }
    if (new RegExp(`(^|[^${LETTER}])(${MONTHS_RU_SENT.join('|')})\\.?(?![${LETTER}])`, 'i').test(s)) {
        const m = new RegExp(`(^|[^${LETTER}])(${MONTHS_RU_SENT.join('|')})\\.?(?![${LETTER}])`, 'i').exec(s);
        return { index: m.index + m[1].length, len: m[2].length, month: 9 };
    }
    return null;
}

function utcOrdinal(year, month, day) {
    const d = new Date(Date.UTC(2000, month - 1, day));
    d.setUTCFullYear(year, month - 1, day);
    return Math.floor(d.getTime() / 86400000);
}

export function parseDateInfo(dateStr) {
    const s = String(dateStr || '').trim();
    if (!s) return { hasCalendar: false, year: null, month: null, day: null, dateKey: '', ordinal: null, season: null };

    // 1. Named month (EN/RU full or abbreviated)
    const mon = findMonthWord(s);
    if (mon) {
        const before = s.slice(Math.max(0, mon.index - 10), mon.index);
        const after = s.slice(mon.index + mon.len, mon.index + mon.len + 10);
        let day = null;
        const b = /(\d{1,2})(?:st|nd|rd|th|-?е|-?го)?\s*(?:of\s+)?$/i.exec(before);
        const a = /^[\s.]*(\d{1,2})(?!\d)/.exec(after);
        if (b) day = parseInt(b[1], 10);
        else if (a) day = parseInt(a[1], 10);
        if (day && day >= 1 && day <= 31) {
            const yearM = /(^|[^\d])(\d{3,4})(?!\d)/.exec(s.slice(mon.index + mon.len));
            const yearBefore = /(^|[^\d])(\d{4})(?!\d)/.exec(s.slice(0, mon.index));
            const rawYear = yearM ? parseInt(yearM[2], 10) : (yearBefore ? parseInt(yearBefore[2], 10) : null);
            const hasYear = rawYear !== null && rawYear >= 1;
            const refYear = hasYear ? rawYear : 2001;
            const month = mon.month;
            const maxD = month === 2 ? 29 : DAYS_IN_MONTH_REF[month - 1];
            const safeDay = Math.min(day, maxD);
            const mm = String(month).padStart(2, '0');
            const dd = String(safeDay).padStart(2, '0');
            return {
                hasCalendar: true,
                year: hasYear ? rawYear : null,
                month,
                day: safeDay,
                dateKey: `${hasYear ? rawYear : 'y'}-${mm}-${dd}`,
                ordinal: hasYear ? utcOrdinal(refYear, month, safeDay) : utcOrdinal(2001, month, safeDay),
                season: seasonOfMonth(month),
            };
        }
    }

    // 2. Numeric ISO YYYY-MM-DD or DD.MM.YYYY / DD/MM/YYYY
    const iso = /(^|[^\d])(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(s);
    if (iso) {
        const y = parseInt(iso[2], 10), m = parseInt(iso[3], 10), d = parseInt(iso[4], 10);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return {
                hasCalendar: true,
                year: y,
                month: m,
                day: d,
                dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
                ordinal: utcOrdinal(y, m, d),
                season: seasonOfMonth(m),
            };
        }
    }
    const dmy = /(^|[^\d])(\d{1,2})([./])(\d{1,2})\3(\d{2,4})(?!\d)/.exec(s);
    if (dmy) {
        const d = parseInt(dmy[2], 10), m = parseInt(dmy[4], 10);
        let y = parseInt(dmy[5], 10);
        if (dmy[5].length === 2) y += y >= 70 ? 1900 : 2000;
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return {
                hasCalendar: true,
                year: y,
                month: m,
                day: d,
                dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
                ordinal: utcOrdinal(y, m, d),
                season: seasonOfMonth(m),
            };
        }
    }

    // 3. Short numeric DD.MM or DD/MM without year
    const dm = /(^|[^\d])(\d{1,2})([./])(\d{1,2})(?!\d|[./]\d)/.exec(s);
    if (dm) {
        const d = parseInt(dm[2], 10), m = parseInt(dm[4], 10);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return {
                hasCalendar: true,
                year: null,
                month: m,
                day: d,
                dateKey: `y-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
                ordinal: utcOrdinal(2001, m, d),
                season: seasonOfMonth(m),
            };
        }
    }

    // 4. Fantasy / non-standard calendar (e.g. "Day 14", "День 14", or arbitrary label)
    const dayNum = new RegExp(`(^|[^${LETTER}])(day|день)\\s*(\\d{1,5})(?!\\d)`, 'i').exec(s);
    if (dayNum) {
        const n = parseInt(dayNum[3], 10);
        return { hasCalendar: false, year: null, month: null, day: n, dateKey: `raw:day:${n}`, ordinal: n, season: null };
    }
    return {
        hasCalendar: false,
        year: null,
        month: null,
        day: null,
        dateKey: `raw:${lower(s).replace(/\s+/g, ' ').trim().slice(0, 60)}`,
        ordinal: null,
        season: null,
    };
}

function daysBetweenTodayAndManual(info, m, d) {
    const year = info.year != null ? info.year : 2001;
    const todayOrd = utcOrdinal(year, info.month, info.day);
    // Try current year first, then next year (handles Dec 31 -> Jan 1 wrap cleanly)
    for (const y of [year, year + 1]) {
        const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
        const safeDay = (m === 2 && d === 29 && !leap) ? 28 : d;
        const diff = utcOrdinal(y, m, safeDay) - todayOrd;
        if (diff > 0) return diff;
    }
    return 366;
}

export function daysUntilNextManual(meta, info) {
    if (!info || !info.hasCalendar || !meta || !Array.isArray(meta.manual) || !meta.manual.length) return null;
    let best = Infinity;
    let entries = [];
    for (const h of meta.manual) {
        const diff = daysBetweenTodayAndManual(info, h.month, h.day);
        if (diff < best) { best = diff; entries = [h]; }
        else if (diff === best) entries.push(h);
    }
    return Number.isFinite(best) && best <= 365 ? { days: best, entries } : null;
}

function manualMatchesToday(meta, info) {
    if (!info || !info.hasCalendar || !meta || !Array.isArray(meta.manual)) return [];
    return meta.manual.filter(h => h.month === info.month && h.day === info.day);
}

/* ===================== LORE & CARD SCANNER ===================== */
function pushUniqueText(bucket, seen, rawText) {
    const norm = cardNorm(rawText);
    if (!norm) return;
    const key = norm.slice(0, 120).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    bucket.push(norm);
}

function collectBookEntries(book, bucket, seen) {
    if (!book || typeof book !== 'object') return;
    const entries = book.entries;
    if (!entries) return;
    const arr = Array.isArray(entries) ? entries : Object.values(entries);
    for (const e of arr) {
        if (!e || typeof e !== 'object') continue;
        if (e.disable === true || e.enabled === false) continue;
        const body = e.content || '';
        const title = e.comment || (Array.isArray(e.keys) ? e.keys.slice(0, 3).join(', ') : (Array.isArray(e.key) ? e.key.slice(0, 3).join(', ') : ''));
        if (!String(body).trim()) continue;
        pushUniqueText(bucket, seen, title ? `[${title}] ${body}` : body);
    }
}

export async function gatherHolidaySources() {
    const s = state.settings;
    const ctx = getContext();
    const out = [];

    if (s.holidayScanCard !== false) {
        const parts = [];
        for (const ch of storyCards()) {
            const txt = cardNorm([ch.description, ch.personality, ch.scenario].filter(Boolean).join('\n'));
            if (txt) parts.push(`${ch.name}: ${txt}`);
        }
        const joined = parts.join('\n\n').slice(0, MAX_CARD_CHARS);
        if (joined) out.push(`Characters:\n${joined}`);
    }

    if (s.holidayScanLore !== false) {
        const bucket = [];
        const seen = new Set();
        const bookNames = new Set();

        for (const ch of storyCards()) {
            const book = ch?.data?.character_book || ch?.character_book;
            if (book) collectBookEntries(book, bucket, seen);
            const extWorld = ch?.data?.extensions?.world;
            if (typeof extWorld === 'string' && extWorld.trim()) bookNames.add(extWorld.trim());
        }
        const chatWorld = ctx.chatMetadata?.world_info;
        if (typeof chatWorld === 'string' && chatWorld.trim()) bookNames.add(chatWorld.trim());

        try {
            const wi = await import('../../../../world-info.js');
            if (Array.isArray(wi.selected_world_info)) {
                wi.selected_world_info.forEach(n => { if (typeof n === 'string' && n.trim()) bookNames.add(n.trim()); });
            }
            if (typeof wi.loadWorldInfo === 'function') {
                for (const name of bookNames) {
                    try {
                        const data = await wi.loadWorldInfo(name);
                        if (data) collectBookEntries(data, bucket, seen);
                    } catch (e) { /* missing or unreadable book */ }
                }
            }
        } catch (e) {
            /* world-info module unavailable */
        }

        const joined = bucket.join('\n').slice(0, MAX_LORE_CHARS);
        if (joined) out.push(`Lorebook:\n${joined}`);
    }

    if (s.holidayScanScene) {
        const sceneParts = [];
        const ownScen = ctx.chatMetadata && typeof ctx.chatMetadata.scenario === 'string' ? ctx.chatMetadata.scenario.trim() : '';
        if (ownScen) sceneParts.push(`Scenario: ${ownScen}`);
        const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
        let taken = 0;
        for (let i = 0; i < chat.length && taken < 3; i++) {
            const m = chat[i];
            if (!m || m.is_system || !String(m.mes || '').trim()) continue;
            sceneParts.push(`${m.name || 'Role'}: ${cardNorm(m.mes).slice(0, 600)}`);
            taken++;
        }
        const joined = sceneParts.join('\n\n').slice(0, MAX_SCENE_CHARS);
        if (joined) out.push(`Opening / scenario:\n${joined}`);
    }

    return out.join('\n\n');
}

/* ===================== MODEL CALLS ===================== */
function extractJsonObject(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    const match = text.match(/\{[\s\S]*\}/);
    try { return JSON.parse(match ? match[0] : text); } catch (e) { return null; }
}

export async function generateWorldHolidays(signal = null) {
    if (!apiKey()) throw new Error('API key is not set');
    const s = state.settings;
    const lang = s.language === 'ru' ? 'ru' : 'en';
    const sys = lang === 'ru' ? HOLIDAY_POOL_PROMPT_RU : HOLIDAY_POOL_PROMPT_EN;
    const sources = await gatherHolidaySources();
    const userMsg = sources || (lang === 'ru' ? 'Общий бытовой мир без заданного лорбука.' : 'General everyday setting without a specific lorebook.');
    const endpointUrl = apiUrl() + '/chat/completions';
    let strict = wantsStrictJson(endpointUrl);

    for (let i = 0; i < 2; i++) {
        const res = await fetch(endpointUrl, {
            method: 'POST',
            signal: signal || undefined,
            headers: { 'Authorization': `Bearer ${apiKey().trim()}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: apiModel(),
                messages: [
                    { role: 'system', content: sys },
                    { role: 'user', content: userMsg },
                ],
                temperature: Math.min(1.0, Math.max(0.5, Number(s.temperature) || 0.8)),
                ...(strict ? { response_format: { type: 'json_object' } } : {}),
            }),
        });
        if (!res.ok) {
            if (i === 0 && strict && [400, 404, 422].includes(res.status)) { strict = false; continue; }
            let detail = '';
            try { detail = (await res.json())?.error?.message || ''; } catch (e2) { /* ignore */ }
            throw new Error(`HTTP ${res.status}${detail ? ' — ' + detail : ''}`);
        }
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content || '';
        const parsed = extractJsonObject(content);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error(lang === 'ru' ? 'Модель не вернула JSON праздников.' : 'The model did not return holiday JSON.');
        }

        const meta = getHolidayMeta();
        let added = 0;
        for (const season of SEASONS) {
            const arr = parsed[season];
            if (!Array.isArray(arr)) continue;
            for (const raw of arr) {
                if (!raw || typeof raw !== 'object') continue;
                const name = cleanStr(raw.name, 100);
                if (!name) continue;
                const exists = meta.pool[season].some(x => lower(x.name) === lower(name));
                if (exists || meta.pool[season].length >= MAX_POOL_PER_SEASON) continue;
                meta.pool[season].push({
                    id: uid('hp'),
                    emoji: cleanEmoji(raw.emoji) || '🎉',
                    name,
                    note: cleanStr(raw.note, 140),
                    used: false,
                });
                added++;
            }
        }
        saveHolidayMeta(meta);
        const total = SEASONS.reduce((acc, k) => acc + meta.pool[k].length, 0);
        return { added, total };
    }
    return { added: 0, total: 0 };
}

export async function generateOneHoliday(season, dateStr, weatherStr, signal = null) {
    if (!apiKey()) return null;
    const s = state.settings;
    const lang = s.language === 'ru' ? 'ru' : 'en';
    const seasonWord = (SEASON_LABELS[lang] && SEASON_LABELS[lang][season]) || season || (lang === 'ru' ? 'текущее' : 'current');
    const sys = (lang === 'ru' ? HOLIDAY_ONE_PROMPT_RU : HOLIDAY_ONE_PROMPT_EN)
        .replace('{season}', seasonWord)
        .replace('{date}', cleanStr(dateStr, 80) || '-')
        .replace('{weather}', cleanStr(weatherStr, 80) || '-');
    const sources = await gatherHolidaySources();
    const userMsg = sources ? sources.slice(0, 3000) : (lang === 'ru' ? 'Придумай один короткий праздник.' : 'Invent one short holiday.');
    const endpointUrl = apiUrl() + '/chat/completions';
    const strict = wantsStrictJson(endpointUrl);

    try {
        const res = await fetch(endpointUrl, {
            method: 'POST',
            signal: signal || undefined,
            headers: { 'Authorization': `Bearer ${apiKey().trim()}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: apiModel(),
                messages: [
                    { role: 'system', content: sys },
                    { role: 'user', content: userMsg },
                ],
                temperature: Math.min(1.0, Math.max(0.5, Number(s.temperature) || 0.8)),
                max_tokens: 120,
                ...(strict ? { response_format: { type: 'json_object' } } : {}),
            }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        const parsed = extractJsonObject(data?.choices?.[0]?.message?.content || '');
        if (!parsed || typeof parsed !== 'object') return null;
        const name = cleanStr(parsed.name, 100);
        if (!name) return null;
        return { emoji: cleanEmoji(parsed.emoji) || '🎉', name, note: cleanStr(parsed.note, 140) };
    } catch (e) {
        if (signal && signal.aborted) return null;
        console.warn('[RPG Scene Card] single holiday micro-call failed:', e);
        return null;
    }
}

/* ===================== TURN RESOLVER ===================== */
function pickFromSeasonPool(meta, season) {
    const pickFrom = (arr) => {
        if (!Array.isArray(arr) || !arr.length) return null;
        let candidates = arr.filter(x => !x.used);
        if (!candidates.length) {
            // Cycle cleanly if all seasonal holidays were already celebrated in earlier years
            arr.forEach(x => { x.used = false; });
            candidates = arr;
        }
        const chosen = candidates[Math.floor(Math.random() * candidates.length)];
        if (chosen) chosen.used = true;
        return chosen;
    };

    if (season && SEASONS.includes(season)) {
        const picked = pickFrom(meta.pool[season]);
        return picked; // strictly never leak another season's holiday
    }
    // Non-calendar date without a weather season clue: pick from any populated pool bucket
    const all = SEASONS.flatMap(k => meta.pool[k]);
    return pickFrom(all);
}

function daysSinceLastHoliday(meta, info) {
    if (info.hasCalendar && info.ordinal != null && meta.lastHolidayOrdinal != null) {
        const diff = info.ordinal - meta.lastHolidayOrdinal;
        if (diff >= 0) return diff;
    }
    if (meta.lastHolidaySeq != null) return Math.max(0, meta.daySeq - meta.lastHolidaySeq);
    return Infinity;
}

function setCachedDay(meta, info, kind, text) {
    if (!info.dateKey) return;
    meta.log[info.dateKey] = { kind, text: kind === 'none' ? '' : text, at: Date.now() };
    const keys = Object.keys(meta.log);
    if (keys.length > MAX_LOG) {
        keys.slice(0, keys.length - MAX_LOG).forEach(k => delete meta.log[k]);
    }
}

export async function resolveHolidayForCard(data, prevCard = null, signal = null) {
    const s = state.settings;
    if (!s.holidaysEnabled || !data || !data.date) return '';
    const info = parseDateInfo(data.date);
    if (!info.dateKey) return '';

    const meta = getHolidayMeta();

    // 1. Manual holiday / birthday matching today — always 100% wins
    const manualHits = manualMatchesToday(meta, info);
    if (manualHits.length) {
        const text = manualHits.map(formatHoliday).filter(Boolean).join(' · ');
        data.holiday = text;
        setCachedDay(meta, info, 'manual', text);
        if (info.ordinal != null) meta.lastHolidayOrdinal = info.ordinal;
        meta.lastHolidaySeq = meta.daySeq;
        saveHolidayMeta(meta);
        return text;
    }

    // 2. Existing decision locked for this exact date (swipe / regen / same day)
    if (meta.log[info.dateKey]) {
        const cached = meta.log[info.dateKey];
        if (cached.kind !== 'none' && cached.text) {
            data.holiday = cached.text;
            return cached.text;
        }
        delete data.holiday;
        return '';
    }

    // 3. Same date as previous card — never roll dice mid-day
    if (prevCard && prevCard.date) {
        const prevInfo = parseDateInfo(prevCard.date);
        if (prevInfo.dateKey && prevInfo.dateKey === info.dateKey) {
            const carried = cleanStr(prevCard.holiday, 200);
            setCachedDay(meta, info, carried ? 'random' : 'none', carried);
            if (carried) data.holiday = carried; else delete data.holiday;
            saveHolidayMeta(meta);
            return carried;
        }
    }

    // 4. New gaming day
    meta.daySeq = (meta.daySeq || 0) + 1;

    const chance = Math.max(0, Math.min(20, Number(s.holidayChance ?? 7)));
    if (chance <= 0) {
        setCachedDay(meta, info, 'none', '');
        saveHolidayMeta(meta);
        return '';
    }

    // Quiet window before an upcoming manual holiday
    const quietBefore = Math.max(0, Math.min(7, Number(s.holidayQuietBefore ?? 2)));
    const upcoming = daysUntilNextManual(meta, info);
    if (upcoming && upcoming.days <= quietBefore) {
        setCachedDay(meta, info, 'none', '');
        saveHolidayMeta(meta);
        return '';
    }

    // Cooldown after any previous holiday
    const cooldown = Math.max(0, Math.min(30, Number(s.holidayCooldown ?? 6)));
    if (daysSinceLastHoliday(meta, info) < cooldown) {
        setCachedDay(meta, info, 'none', '');
        saveHolidayMeta(meta);
        return '';
    }

    // Roll the dice!
    if (Math.random() * 100 >= chance) {
        setCachedDay(meta, info, 'none', '');
        saveHolidayMeta(meta);
        return '';
    }

    const season = info.season || seasonFromWeather(data.weather);
    let chosen = pickFromSeasonPool(meta, season);
    if (!chosen && apiKey()) {
        chosen = await generateOneHoliday(season, data.date, data.weather, signal);
    }

    if (!chosen) {
        setCachedDay(meta, info, 'none', '');
        saveHolidayMeta(meta);
        return '';
    }

    const text = formatHoliday(chosen);
    data.holiday = text;
    setCachedDay(meta, info, 'random', text);
    if (info.ordinal != null) meta.lastHolidayOrdinal = info.ordinal;
    meta.lastHolidaySeq = meta.daySeq;
    saveHolidayMeta(meta);
    return text;
}

/* ===================== INJECTION HELPERS ===================== */
export function todayHolidayForDate(dateStr) {
    if (!state.settings.holidaysEnabled || !dateStr) return '';
    const info = parseDateInfo(dateStr);
    if (!info.dateKey) return '';
    const meta = getHolidayMeta();
    const hits = manualMatchesToday(meta, info);
    if (hits.length) return hits.map(formatHoliday).filter(Boolean).join(' · ');
    const cached = meta.log[info.dateKey];
    return cached && cached.kind !== 'none' ? (cached.text || '') : '';
}

export function tomorrowHolidayHint(dateStr, lang = 'en') {
    const s = state.settings;
    if (!s.holidaysEnabled || !s.holidayHintBefore || !dateStr) return '';
    const info = parseDateInfo(dateStr);
    if (!info.hasCalendar) return '';
    const meta = getHolidayMeta();
    const upcoming = daysUntilNextManual(meta, info);
    if (!upcoming || upcoming.days !== 1) return '';
    const label = upcoming.entries.map(formatHoliday).filter(Boolean).join(' · ');
    if (!label) return '';
    return lang === 'ru'
        ? `Завтра праздник: ${label} (окружающие могут готовиться или упоминать его)`
        : `Tomorrow's holiday: ${label} (people around may prepare for or mention it)`;
}
