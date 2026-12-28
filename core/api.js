import { getContext, extension_settings } from '../../../../extensions.js';
import { MODULE_NAME, KEY_SOURCES, SCENE_KEYS, DEFAULT_PROMPT_EN, OPENING_PROMPT_EN, OPENING_PROMPT_RU } from './constants.js';
import { state, isReal, needsModel } from './state.js';
import { macros, mapMovedRoom, openingContext } from './utils.js';
import { t } from '../locales/i18n.js';
import { weatherText, getWeather, getWeatherAt, cachedWeather, nowParts } from '../features/realtime.js';
import { rollMidnight } from '../features/midnight.js';
import { resolveHolidayForCard } from '../features/holidays.js';

function waitMs(ms, signal) {
    return new Promise((resolve) => {
        if (signal && signal.aborted) { resolve(); return; }
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (signal) signal.removeEventListener('abort', finish);
            resolve();
        };
        const timer = setTimeout(finish, ms);
        if (signal) signal.addEventListener('abort', finish, { once: true });
    });
}

/* ===================== REAL TIME HELPERS ===================== */
/** Real weather line, or '' — from cache only unless asked to fetch. */
export async function realWeatherLine(fetchIt) {
    const s = state.settings;
    if (!s.realWeather || !s.realPlace) return '';
    const w = fetchIt ? await getWeather(s.realPlace, s.realUnits) : cachedWeather(s.realPlace, s.realUnits);
    return w ? weatherText(w, s.language, s.realUnits) : '';
}

export function realWeatherLineSync() {
    const s = state.settings;
    if (!s.realWeather || !s.realPlace) return '';
    const w = cachedWeather(s.realPlace, s.realUnits);
    return w ? weatherText(w, s.language, s.realUnits) : '';
}

/** The card's fields for right now, from the device and the weather service. */
export async function realFields(fetchWeatherNow) {
    const n = nowParts(state.settings.language);
    return { date: n.date, time: n.time, weather: await realWeatherLine(fetchWeatherNow), real: true, day: n.day };
}

/* ===================== ENDPOINT HANDLING ===================== */
/* ------------------------------------------------------------
   ENDPOINT HANDLING — reaching the server only. Nothing about the scene card,
   its fields, scanning or any prompt changes here.
   1. An empty key falls back to Tavern RPG Engine's. An address YOU typed always
      wins: borrowing takes only what is missing, never the URL. A local backend
      needs no key, so a placeholder is used rather than a borrowed one.
   2. OpenAI-style backends live under /v1; without it LM Studio and KoboldCpp
      reject the path outright.
   3. response_format is an OpenAI parameter. KoboldCpp turns it into a grammar
      forbidding anything but an object, and a model opening with "[" bails out
      with EOS. Local backends do not get it — the reply is parsed leniently anyway.
   ------------------------------------------------------------ */
export function normalizeBase(url) {
    let u = String(url || '').trim().replace(/\s+/g, '');
    if (!u) return u;
    u = u.replace(/\/+$/, '');
    u = u.replace(/\/(chat\/completions|completions|images|images\/generations|embeddings)$/i, '');
    if (!/\/v\d+($|\/)/i.test(u)) u += '/v1';
    return u;
}

export function isLocalEndpoint(url) {
    const u = String(url || '').toLowerCase();
    if (!u) return false;
    return /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal)([:/]|$)/.test(u)
        || /:(5001|5000|8080|8000|1234|11434|5002)(\/|$)/.test(u)
        || /192\.168\.|10\.\d+\.|172\.(1[6-9]|2\d|3[01])\./.test(u);
}

export function wantsStrictJson(url) {
    if (state.settings.strictJson === false) return false;
    return !isLocalEndpoint(url);
}

export function borrowedRaw() {
    for (const src of KEY_SOURCES) {
        if (src === MODULE_NAME) continue;
        try {
            const x = extension_settings[src];
            if (x && x.apiKey && x.model) return { url: x.baseUrl, key: x.apiKey, model: x.model, from: src };
        } catch (e) { /* a neighbour with broken settings must not break us */ }
    }
    return { url: '', key: '', model: '', from: null };
}

export function apiConf() {
    const s = state.settings;
    const own = String(s.baseUrl || '').trim();
    const ownKey = String(s.apiKey || '').trim();
    const ownModel = String(s.model || '').trim();
    if (own) {
        const local = isLocalEndpoint(own);
        const b = (ownKey && ownModel) ? { key: '', model: '', from: null } : borrowedRaw();
        return {
            url: own,
            key: ownKey || (local ? 'local' : b.key),
            model: ownModel || (local ? '' : b.model),
            from: ownKey ? null : (local ? null : b.from)
        };
    }
    if (ownKey && ownModel) return { url: '', key: ownKey, model: ownModel, from: null };
    const b = borrowedRaw();
    return b.key ? b : { url: '', key: ownKey, model: ownModel, from: null };
}

/* "NetworkError when attempting to fetch resource" tells a user nothing. These
   name the handful of things it can actually be. */
export function explainError(e) {
    const m = String(e?.message || e || '');
    if (/SCENE_STOP/.test(m)) return t('e_stop');
    if (/SCENE_TIMEOUT/.test(m)) return t('e_timeout');
    if (/Failed to fetch|NetworkError|Load failed|ERR_/i.test(m)) return t('e_net');
    if (/HTTP 401|HTTP 403/.test(m)) return t('e_auth');
    if (/HTTP 429/.test(m)) return t('e_rate');
    if (/HTTP 404/.test(m)) return t('e_404');
    if (/API key is not set/i.test(m)) return t('e_key');
    return m;
}

export function apiKey() { return apiConf().key || ''; }
export function apiUrl() { return normalizeBase(apiConf().url) || 'https://openrouter.ai/api/v1'; }
export function apiModel() { return apiConf().model || ''; }
export function borrowedFrom() { return apiConf().from; }

/* RPG Map knows which rooms exist. Their names go to the secondary model so that,
   when the scene is in a place the map already has, the card writes it the map's
   way — and the map can then follow. The marker's own position is deliberately NOT
   sent: it is often apart from the scene on purpose (exploring, or simply not moved
   yet), and a small model told "the marker is in the foyer" drifts to the foyer. */
export function mapHintText() {
    try {
        if (state.settings.mapHint === false || !state.settings.showLocation) return '';
        const map = window.RPG && window.RPG.map;
        if (!map || !map.available || !map.isEnabled()) return '';
        const rooms = [...new Set((map.listRooms() || []).map(r => r && r.room).filter(Boolean))].slice(0, 60);
        if (!rooms.length) return '';
        const moved = mapMovedRoom();
        return `Known places on the map: ${rooms.join('; ')}.\nThe recent messages decide where the scene is. If it is in one of these places, write that place's name exactly as listed in "location" (you may add the wider place after a comma). If it is somewhere else, describe it normally.\n`
            + (moved ? `The player has just moved on the map to: "${moved}". Unless the recent messages clearly show the scene somewhere else, write exactly this in "location".\n` : '')
            + '\n';
    } catch (e) { return ''; }
}

/* Whatever comes back was going straight into the message as-is, so an answer that
   parsed but was not an object — a bare string, or the JSON encoded a second time —
   ended up rendered as one run-on blob instead of filling the fields.

   Only shapes that unambiguously mean the same thing are accepted. Anything else is
   logged raw and refused, because a card built from a misread answer is worse than
   no card at all. */
export function readScene(parsed, raw) {
    let v = parsed;

    // The whole object handed back as a string, sometimes encoded twice. No shape test
    // here on purpose: checking for braces missed the double-encoded case, where the
    // outer layer is a quoted string. Anything that stops parsing is left alone and
    // rejected below.
    for (let i = 0; i < 3 && typeof v === 'string'; i++) {
        try { v = JSON.parse(v.trim()); } catch (e) { break; }
    }

    if (!v || typeof v !== 'object' || Array.isArray(v)) {
        console.warn('[RPG Scene Card] answer was not an object:', String(raw).slice(0, 400));
        throw new Error('The model did not return scene fields.');
    }

    // { "scene": { ...the real thing... } }
    const known = (o) => SCENE_KEYS.some(k => k in o);
    if (!known(v)) {
        const inner = Object.values(v).find(x => x && typeof x === 'object' && !Array.isArray(x) && known(x));
        if (inner) v = inner;
    }

    if (!known(v)) {
        console.warn('[RPG Scene Card] no scene fields in the answer:', JSON.stringify(v).slice(0, 400));
        throw new Error('The model did not return scene fields.');
    }
    return v;
}

export async function analyseScene(historyText, prevBoxes, signal = null) {
    const settings = state.settings;
    const prevArr = Array.isArray(prevBoxes) ? prevBoxes.filter(Boolean) : (prevBoxes ? [prevBoxes] : []);
    const hasPrev = prevArr.length > 0;
    if (!apiKey()) throw new Error('API key is not set');
    const ctx = getContext();
    const user = ctx.name1 || 'User';
    const langLine = settings.language === 'ru' ? 'Пиши ВСЕ значения на русском языке.' : 'Write ALL values in English.';

    // In real mode the date, the time and the weather come from the device and the
    // weather service, so the model is not asked to make them up.
    const real = isReal();
    const std = [
        { on: settings.showDate && !real, line: '"date": "Weekday, Month Day, Year", "weather": "emoji + short forecast + temperature"' },
        { on: settings.showTime && !real, line: '"time": "HH:MM -> HH:MM"' },
        { on: settings.showLocation, line: '"location": "where the scene happens"' },
        { on: settings.showCharacters, line: '"characters": [ { "emoji": "🙂", "name": "Name", "state": "visible physical state", "demeanor": "observable demeanour cue" } ]' },
    ];
    const parts = [];
    std.forEach(s => { if ((!settings.dynamicPrompt && !real) || s.on) parts.push(s.line); });

    const customOn = (settings.customFields || []).filter(f => f.enabled && f.id);
    if (customOn.length) {
        const cl = customOn.map(f => `"${f.id}": "${(f.hint || f.label || 'value').replace(/"/g, "'")}"`).join(', ');
        parts.push(`"custom": { ${cl} }`);
    }

    const dynLine = settings.dynamicPrompt ? `\nReport ONLY the fields present in the JSON below — do not add any others.` : '';
    const formatSpec =
`\n\nReturn ONLY valid minified JSON, no code fences, using EXACTLY these keys (empty "" or [] when unknown):${dynLine}
{
 ${parts.join(',\n ')}
}
The protagonist is "${user}". Do NOT list "${user}" inside "characters". ${langLine}${hasPrev && real ? `

CONTINUITY: a previous Scene Card is provided below. Keep "location" the same unless the recent messages clearly move somewhere else.` : ''}${hasPrev && !real ? `

CONTINUITY (IMPORTANT): a previous Scene Card is provided below. Keep "date" (INCLUDING the year), "weather" and "location" IDENTICAL to the previous one UNLESS the recent messages clearly show a change (a new day passes, travel to another place, the weather explicitly shifts). Normally ONLY "time" moves forward by a little. NEVER invent a new year and do NOT relocate or change the weather without a clear narrative reason.` : ''}`;

    // the very first card: its own note, after the main prompt (which stays as it is)
    const opening = !hasPrev && !real && settings.opening !== false && (settings.showDate || settings.showTime);
    const openingNote = opening ? '\n\n' + macros(String(settings.openingPrompt || '').trim() || (settings.language === 'ru' ? OPENING_PROMPT_RU : OPENING_PROMPT_EN)) : '';
    const systemPrompt = macros(settings.prompt || DEFAULT_PROMPT_EN) + formatSpec + openingNote;
    const storyText = opening ? openingContext() : '';
    const endpointUrl = apiUrl() + '/chat/completions';

    // Attempt 2 used to send a byte-identical request, so a refusal caused by the
    // strict-JSON flag repeated itself. It now retries without the flag instead.
    let strict = wantsStrictJson(endpointUrl);
    for (let i = 0; i < 2; i++) {
        try {
            const response = await fetch(endpointUrl, {
                method: 'POST',
                signal: signal || undefined,
                headers: { 'Authorization': `Bearer ${apiKey().trim()}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: apiModel(),
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: `${storyText}${mapHintText()}${hasPrev ? 'Previous Scene Card' + (prevArr.length > 1 ? 's (oldest to newest, continue from the newest)' : ' (continue from this)') + ':\n' + prevArr.map(b => JSON.stringify(b)).join('\n') + '\n\n' : ''}Recent scene:\n${historyText}\n\nOutput JSON:` }
                    ],
                    temperature: settings.temperature,
                    ...(strict ? { response_format: { type: 'json_object' } } : {})
                })
            });
            if (response.status === 429 && i === 0) {
                await waitMs(2000, signal);
                if (signal && signal.aborted) throw new Error(signal.reason === 'stop' ? 'SCENE_STOP' : 'SCENE_TIMEOUT');
                continue;
            }
            if (signal && signal.aborted) throw new Error(signal.reason === 'stop' ? 'SCENE_STOP' : 'SCENE_TIMEOUT');
            if (!response.ok) {
                if (i === 0 && strict && [400, 404, 422].includes(response.status)) { strict = false; continue; }
                let detail = '';
                try { detail = (await response.json())?.error?.message || ''; } catch (e2) { /* not JSON */ }
                throw new Error(`HTTP ${response.status}${detail ? ' — ' + detail : ''}`);
            }
            const data = await response.json();
            // A provider that answers with an error object instead of choices used to
            // crash here with an unreadable TypeError.
            const msg = data?.choices?.[0]?.message;
            if (!msg) throw new Error(data?.error?.message || 'The provider returned no answer.');
            let content = (msg.content || '').trim();
            const m = content.match(/\{[\s\S]*\}/);
            return readScene(JSON.parse(m ? m[0] : content), content);
        } catch (e) {
            // stopped by hand or out of time: not tried a second time
            if (signal && signal.aborted) throw new Error(signal.reason === 'stop' ? 'SCENE_STOP' : 'SCENE_TIMEOUT');
            if (i === 1) throw e;
        }
    }
}

/* One card's data: the same request and the same rules, whether it is made after the reply
   (from the reply) or before it (from the user's message). `own` is the time the message
   was written, for a real-mode card of an old message. */
export async function buildCardData(historyText, prev, signal, own, lastCard) {
    const settings = state.settings;
    let data;
    if (isReal()) {
        // The model only fills what the device cannot know, and only if it can be asked.
        const r = await realFields(true);
        let fromModel = {};
        if (needsModel() && apiKey()) {
            try { fromModel = await analyseScene(historyText, prev, signal) || {}; }
            catch (e) { console.warn('[RPG Scene Card] real mode: model fields skipped —', e); fromModel = { _err: explainError(e) }; }
        }
        data = Object.assign({}, fromModel, r);
        /* The card is a snapshot of the moment the message was written. A new
           message is written now; an old one — regenerated, or swiped — keeps
           its own date and time, and gets the weather as it was THEN, not
           today's sky under a date two weeks ago. */
        if (own && Math.abs(Date.now() - own) >= 60 * 60 * 1000) {
            const n = nowParts(settings.language, new Date(own));
            data.date = n.date; data.time = n.time; data.day = n.day;
            data.weather = '';
            if (settings.realWeather && settings.realPlace) {
                const past = await getWeatherAt(settings.realPlace, settings.realUnits, own);
                if (past) data.weather = weatherText(past, settings.language, settings.realUnits);
            }
        }
        delete data._err;
    } else {
        data = await analyseScene(historyText, prev, signal);
        // (1.5.5) Saturday 23:55 → 00:05 stayed Saturday: past midnight with the date
        // standing still, the date moves on by one day (see midnight.js)
        try { if (data && typeof data === 'object') rollMidnight(lastCard, data); } catch (e) { console.warn('[RPG Scene Card] midnight', e); }
    }
    try { if (data && typeof data === 'object') await resolveHolidayForCard(data, lastCard, signal); } catch (e) { console.warn('[RPG Scene Card] holidays', e); }
    return data;
}
