import { getContext } from '../../../../extensions.js';
import { setExtensionPrompt, extension_prompt_roles } from '../../../../../script.js';
import { PROMPT_KEY, PRE_KEEP_MS } from './constants.js';
import { state, isReal } from './state.js';
import { mapMovedRoom, pauseBeforeLastUserMessage, placeSince, rpgSceneLatestData, rpgSceneDayNumber } from './utils.js';
import { t, tr } from '../locales/i18n.js';
import { realWeatherLineSync } from './api.js';
import { applyWeather, clearWeather } from '../features/weather.js';
import { weatherText, cachedWeather, nowParts, formatGap } from '../features/realtime.js';
import { todayHolidayForDate, tomorrowHolidayHint } from '../features/holidays.js';

/** Repaint the atmosphere from the newest card in this chat. */
export function syncWeather() {
    try {
        const s = state.settings;
        if (!s.enabled || !s.wxEnabled) { clearWeather(); return; }
        const card = isReal()
            ? Object.assign({}, rpgSceneLatestData() || {}, {
                time: nowParts(s.language).time,
                weather: realWeatherLineSync() || (rpgSceneLatestData() || {}).weather || '',
            })
            : rpgSceneLatestData();
        applyWeather(card, {
            enabled: true,
            strength: s.wxStrength,
            motion: s.wxMotion,
            themes: s.wxThemes,
            indoorMode: s.wxIndoor,
        });
    } catch (e) { console.warn('[RPG Scene Card] weather failed', e); }
}

export function livePre() {
    const p = state.preCard;
    if (!p || p.chatId !== getContext().chatId || Date.now() - p.at > PRE_KEEP_MS) return null;
    return p;
}

export function takePreCard(messageId) {
    const p = livePre();
    if (!p || messageId !== p.after + 1) return null;
    state.preCard = null;
    return p.data;
}

/* ===================== INJECTION INTO MAIN MODEL ===================== */
export function latestBoxText(given) {
    const s = state.settings;
    const chat = getContext().chat || [];
    for (let i = (given ? 1 : chat.length) - 1; i >= 0; i--) {
        const d = given || chat[i]?.extra?.rpg_info_box;
        if (d) {
            const lines = [];
            if (s.showDate && (d.date || d.weather || d.holiday)) {
                lines.push(`Date: ${[d.date, d.weather, d.holiday].filter(Boolean).join(' | ')}`);
            }
            if (s.holidaysEnabled && s.holidayHintBefore && d.date) {
                const hint = tomorrowHolidayHint(d.date, s.language);
                if (hint) lines.push(hint);
            }
            if (s.showTime && d.time) lines.push(`Time: ${d.time}`);
            if (s.showLocation && d.location) lines.push(`Location: ${mapMovedRoom() || d.location}`);
            // The switch was honoured in the prompt, the card, the form and the save —
            // everywhere except here, so unticking it stopped the model being ASKED for
            // characters while old ones kept being sent back to it every turn.
            if (s.showCharacters && Array.isArray(d.characters) && d.characters.length) lines.push('Present: ' + d.characters.map(c => `${c.name}${c.state ? ' (' + c.state + ')' : ''}`).filter(Boolean).join('; '));
            if (d.custom) (s.customFields || []).filter(f => f.enabled && f.id && d.custom[f.id]).forEach(f => lines.push(`${f.label}: ${d.custom[f.id]}`));
            return lines.join('\n');
        }
    }
    return '';
}

/* Real mode: what the character is told is about NOW, not about when the last card
   was drawn — she may write the next morning. Location and the people present still
   come from the newest card, if the model filled them. */
export function realInjectionText(given) {
    const s = state.settings;
    const lines = [];
    const n = nowParts(s.language);
    const realHol = todayHolidayForDate(n.date) || (given?.holiday || '');
    lines.push(`${tr('r_now')}: ${n.date}, ${n.time}${realHol ? ' | ' + realHol : ''}.`);
    if (s.holidaysEnabled && s.holidayHintBefore) {
        const hint = tomorrowHolidayHint(n.date, s.language);
        if (hint) lines.push(hint);
    }
    const w = s.realWeather && s.realPlace ? cachedWeather(s.realPlace, s.realUnits) : null;
    if (w) lines.push(`${t('r_wx')}${s.language === 'ru' ? ' — ' : ' in '}${s.realPlace.name}: ${weatherText(w, s.language, s.realUnits)}.`);
    if (s.realGap) {
        const gap = pauseBeforeLastUserMessage();
        if (gap) lines.push(`${tr('r_gap')}: ${formatGap(gap, s.language)}.`);
    }
    const d = given || rpgSceneLatestData();
    if (d) {
        if (s.showLocation && d.location) lines.push(`${t('r_loc')}: ${mapMovedRoom() || d.location}`);
        if (s.showCharacters && Array.isArray(d.characters) && d.characters.length) lines.push(`${t('r_present')}: ` + d.characters.map(c => `${c.name}${c.state ? ' (' + c.state + ')' : ''}`).filter(Boolean).join('; '));
        if (d.custom) (s.customFields || []).filter(f => f.enabled && f.id && d.custom[f.id]).forEach(f => lines.push(`${f.label}: ${d.custom[f.id]}`));
    }
    return lines.join('\n');
}

// where the card goes: the top of the prompt (as always), or the chat at its depth
export function injPos() { return state.settings.inChat ? 1 : 2; }

export function updateContextInjection(given) {
    const s = state.settings;
    if (!s.enabled || !s.injectContext) { setExtensionPrompt(PROMPT_KEY, '', 0, 0, false); return; }
    if (!given) given = livePre()?.data;   // a card made for the reply about to be written
    const txt = isReal() ? realInjectionText(given) : latestBoxText(given);
    setExtensionPrompt(PROMPT_KEY, txt ? `\n[Scene Card]\n${txt}\n` : '', injPos(), s.injectDepth, false, extension_prompt_roles.SYSTEM);
}

/* ============================================================
   CROSS-EXTENSION BRIDGE — lets the Diary (and others) read the
   current in-game time / date / weather / location. Read-only,
   safe no-op for anyone who doesn't use it.
   ============================================================ */
/* In real mode the Diary gets today as it is: the device's date and time, the real
   weather, and a day number that grows by one at local midnight — which is what
   its "new day → summarise" check compares. */
export function realBridge() {
    const s = state.settings;
    const n = nowParts(s.language);
    const d = rpgSceneLatestData() || {};
    const w = s.realWeather && s.realPlace ? cachedWeather(s.realPlace, s.realUnits) : null;
    const label = `${n.date} · ${n.time}`;
    const hol = todayHolidayForDate(n.date) || d.holiday || null;
    return {
        label, timeLabel: label, date: n.date, time: n.time,
        weather: w ? weatherText(w, s.language, s.realUnits) : (d.weather || null),
        holiday: hol,
        location: d.location || null, day: n.day,
        characters: Array.isArray(d.characters) ? d.characters : [],
        level: d.level || null, real: true, raw: d,
    };
}

export function installBridge() {
    window.RPG = window.RPG || {};
    window.RPG.scene = {
        available: true,
        isEnabled: () => !!state.settings.enabled,
        get: () => {
            if (state.settings.enabled && isReal()) return realBridge();
            const d = rpgSceneLatestData();
            if (!d) return null;
            const label = [d.date, d.time].filter(Boolean).join(' · ') || d.date || d.time || null;
            return {
                label, timeLabel: label,
                date: d.date || null, time: d.time || null,
                weather: d.weather || null, holiday: d.holiday || null, location: d.location || null,
                day: rpgSceneDayNumber(d.date),
                characters: Array.isArray(d.characters) ? d.characters : [],
                // The built-in level UI is gone, but the field stays in the bridge: whatever
                // reads window.RPG.scene must keep getting the same shape. It is simply null
                // now unless something else wrote it.
                level: d.level || null,
                raw: d
            };
        },
        getRaw: () => rpgSceneLatestData(),
        // from which message the story has been in its current place (for window.RPG.world)
        placeSince: () => placeSince(),
    };
}
