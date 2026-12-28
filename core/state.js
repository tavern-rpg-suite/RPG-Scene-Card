import { extension_settings } from '../../../../extensions.js';
import { saveSettingsDebounced } from '../../../../../script.js';
import { MODULE_NAME, defaultSettings, EXAMPLE_FIELDS } from './constants.js';

export const state = {
    settings: {},
    inflight: new Map(),       // messageId -> the request now writing its card
    aborters: new Map(),       // messageId -> how to stop that request
    stoppedByHand: new Set(),  // messageIds whose Stop was pressed: only they say "Stopped."
    autoRetried: new WeakSet(),// messages already made again once after a dropped run (no loops)
    swipedFresh: new Set(),    // a new variant is being written: its card comes when it arrives, not before
    unfolded: new Set(),       // cards opened by hand this session: chatId#messageId#swipe
    lastNewest: -1,
    tidyTimer: 0,
    preCard: null,             // { chatId, after, at, data } — the card waiting for the reply at index after + 1
    preRun: null,              // { ac } — the request being made now
    groupKind: 'normal',       // what the group was asked for (a swipe, or a new turn)
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeCustomFieldId(id, fallbackIdx = 0) {
    const raw = String(id ?? '').trim();
    const cleaned = FORBIDDEN_KEYS.has(raw) ? '' : raw.replace(/[^A-Za-z0-9_-]/g, '');
    if (cleaned && !FORBIDDEN_KEYS.has(cleaned)) return cleaned.slice(0, 64);
    return 'cf' + Date.now().toString(36) + '_' + fallbackIdx;
}

export function sanitizeCustomFields(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    list.forEach((f, idx) => {
        if (!f || typeof f !== 'object' || Array.isArray(f)) return;
        let id = sanitizeCustomFieldId(f.id, idx);
        while (seen.has(id)) id = `${id}_${idx}`;
        seen.add(id);
        out.push({
            id,
            emoji: String(f.emoji ?? '').slice(0, 16),
            label: String(f.label ?? '').slice(0, 120),
            hint: String(f.hint ?? '').slice(0, 2000),
            enabled: !!f.enabled,
        });
    });
    return out;
}

export function sanitizeRealPlace(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const lat = Number(p.lat);
    const lon = Number(p.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
        name: String(p.name ?? '').slice(0, 120),
        admin: String(p.admin ?? '').slice(0, 120),
        country: String(p.country ?? '').slice(0, 120),
        lat,
        lon,
        tz: String(p.tz ?? '').slice(0, 80),
    };
}

function clampInt(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeHolidaySettings(s) {
    if (!s || typeof s !== 'object') return;
    s.holidaysEnabled = !!s.holidaysEnabled;
    s.holidayChance = clampInt(s.holidayChance, 0, 20, 7);
    s.holidayCooldown = clampInt(s.holidayCooldown, 0, 30, 6);
    s.holidayQuietBefore = clampInt(s.holidayQuietBefore, 0, 7, 2);
    s.holidayHintBefore = s.holidayHintBefore !== false;
    s.holidayScanCard = s.holidayScanCard !== false;
    s.holidayScanLore = s.holidayScanLore !== false;
    s.holidayScanScene = !!s.holidayScanScene;
}

export function saveSettings() {
    extension_settings[MODULE_NAME] = state.settings;
    saveSettingsDebounced();
}

export function seedExampleFields() {
    const s = state.settings;
    // installs from before the list: the first two were offered already
    if (!Array.isArray(s.examplesOffered)) s.examplesOffered = s.examplesSeeded ? ['ex_world', 'ex_level'] : [];
    s.examplesSeeded = true;
    let added = false;
    EXAMPLE_FIELDS.forEach(e => {
        if (s.examplesOffered.includes(e.id)) return;   // offered once: a deleted one stays deleted
        s.examplesOffered.push(e.id);
        if (!s.customFields.some(f => f.id === e.id)) { s.customFields.push(Object.assign({ enabled: false }, e)); added = true; }
    });
    if (added) saveSettings();
}

export function loadSettings() {
    // an older install may have it saved as false, and there is no longer a way to fix
    // that by hand
    if (!extension_settings[MODULE_NAME]) extension_settings[MODULE_NAME] = {};
    state.settings = Object.assign({}, defaultSettings, extension_settings[MODULE_NAME]);
    state.settings.dynamicPrompt = true;   // the switch is gone; a stale saved false would be unfixable
    state.settings.customFields = sanitizeCustomFields(state.settings.customFields);
    state.settings.realPlace = sanitizeRealPlace(state.settings.realPlace);
    sanitizeHolidaySettings(state.settings);
    seedExampleFields();
}

export function isReal() { return state.settings.clockMode === 'real'; }

export function needsModel() {
    const custom = (state.settings.customFields || []).some(f => f.enabled && f.id);
    return !!(state.settings.showLocation || state.settings.showCharacters || custom);
}

export function resetChatRuntime() {
    state.aborters.forEach(ac => { try { ac.abort('stop'); } catch (e) { /* already aborted */ } });
    state.aborters.clear();
    state.inflight.clear();
    state.stoppedByHand.clear();
    state.swipedFresh.clear();
    try { state.preRun?.ac.abort('stop'); } catch (e) { /* already aborted */ }
    state.preRun = null;
    state.preCard = null;
    state.lastNewest = -1;
}
