import { getContext, extension_settings } from '../../../../extensions.js';
import { VERSIONS_KEEP } from './constants.js';

export function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function macros(str) {
    const ctx = getContext();
    return String(str || '')
        .replace(/\{\{user\}\}|\{\{user_name\}\}/g, ctx.name1 || 'User')
        .replace(/\{\{char\}\}/g, ctx.name2 || 'Character');
}

/* A message's own timestamp, whatever shape the tavern stored it in. */
export function messageTime(m) {
    if (!m) return null;
    const v = m.send_date;
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v;
    try {
        const ctx = getContext();
        if (typeof ctx.timestampToMoment === 'function') {
            const mo = ctx.timestampToMoment(v);
            const ms = mo && typeof mo.valueOf === 'function' ? mo.valueOf() : NaN;
            if (Number.isFinite(ms)) return ms;
        }
    } catch (e) { /* fall through */ }
    const p = Date.parse(v);
    return Number.isFinite(p) ? p : null;
}

/* How long the chat was silent before her latest message — only if it was a real pause. */
export function pauseBeforeLastUserMessage() {
    const chat = getContext().chat || [];
    let u = -1;
    for (let i = chat.length - 1; i >= 0; i--) { if (chat[i] && chat[i].is_user) { u = i; break; } }
    if (u <= 0) return null;
    let prev = null;
    for (let i = u - 1; i >= 0; i--) { if (chat[i] && !chat[i].is_system) { prev = chat[i]; break; } }
    const a = messageTime(prev), b = messageTime(chat[u]);
    if (a == null || b == null) return null;
    const gap = b - a;
    return gap >= 30 * 60 * 1000 ? gap : null;
}

/* The suite's one "where are we" (window.RPG.world): the newer of a move on the Map and the
   story's last change of place. A room here only when the Map is the newer one and differs
   from the newest card — i.e. you moved on the map after the story last changed place. */
export function mapMovedRoom() {
    try {
        const w = window.RPG && window.RPG.world && window.RPG.world.get ? window.RPG.world.get() : null;
        const map = window.RPG && window.RPG.map;
        if (!w || w.from !== 'map' || !w.mapRoom || !map || !map.movedAt || map.movedAt() === null) return '';
        if (w.sceneLoc && window.RPG.world.samePlace(w.mapRoom, w.sceneLoc)) return '';
        return w.mapRoom;
    } catch (e) { return ''; }
}

/* The message from which the story has been in its current place: the oldest card of the
   newest run of cards naming the same place (cards without a place are skipped). */
export function placeSince() {
    try {
        const chat = getContext().chat || [];
        const same = (window.RPG && window.RPG.world && window.RPG.world.samePlace) || ((a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase());
        let loc = null, since = null;
        for (let i = chat.length - 1; i >= 0; i--) {
            const d = chat[i] && chat[i].extra && chat[i].extra.rpg_info_box;
            if (!d || !d.location) continue;
            if (loc === null) { loc = d.location; since = i; continue; }
            if (same(d.location, loc)) since = i; else break;
        }
        return since;
    } catch (e) { return null; }
}

/* Who the story is about and where it is set, for the first card only. A long card is
   taken in RPG Map's condensed form when the Map has one for exactly this text; otherwise
   whole — never cut. */
export const cardNorm = d => String(d || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

export function textHash(x) {
    let h = 2166136261 >>> 0;
    const v = String(x || '');
    for (let i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36) + ':' + v.length;
}

export function storyCards() {
    const ctx = getContext();
    const chars = ctx.characters || [];
    let list = [];
    if (ctx.groupId) {
        const g = (ctx.groups || []).find(x => x && x.id === ctx.groupId);
        const muted = new Set((g && g.disabled_members) || []);
        list = ((g && g.members) || []).filter(a => !muted.has(a)).map(a => chars.find(c => c && c.avatar === a)).filter(Boolean);
    } else if (ctx.characterId !== undefined && chars[ctx.characterId]) list = [chars[ctx.characterId]];
    return list;
}

export function openingContext() {
    try {
        const ctx = getContext();
        const briefs = extension_settings.rpg_map_engine?.overhear?.briefs || {};
        const parts = [];
        const scen = new Set();
        storyCards().forEach(ch => {
            const text = cardNorm([ch.description, ch.personality].filter(Boolean).join('\n'));
            const mb = ch.avatar && briefs['card:' + ch.avatar];
            const use = mb && typeof mb.text === 'string' && mb.text.trim() && mb.stamp === textHash(text) + ':v2' ? mb.text.trim() : text;
            if (use) parts.push(`${ch.name}: ${use}`);
            if (ch.scenario && String(ch.scenario).trim()) scen.add(cardNorm(ch.scenario));
        });
        // a scenario written for this chat (Chat → Scenario override) wins over the cards'
        const own = ctx.chatMetadata && typeof ctx.chatMetadata.scenario === 'string' ? ctx.chatMetadata.scenario.trim() : '';
        const scenario = own || [...scen].join('\n');
        if (!parts.length && !scenario) return '';
        return `${parts.length ? 'Characters:\n' + parts.join('\n\n') + '\n\n' : ''}${scenario ? 'Scenario:\n' + scenario + '\n\n' : ''}`;
    } catch (e) { return ''; }
}

export function findPrevBoxes(messageId, count) {
    const chat = getContext().chat || [];
    const n = Math.max(0, parseInt(count) || 0);
    const out = [];
    for (let i = messageId - 1; i >= 0 && out.length < n; i--) {
        const d = chat[i] && chat[i].extra && chat[i].extra.rpg_info_box;
        if (d) out.push(d);
    }
    return out.reverse(); // oldest -> newest
}

export function latestBotIndex() {
    const chat = getContext().chat || [];
    for (let i = chat.length - 1; i >= 0; i--) { const m = chat[i]; if (m && !m.is_user && !m.is_system) return i; }
    return -1;
}

/* The messages the card is read from: up to `n`, ending at `lastIdx` (included). */
export function sceneText(lastIdx, n) {
    const chat = getContext().chat || [];
    const startIdx = Math.max(0, lastIdx - n + 1);
    return chat.slice(startIdx, lastIdx + 1).filter(m => m && !m.is_system).map(m => `${m.name}: ${m.mes}`).join('\n\n');
}

/* The card a redo or an edit replaces is kept with the message (up to three), so ↶ can bring it
   back. Kept in the message's own extra, next to the card, and gone with the message. */
export function keepVersion(msg) {
    const cur = msg && msg.extra && msg.extra.rpg_info_box;
    if (!cur || typeof cur !== 'object') return;
    const list = Array.isArray(msg.extra.rpg_info_box_versions) ? msg.extra.rpg_info_box_versions : [];
    if (JSON.stringify(list[list.length - 1]) === JSON.stringify(cur)) return;
    list.push(JSON.parse(JSON.stringify(cur)));
    msg.extra.rpg_info_box_versions = list.slice(-VERSIONS_KEEP);
}

export function rpgSceneLatestData() {
    try {
        const chat = getContext().chat || [];
        for (let i = chat.length - 1; i >= 0; i--) {
            const d = chat[i] && chat[i].extra && chat[i].extra.rpg_info_box;
            if (d && typeof d === 'object') return d;
        }
    } catch (e) { /* ignore */ }
    return null;
}

export function rpgSceneDayNumber(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).match(/(\d{1,4})/);
    return m ? parseInt(m[1]) : null;
}
