import { defaultSettings, DEFAULT_PROMPT_EN, DEFAULT_PROMPT_RU, OPENING_PROMPT_EN, OPENING_PROMPT_RU } from '../core/constants.js';
import { state, isReal, saveSettings, sanitizeCustomFields, sanitizeRealPlace, sanitizeHolidaySettings } from '../core/state.js';
import { escapeHtml } from '../core/utils.js';
import { t } from '../locales/i18n.js';
import { geocode, placeLabel, getWeather } from '../features/realtime.js';
import { apiKey, explainError } from '../core/api.js';
import {
    SEASONS,
    getHolidayMeta,
    saveHolidayMeta,
    addManualHoliday,
    updateManualHoliday,
    removeManualHoliday,
    addBasicHolidays,
    addPoolHoliday,
    updatePoolHoliday,
    removePoolHoliday,
    clearPoolHolidays,
    pinPoolHolidayToDate,
    generateWorldHolidays,
} from '../features/holidays.js';
import { syncWeather, realInjectionText, updateContextInjection } from '../core/bridge.js';
import { rerenderAll, rerenderAllDebounced, syncMenuButtons } from './renderer.js';
import { enhanceSelects, syncPick, closeOpenPick } from './picks.js';

let saveTimer = 0;
function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = 0; saveSettings(); }, 400);
}
function flushSave() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    saveSettings();
}

/* ===================== SETTINGS UI ===================== */
export function settingsHtml() {
    return `
<div class="extension_settings rpg-infobox-settings">
    <div class="inline-drawer">
        <div class="rpgib-drawer-toggle inline-drawer-header" style="cursor:pointer;">
            <b><i class="fa-solid fa-clipboard-list"></i> <span data-i18n="drawer"></span></b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content" id="rpgib-drawer-content" style="display:none; padding-top:10px;">
            <label class="checkbox_label"><input type="checkbox" id="rpgib-enabled"> <span data-i18n="enable"></span></label>
            <div class="flex-container alignitemscenter flexgap5 margin-t-10 margin-b-10">
                <label style="min-width:80px;" data-i18n="lang"></label>
                <select id="rpgib-lang" class="text_pole"><option value="en">English</option><option value="ru">Русский</option></select>
            </div>
            <hr class="sysHR"><h4>🕰️ <span data-i18n="clk"></span></h4>
            <select id="rpgib-clock" class="text_pole" style="width:100%;">
                <option value="story" data-i18n="clkStory"></option>
                <option value="real" data-i18n="clkReal"></option>
            </select>
            <div class="rpgib-real-block" id="rpgib-real-block">
                <div class="rpgib-hint" data-i18n="clkHint"></div>
                <label style="display:block; margin-top:8px;" data-i18n="place"></label>
                <div class="flex-container alignitemscenter flexgap5 margin-b-10">
                    <input type="text" id="rpgib-place-q" class="text_pole flex1">
                    <div class="menu_button" id="rpgib-place-find" data-i18n="placeFind"></div>
                </div>
                <select id="rpgib-place-list" class="text_pole" style="width:100%; display:none;"></select>
                <div class="menu_button menu_button_icon" id="rpgib-place-geo" style="margin-top:6px;"><i class="fa-solid fa-location-crosshairs"></i> <span data-i18n="placeGeo"></span></div>
                <div class="rpgib-hint" id="rpgib-place-now"></div>
                <label class="checkbox_label"><input type="checkbox" id="rpgib-real-wx"> <span data-i18n="realWx"></span></label>
                <div class="flex-container alignitemscenter flexgap5 margin-b-10">
                    <label style="min-width:90px;" data-i18n="units"></label>
                    <select id="rpgib-real-units" class="text_pole">
                        <option value="metric" data-i18n="unitsMetric"></option>
                        <option value="imperial" data-i18n="unitsImperial"></option>
                    </select>
                </div>
                <label class="checkbox_label"><input type="checkbox" id="rpgib-real-gap"> <span data-i18n="realGap"></span></label>
                <label style="display:block; margin-top:8px;"><b data-i18n="preview"></b></label>
                <pre id="rpgib-real-preview" class="rpgib-preview"></pre>
                <div class="menu_button menu_button_icon" id="rpgib-real-refresh"><i class="fa-solid fa-rotate"></i> <span data-i18n="previewBtn"></span></div>
                <div class="rpgib-hint" data-i18n="attribution"></div>
            </div>
            <hr class="sysHR"><h4>🔌 <span data-i18n="api"></span></h4>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10"><input type="text" id="rpgib-base-url" class="text_pole flex1" data-i18n-ph="url"></div>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10"><input type="password" id="rpgib-api-key" class="text_pole flex1" data-i18n-ph="key"></div>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10"><input type="text" id="rpgib-model" class="text_pole flex1" data-i18n-ph="model"></div>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10">
                <label style="min-width:120px;" data-i18n="temp"></label>
                <input type="range" id="rpgib-temperature" min="0" max="2" step="0.1" style="flex:1;">
                <span id="rpgib-temp-val" style="min-width:30px; text-align:right;"></span>
            </div>
            <hr class="sysHR"><h4>⚙️ <span data-i18n="gen"></span></h4>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10">
                <label data-i18n="scan"></label><input type="number" id="rpgib-scan" class="text_pole" min="1" max="50" style="width:55px;"><label data-i18n="msgs"></label>
            </div>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10">
                <label data-i18n="statsScan"></label><input type="number" id="rpgib-stats" class="text_pole" min="0" max="20" style="width:55px;"><label data-i18n="boxes"></label>
            </div>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-inject-context"> <b data-i18n="inject"></b></label>
            <div class="flex-container alignitemscenter flexgap5 margin-t-10">
                <label style="min-width:120px;" data-i18n="when"></label>
                <select id="rpgib-when" class="text_pole flex1">
                    <option value="after" data-i18n="whenAfter"></option>
                    <option value="before" data-i18n="whenBefore"></option>
                </select>
            </div>
            <div class="rpgib-hint margin-b-10" data-i18n="whenHint"></div>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-map-hint"> <span data-i18n="mapHint"></span></label>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10 margin-t-10">
                <label data-i18n="depth"></label><input type="number" id="rpgib-inject-depth" class="text_pole" min="0" max="100" style="width:55px;">
            </div>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-inchat"> <span data-i18n="inchat"></span></label>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-only-last"> <span data-i18n="onlyLast"></span></label>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-fold-old"> <span data-i18n="foldOld"></span></label>
            <hr class="sysHR"><h4>🌦️ <span data-i18n="wx"></span></h4>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-wx"> <b data-i18n="wxOn"></b></label>
            <div class="rpgib-hint" data-i18n="wxHint"></div>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10 margin-t-10">
                <label style="min-width:90px;" data-i18n="wxStrength"></label>
                <input type="range" id="rpgib-wx-strength" min="10" max="120" step="5" class="flex1">
                <span id="rpgib-wx-strength-val" style="min-width:32px;"></span>
            </div>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10">
                <label style="min-width:90px;" data-i18n="wxIndoor"></label>
                <select id="rpgib-wx-indoor" class="text_pole">
                    <option value="auto" data-i18n="wxAuto"></option>
                    <option value="outdoor" data-i18n="wxOut"></option>
                    <option value="indoor" data-i18n="wxIn"></option>
                </select>
            </div>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-wx-themes"> <span data-i18n="wxThemes"></span></label>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-wx-motion"> <span data-i18n="wxMotion"></span></label>
            <hr class="sysHR"><h4 class="rpgib-hol-head-toggle" id="rpgib-hol-head" role="button" tabindex="0" aria-expanded="true"><span>🎉 <span data-i18n="holTitle"></span></span><i class="fa-solid fa-chevron-down rpgib-hol-chev"></i></h4>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-hol-enabled"> <b data-i18n="holOn"></b></label>
            <div class="rpgib-hint" data-i18n="holHint"></div>
            <div id="rpgib-hol-body" class="rpgib-hol-body" style="display:none;">
                <div class="rpgib-hol-chance-wrap">
                    <div class="rpgib-hol-chance-head">
                        <label for="rpgib-hol-chance" data-i18n="holChance"></label>
                        <span id="rpgib-hol-chance-val"></span>
                    </div>
                    <input type="range" id="rpgib-hol-chance" min="0" max="20" step="1">
                </div>
                <div class="rpgib-hol-nums">
                    <label class="rpgib-hol-num"><span data-i18n="holCooldown"></span><input type="number" id="rpgib-hol-cooldown" class="text_pole" min="0" max="30"></label>
                    <label class="rpgib-hol-num"><span data-i18n="holQuiet"></span><input type="number" id="rpgib-hol-quiet" class="text_pole" min="0" max="7"></label>
                </div>
                <label class="checkbox_label margin-t-10"><input type="checkbox" id="rpgib-hol-hint-before"> <span data-i18n="holHintBefore"></span></label>
                <div class="rpgib-hol-subhead" data-i18n="holScanTitle"></div>
                <label class="checkbox_label"><input type="checkbox" id="rpgib-hol-scan-card"> <span data-i18n="holScanCard"></span></label>
                <label class="checkbox_label"><input type="checkbox" id="rpgib-hol-scan-lore"> <span data-i18n="holScanLore"></span></label>
                <label class="checkbox_label"><input type="checkbox" id="rpgib-hol-scan-scene"> <span data-i18n="holScanScene"></span></label>
                <div class="rpgib-hol-actions">
                    <button type="button" class="menu_button menu_button_icon" id="rpgib-hol-gen"><i class="fa-solid fa-wand-magic-sparkles"></i> <span data-i18n="holGenBtn"></span></button>
                    <button type="button" class="menu_button menu_button_icon" id="rpgib-hol-basic"><i class="fa-solid fa-calendar-plus"></i> <span data-i18n="holBasicBtn"></span></button>
                </div>
                <details class="rpgib-hol-fold" id="rpgib-hol-manual-wrap" open>
                    <summary><span data-i18n="holManualTitle"></span><span class="rpgib-hol-sum-right"><span id="rpgib-hol-manual-count" class="rpgib-hol-badge">0</span><i class="fa-solid fa-chevron-down rpgib-hol-chev"></i></span></summary>
                    <div class="rpgib-hol-fold-body">
                        <div id="rpgib-hol-manual-list" class="rpgib-hol-list"></div>
                        <div class="rpgib-hol-add rpgib-hol-manual-grid">
                            <div class="rpgib-hol-meta-line">
                                <input type="text" id="rpgib-hol-add-emoji" class="text_pole rpgib-hol-emoji" value="🎉" maxlength="12" data-i18n-ph="ph_emoji">
                                <input type="number" id="rpgib-hol-add-day" class="text_pole rpgib-hol-day" min="1" max="31" value="1" data-i18n-ph="holDayPh">
                                <select id="rpgib-hol-add-month" class="text_pole rpgib-hol-month"></select>
                                <button type="button" class="menu_button rpgib-hol-plus" id="rpgib-hol-add-btn" data-i18n-title="holAddTitle"><i class="fa-solid fa-plus"></i></button>
                            </div>
                            <input type="text" id="rpgib-hol-add-name" class="text_pole rpgib-hol-name-full" maxlength="100" data-i18n-ph="holNamePh">
                            <input type="text" id="rpgib-hol-add-note" class="text_pole rpgib-hol-note" maxlength="140" data-i18n-ph="holNotePh">
                        </div>
                    </div>
                </details>
                <details class="rpgib-hol-fold rpgib-hol-pool-wrap" id="rpgib-hol-pool-wrap">
                    <summary><span data-i18n="holPoolTitle"></span><span class="rpgib-hol-sum-right"><span id="rpgib-hol-pool-count" class="rpgib-hol-badge">0</span><i class="fa-solid fa-chevron-down rpgib-hol-chev"></i></span></summary>
                    <div id="rpgib-hol-pool-body" class="rpgib-hol-pool-body"></div>
                </details>
            </div>
            <hr class="sysHR"><h4>🧩 <span data-i18n="fields"></span></h4>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-f-date"> <span data-i18n="f_date"></span></label>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-f-time"> <span data-i18n="f_time"></span></label>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-f-loc"> <span data-i18n="f_loc"></span></label>
            <label class="checkbox_label"><input type="checkbox" id="rpgib-f-chars"> <span data-i18n="f_chars"></span></label>
            <div class="flex-container alignitemscenter flexgap5 margin-b-10 margin-t-10">
                <label style="min-width:90px;" data-i18n="titleLbl"></label><input type="text" id="rpgib-title" class="text_pole flex1">
            </div>
            <div class="rpgib-custom-block">
                <h4 style="margin-bottom:6px;">🧰 <span data-i18n="customTitle"></span></h4>
                <div id="rpgib-custom-list"></div>
                <div class="menu_button menu_button_icon" id="rpgib-add-field" style="margin-top:6px;"><i class="fa-solid fa-plus"></i> <span data-i18n="addField"></span></div>
            </div>
            <hr class="sysHR"><h4>📝 <span data-i18n="promptLbl"></span></h4>
            <textarea id="rpgib-prompt" class="text_pole" rows="7" style="width:100%; resize:vertical;"></textarea>
            <div class="menu_button menu_button_icon" id="rpgib-prompt-reset" style="margin-top:6px;"><i class="fa-solid fa-rotate-left"></i> <span data-i18n="promptReset"></span></div>
            <label class="checkbox_label" style="margin-top:10px;"><input type="checkbox" id="rpgib-opening"> <b data-i18n="openingOn"></b></label>
            <div class="rpgib-hint" data-i18n="openingHint"></div>
            <div id="rpgib-opening-box">
                <label style="display:block; margin-top:6px;" data-i18n="openingLbl"></label>
                <textarea id="rpgib-opening-prompt" class="text_pole" rows="5" style="width:100%; resize:vertical;"></textarea>
                <div class="menu_button menu_button_icon" id="rpgib-opening-reset" style="margin-top:6px;"><i class="fa-solid fa-rotate-left"></i> <span data-i18n="promptReset"></span></div>
            </div>
            <hr class="sysHR">
            <div class="flex-container flexgap5">
                <div class="menu_button menu_button_icon" id="rpgib-export"><i class="fa-solid fa-file-export"></i> <span data-i18n="exportBtn"></span></div>
                <div class="menu_button menu_button_icon" id="rpgib-import"><i class="fa-solid fa-file-import"></i> <span data-i18n="importBtn"></span></div>
                <input type="file" id="rpgib-import-file" accept="application/json" style="display:none">
            </div>
        </div>
    </div>
</div>`;
}

// the depth only means something in the chat: at the top of the prompt SillyTavern ignores it
export function depthLock() {
    $('#rpgib-inject-depth').css('opacity', state.settings.inChat ? '' : '0.55').attr('title', state.settings.inChat ? '' : t('depth_off'));
}

export function applyI18n(root) {
    root.find('[data-i18n]').each(function () { this.textContent = t(this.getAttribute('data-i18n')); });
    root.find('[data-i18n-ph]').each(function () { this.setAttribute('placeholder', t(this.getAttribute('data-i18n-ph'))); });
    root.find('[data-i18n-title]').each(function () { this.setAttribute('title', t(this.getAttribute('data-i18n-title'))); });
    root.find('select').each(function () { syncPick(this); });
    depthLock();
}

export function renderCustomList() {
    const s = state.settings;
    const box = $('#rpgib-custom-list'); box.empty();
    (s.customFields || []).forEach((f, idx) => {
        const row = $(`<div class="rpgib-cf-row flex-container alignitemscenter flexgap5 margin-b-10">
            <input type="checkbox" class="rpgib-cf-on" ${f.enabled ? 'checked' : ''} title="${escapeHtml(t('cf_toggle'))}">
            <input type="text" class="text_pole rpgib-cf-emoji" style="width:44px;text-align:center" value="${escapeHtml(f.emoji || '')}" placeholder="${escapeHtml(t('ph_emoji'))}">
            <input type="text" class="text_pole rpgib-cf-label" style="flex:1" value="${escapeHtml(f.label || '')}" placeholder="${escapeHtml(t('ph_label'))}">
            <input type="text" class="text_pole rpgib-cf-hint" style="flex:2" value="${escapeHtml(f.hint || '')}" placeholder="${escapeHtml(t('ph_hint'))}">
            <div class="menu_button rpgib-cf-del" title="${escapeHtml(t('remove'))}"><i class="fa-solid fa-trash"></i></div>
        </div>`);
        row.find('.rpgib-cf-on').on('change', function () { f.enabled = this.checked; flushSave(); rerenderAll(); });
        row.find('.rpgib-cf-emoji').on('input', function () { f.emoji = $(this).val(); saveSoon(); rerenderAllDebounced(); }).on('change', flushSave);
        row.find('.rpgib-cf-label').on('input', function () { f.label = $(this).val(); saveSoon(); rerenderAllDebounced(); }).on('change', flushSave);
        row.find('.rpgib-cf-hint').on('input', function () { f.hint = $(this).val(); saveSoon(); }).on('change', flushSave);
        row.find('.rpgib-cf-del').on('click', function () { s.customFields.splice(idx, 1); flushSave(); renderCustomList(); rerenderAll(); });
        box.append(row);
    });
}

export function exportSettings() {
    const cfg = Object.assign({}, state.settings); delete cfg.apiKey; // never export the API key
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'rpg-info-box-settings.json';
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

export function importSettings(file) {
    const reader = new FileReader();
    const fail = (e) => {
        console.error('[RPG Scene Card] import failed', e);
        if (window.toastr?.error) window.toastr.error(t('importErr'));
        else alert(t('importErr'));
    };
    reader.onerror = () => fail(reader.error || new Error('File read failed'));
    reader.onload = () => {
        try {
            const obj = JSON.parse(reader.result);
            if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('not a settings object');
            const cur = state.settings;
            // The connection always stays your own: a shared file must never be able to point
            // the requests (and the key borrowed from a neighbour) at someone else's server.
            const conn = { baseUrl: cur.baseUrl, apiKey: cur.apiKey, model: cur.model };
            for (const k of ['baseUrl', 'apiKey', 'model', '__proto__', 'constructor', 'prototype']) delete obj[k];
            const next = Object.assign({}, defaultSettings, cur, obj, conn);
            next.dynamicPrompt = true;
            next.customFields = sanitizeCustomFields(next.customFields);
            next.realPlace = sanitizeRealPlace(next.realPlace);
            sanitizeHolidaySettings(next);
            if (next.cardWhen !== 'before') next.cardWhen = 'after';
            state.settings = next;
            state.lastNewest = -1;
            flushSave();
            rebuildSettingsUI();
            updateContextInjection();
            syncWeather();
            if (!next.enabled) document.querySelectorAll('.rpgib-box').forEach(b => b.remove());
            else rerenderAll();
            syncMenuButtons();
        } catch (e) { fail(e); }
    };
    reader.readAsText(file);
}

export function rebuildSettingsUI() {
    closeOpenPick();
    $('.rpg-infobox-settings').remove();
    setupUI();
    $('#rpgib-drawer-content').show();
    $('.rpg-infobox-settings .rpgib-drawer-toggle .inline-drawer-icon').removeClass('down').addClass('up');
}

/* The settings in framed groups, the way RPG Vitals has them: each <h4> heading and what follows it,
   up to the next heading, go into one frame. Nothing is rebuilt — the same elements are moved, so every
   id and every handler stays as it was. A nested drawer stands on its own; the old rulers go. */
export function frameSettings(root) {
    if (!root) return;
    root.querySelectorAll('.inline-drawer-content').forEach(content => {
        if (content.dataset.framed) return;
        content.dataset.framed = '1';
        let box = null;
        [...content.children].forEach(el => {
            if (el.tagName === 'H4') {
                box = document.createElement('div');
                box.className = 'tsx-frame';
                content.insertBefore(box, el);
                el.classList.add('tsx-framehead');
                box.appendChild(el);
                return;
            }
            if (el.tagName === 'HR' && el.classList.contains('sysHR')) { el.remove(); return; }
            // a drawer inside the settings: framed like the rest, still opening and closing
            if (el.classList.contains('inline-drawer')) { el.classList.add('tsx-subframe'); box = null; return; }
            // what follows a drawer, before the next heading, is not left loose between frames
            if (!box && content.querySelector(':scope > .tsx-frame, :scope > .tsx-subframe')) {
                box = document.createElement('div');
                box.className = 'tsx-frame tsx-loose';
                content.insertBefore(box, el);
            }
            if (box) box.appendChild(el);
        });
    });
}

export function showPlace() {
    $('#rpgib-place-now').text(state.settings.realPlace ? '📍 ' + placeLabel(state.settings.realPlace) : t('placeNone'));
}

export async function refreshRealPreview(fetchIt) {
    const s = state.settings;
    if (!isReal()) return;
    if (fetchIt && s.realWeather && s.realPlace) { try { await getWeather(s.realPlace, s.realUnits, true); } catch (e) { } }
    $('#rpgib-real-preview').text(realInjectionText());
    updateContextInjection();
    syncWeather();
}

export function setupRealUI(root) {
    const s = state.settings;
    const syncPlaceList = () => syncPick(document.getElementById('rpgib-place-list'));
    const block = () => $('#rpgib-real-block').toggle(isReal());
    $('#rpgib-clock').val(s.clockMode || 'story').on('change', function () {
        state.settings.clockMode = this.value; flushSave(); block();
        updateContextInjection(); syncWeather(); refreshRealPreview(true);
    });
    block();
    showPlace();
    let found = [];
    const pick = (c, keepList = false) => {
        state.settings.realPlace = sanitizeRealPlace(c); flushSave(); showPlace();
        if (!keepList) { $('#rpgib-place-list').hide(); syncPlaceList(); }
        refreshRealPreview(true);
    };
    const find = async () => {
        const q = String($('#rpgib-place-q').val() || '').trim();
        if (!q) return;
        let list = [];
        try { list = await geocode(q, state.settings.language); } catch (e) { console.warn('[RPG Scene Card] city search failed', e); }
        found = list;
        const sel = $('#rpgib-place-list');
        if (!list.length) { sel.hide(); syncPlaceList(); $('#rpgib-place-now').text(t('placeNothing')); return; }
        if (list.length === 1) { pick(list[0], false); return; }
        sel.empty().append(list.map((c, i) => $('<option>').val(i).text(placeLabel(c)))).show();
        syncPlaceList();
        pick(list[0], true);   // the best match right away; keep the list open so she can choose another
    };
    $('#rpgib-place-find').on('click', find);
    $('#rpgib-place-q').on('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
    $('#rpgib-place-list').on('change', function () { const c = found[Number(this.value)]; if (c) pick(c, false); });
    $('#rpgib-place-geo').on('click', () => {
        if (!navigator.geolocation) { $('#rpgib-place-now').text(t('placeGeoFail')); return; }
        navigator.geolocation.getCurrentPosition(
            (pos) => pick({ name: state.settings.language === 'ru' ? 'твоё место' : 'your location', admin: '', country: '', lat: pos.coords.latitude, lon: pos.coords.longitude, tz: '' }, false),
            () => $('#rpgib-place-now').text(t('placeGeoFail')),
            { timeout: 10000, maximumAge: 3600 * 1000 },
        );
    });
    $('#rpgib-real-wx').prop('checked', s.realWeather).on('change', function () { state.settings.realWeather = this.checked; flushSave(); refreshRealPreview(true); });
    $('#rpgib-real-units').val(s.realUnits || 'metric').on('change', function () { state.settings.realUnits = this.value; flushSave(); refreshRealPreview(true); });
    $('#rpgib-real-gap').prop('checked', s.realGap).on('change', function () { state.settings.realGap = this.checked; flushSave(); refreshRealPreview(false); });
    $('#rpgib-real-refresh').on('click', () => refreshRealPreview(true));
    refreshRealPreview(true);
}

export function setupUI() {
    const s = state.settings;
    $('#extensions_settings2').append(settingsHtml());
    frameSettings(document.querySelector('.rpg-infobox-settings'));
    const root = $('.rpg-infobox-settings');
    root.find('.rpgib-drawer-toggle').on('click', function () { $('#rpgib-drawer-content').slideToggle(150); $(this).find('.inline-drawer-icon').toggleClass('down up'); });

    $('#rpgib-enabled').prop('checked', s.enabled).on('change', function () {
        state.settings.enabled = this.checked;
        flushSave();
        updateContextInjection();
        syncWeather();
        if (this.checked) { rerenderAll(); syncMenuButtons(); }
        else { document.querySelectorAll('.rpgib-box').forEach(b => b.remove()); syncMenuButtons(); }
    });
    const wxSync = () => syncWeather();
    $('#rpgib-wx').prop('checked', s.wxEnabled).on('change', function () { state.settings.wxEnabled = this.checked; flushSave(); wxSync(); });
    $('#rpgib-wx-strength').val(s.wxStrength).on('input', function () {
        state.settings.wxStrength = parseInt(this.value, 10) || 60;
        $('#rpgib-wx-strength-val').text(state.settings.wxStrength);
        wxSync();
    }).on('change', function () {
        state.settings.wxStrength = parseInt(this.value, 10) || 60;
        $('#rpgib-wx-strength-val').text(state.settings.wxStrength);
        flushSave(); wxSync();
    });
    $('#rpgib-wx-strength-val').text(s.wxStrength);
    $('#rpgib-wx-indoor').val(s.wxIndoor).on('change', function () { state.settings.wxIndoor = this.value; flushSave(); wxSync(); });
    $('#rpgib-wx-themes').prop('checked', s.wxThemes).on('change', function () { state.settings.wxThemes = this.checked; flushSave(); wxSync(); });
    $('#rpgib-wx-motion').prop('checked', s.wxMotion).on('change', function () { state.settings.wxMotion = this.checked; flushSave(); wxSync(); });

    $('#rpgib-lang').val(s.language).on('change', function () {
        state.settings.language = this.value;
        flushSave();
        applyI18n(root);
        renderCustomList();
        refreshHolidaysUI();
        showPlace();
        refreshRealPreview(false);
        $('#rpgib-temp-val').text(state.settings.temperature);
        rerenderAll();
        syncMenuButtons();
    });
    $('#rpgib-base-url').val(s.baseUrl).on('input', function () { state.settings.baseUrl = $(this).val(); saveSoon(); }).on('change', flushSave);
    $('#rpgib-api-key').val(s.apiKey).on('input', function () { state.settings.apiKey = $(this).val(); saveSoon(); }).on('change', flushSave);
    $('#rpgib-model').val(s.model).on('input', function () { state.settings.model = $(this).val(); saveSoon(); }).on('change', flushSave);
    $('#rpgib-temperature').val(s.temperature).on('input', function () {
        const v = parseFloat($(this).val());
        $('#rpgib-temp-val').text(v);
        state.settings.temperature = v;
    }).on('change', function () {
        const v = parseFloat($(this).val());
        $('#rpgib-temp-val').text(v);
        state.settings.temperature = v;
        flushSave();
    });
    $('#rpgib-temp-val').text(s.temperature);
    $('#rpgib-scan').val(s.scanCount).on('change', function () {
        const v = Math.max(1, Math.min(50, parseInt($(this).val(), 10) || 10));
        state.settings.scanCount = v; $(this).val(v); flushSave();
    });
    $('#rpgib-stats').val(s.statsCount).on('change', function () {
        const v = Math.max(0, Math.min(20, parseInt($(this).val(), 10) || 0));
        state.settings.statsCount = v; $(this).val(v); flushSave();
    });
    $('#rpgib-inject-context').prop('checked', s.injectContext).on('change', function () { state.settings.injectContext = this.checked; flushSave(); updateContextInjection(); });
    $('#rpgib-when').val(s.cardWhen === 'before' ? 'before' : 'after').on('change', function () { state.settings.cardWhen = this.value === 'before' ? 'before' : 'after'; flushSave(); });
    $('#rpgib-map-hint').prop('checked', s.mapHint !== false).on('change', function () { state.settings.mapHint = this.checked; flushSave(); });
    $('#rpgib-inject-depth').val(s.injectDepth).on('change', function () {
        const v = Math.max(0, Math.min(100, parseInt($(this).val(), 10) || 0));
        state.settings.injectDepth = v; $(this).val(v); flushSave(); updateContextInjection();
    });
    $('#rpgib-inchat').prop('checked', !!s.inChat).on('change', function () { state.settings.inChat = this.checked; flushSave(); depthLock(); updateContextInjection(); });
    depthLock();
    $('#rpgib-only-last').prop('checked', s.onlyLast).on('change', function () { state.settings.onlyLast = this.checked; flushSave(); rerenderAll(); });
    $('#rpgib-fold-old').prop('checked', s.foldOld !== false).on('change', function () { state.settings.foldOld = this.checked; state.lastNewest = -1; flushSave(); rerenderAll(); });
    $('#rpgib-export').on('click', exportSettings);
    $('#rpgib-import').on('click', () => $('#rpgib-import-file').click());
    $('#rpgib-import-file').on('change', function () { if (this.files && this.files[0]) importSettings(this.files[0]); this.value = ''; });

    const bindField = (id, key) => $(id).prop('checked', s[key]).on('change', function () { state.settings[key] = this.checked; flushSave(); rerenderAll(); });
    bindField('#rpgib-f-date', 'showDate'); bindField('#rpgib-f-time', 'showTime'); bindField('#rpgib-f-loc', 'showLocation');
    bindField('#rpgib-f-chars', 'showCharacters');

    $('#rpgib-title').val(s.title).on('input', function () { state.settings.title = $(this).val(); saveSoon(); rerenderAllDebounced(); }).on('change', flushSave);
    $('#rpgib-prompt').val(s.prompt).on('input', function () { state.settings.prompt = $(this).val(); saveSoon(); }).on('change', flushSave);
    $('#rpgib-prompt-reset').on('click', function () { state.settings.prompt = state.settings.language === 'ru' ? DEFAULT_PROMPT_RU : DEFAULT_PROMPT_EN; $('#rpgib-prompt').val(state.settings.prompt); flushSave(); });

    const openingDefault = () => state.settings.language === 'ru' ? OPENING_PROMPT_RU : OPENING_PROMPT_EN;
    const openingShow = () => { $('#rpgib-opening-box').toggle(state.settings.opening !== false); $('#rpgib-opening-prompt').val(state.settings.openingPrompt || openingDefault()); };
    $('#rpgib-opening').prop('checked', s.opening !== false).on('change', function () { state.settings.opening = this.checked; flushSave(); openingShow(); });
    // the default is kept as '' so it follows the language; only a real edit is stored
    $('#rpgib-opening-prompt').on('input', function () { const v = String(this.value); state.settings.openingPrompt = v.trim() === openingDefault().trim() ? '' : v; saveSoon(); }).on('change', flushSave);
    $('#rpgib-opening-reset').on('click', function () { state.settings.openingPrompt = ''; flushSave(); openingShow(); });
    $('#rpgib-lang').on('change', openingShow);
    openingShow();

    $('#rpgib-add-field').on('click', function () {
        state.settings.customFields.push({ id: 'cf' + Date.now().toString(36), emoji: '🔹', label: '', hint: '', enabled: true });
        flushSave(); renderCustomList();
    });

    setupRealUI(root);
    setupHolidaysUI();
    renderCustomList();
    applyI18n(root);
    enhanceSelects(root[0]);
}

/* ===================== HOLIDAYS UI (1.7.0) ===================== */
const SEASON_META = [
    { key: 'winter', emoji: '❄️', labelKey: 'holSeasonWinter' },
    { key: 'spring', emoji: '🌸', labelKey: 'holSeasonSpring' },
    { key: 'summer', emoji: '☀️', labelKey: 'holSeasonSummer' },
    { key: 'autumn', emoji: '🍂', labelKey: 'holSeasonAutumn' },
];

function fillMonthSelect(sel, selectedMonth = 1) {
    if (!sel) return;
    sel.innerHTML = '';
    for (let m = 1; m <= 12; m++) {
        const opt = document.createElement('option');
        opt.value = String(m);
        opt.textContent = t('m' + m);
        if (m === Number(selectedMonth)) opt.selected = true;
        sel.appendChild(opt);
    }
    syncPick(sel);
}

function updateHolidayChanceLabel() {
    const v = Number(state.settings.holidayChance ?? 7);
    $('#rpgib-hol-chance-val').text(v <= 0 ? t('holOff') : `${v}%`);
}

const openSeasons = new Set();
let holBodyCollapsed = false;

function syncHolidayBodyVisibility() {
    const show = !!state.settings.holidaysEnabled && !holBodyCollapsed;
    $('#rpgib-hol-body').toggle(show);
    const head = document.getElementById('rpgib-hol-head');
    if (head) head.setAttribute('aria-expanded', show ? 'true' : 'false');
}

function renderManualHolidayList() {
    const box = document.getElementById('rpgib-hol-manual-list');
    const badge = document.getElementById('rpgib-hol-manual-count');
    if (!box) return;
    const meta = getHolidayMeta();
    if (badge) badge.textContent = String(meta.manual.length);
    box.innerHTML = '';
    if (!meta.manual.length) {
        const empty = document.createElement('div');
        empty.className = 'rpgib-hint rpgib-hol-empty';
        empty.textContent = t('holManualEmpty');
        box.appendChild(empty);
        return;
    }
    meta.manual.forEach(item => {
        const row = document.createElement('div');
        row.className = 'rpgib-hol-row rpgib-hol-manual-grid';
        row.innerHTML = `
            <div class="rpgib-hol-meta-line">
                <input type="text" class="text_pole rpgib-hol-emoji" maxlength="12" value="${escapeHtml(item.emoji || '🎉')}" title="${escapeHtml(t('ph_emoji'))}">
                <input type="number" class="text_pole rpgib-hol-day" min="1" max="31" value="${escapeHtml(item.day)}" title="${escapeHtml(t('holDayPh'))}">
                <select class="text_pole rpgib-hol-month"></select>
                <button type="button" class="menu_button rpgib-hol-del" title="${escapeHtml(t('remove'))}"><i class="fa-solid fa-trash"></i></button>
            </div>
            <input type="text" class="text_pole rpgib-hol-name rpgib-hol-name-full" maxlength="100" value="${escapeHtml(item.name || '')}" placeholder="${escapeHtml(t('holNamePh'))}">
            <input type="text" class="text_pole rpgib-hol-note" maxlength="140" value="${escapeHtml(item.note || '')}" placeholder="${escapeHtml(t('holNotePh'))}">
        `;
        const emojiIn = row.querySelector('.rpgib-hol-emoji');
        const dayIn = row.querySelector('.rpgib-hol-day');
        const monSel = row.querySelector('.rpgib-hol-month');
        const nameIn = row.querySelector('.rpgib-hol-name');
        const noteIn = row.querySelector('.rpgib-hol-note');
        fillMonthSelect(monSel, item.month);
        const commit = () => {
            const nextName = String(nameIn.value || '').trim();
            if (!nextName) { nameIn.value = item.name; return; }
            const updated = updateManualHoliday(item.id, {
                emoji: emojiIn.value,
                day: parseInt(dayIn.value, 10) || 1,
                month: parseInt(monSel.value, 10) || 1,
                name: nextName,
                note: noteIn.value,
            });
            if (updated) {
                dayIn.value = String(updated.day);
                updateContextInjection();
            }
        };
        emojiIn.addEventListener('change', commit);
        dayIn.addEventListener('change', commit);
        monSel.addEventListener('change', commit);
        nameIn.addEventListener('change', commit);
        noteIn.addEventListener('change', commit);
        row.querySelector('.rpgib-hol-del').addEventListener('click', () => {
            removeManualHoliday(item.id);
            renderManualHolidayList();
            updateContextInjection();
        });
        box.appendChild(row);
    });
    enhanceSelects(box);
}

const SEASON_DEFAULT_DATE = {
    winter: { day: 21, month: 12 },
    spring: { day: 15, month: 4 },
    summer: { day: 15, month: 7 },
    autumn: { day: 15, month: 10 },
};

function renderPoolHolidayList() {
    const body = document.getElementById('rpgib-hol-pool-body');
    const badge = document.getElementById('rpgib-hol-pool-count');
    if (!body) return;
    const meta = getHolidayMeta();
    const total = SEASONS.reduce((acc, k) => acc + meta.pool[k].length, 0);
    if (badge) badge.textContent = String(total);
    body.innerHTML = '';

    if (total === 0) {
        const empty = document.createElement('div');
        empty.className = 'rpgib-hint rpgib-hol-empty';
        empty.textContent = t('holPoolEmpty');
        body.appendChild(empty);
    }

    const hasUsed = SEASONS.some(k => meta.pool[k].some(x => x.used));
    if (total > 0) {
        const topRow = document.createElement('div');
        topRow.className = 'rpgib-hol-pool-top';
        if (hasUsed) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'menu_button rpgib-hol-reset-used';
            btn.innerHTML = `<i class="fa-solid fa-rotate-left"></i> <span>${escapeHtml(t('holResetUsed'))}</span>`;
            btn.addEventListener('click', () => {
                const m = getHolidayMeta();
                SEASONS.forEach(k => m.pool[k].forEach(x => { x.used = false; }));
                saveHolidayMeta(m);
                renderPoolHolidayList();
            });
            topRow.appendChild(btn);
        }
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'menu_button rpgib-hol-reset-used rpgib-hol-clear-pool';
        clearBtn.innerHTML = `<i class="fa-solid fa-trash-can"></i> <span>${escapeHtml(t('holClearPool'))}</span>`;
        clearBtn.addEventListener('click', () => {
            clearPoolHolidays();
            renderPoolHolidayList();
            window.toastr?.info?.(t('holClearDone'));
        });
        topRow.appendChild(clearBtn);
        body.appendChild(topRow);
    }

    SEASON_META.forEach(({ key, emoji, labelKey }) => {
        const sec = document.createElement('details');
        sec.className = 'rpgib-hol-season';
        sec.dataset.season = key;
        if (openSeasons.has(key)) sec.open = true;
        sec.addEventListener('toggle', () => {
            if (sec.open) openSeasons.add(key);
            else openSeasons.delete(key);
        });
        const list = meta.pool[key] || [];
        const head = document.createElement('summary');
        head.className = 'rpgib-hol-season-head';
        head.innerHTML = `<span>${emoji} ${escapeHtml(t(labelKey))}</span><span class="rpgib-hol-sum-right"><span class="rpgib-hol-badge">${list.length}</span><i class="fa-solid fa-chevron-down rpgib-hol-chev"></i></span>`;
        sec.appendChild(head);

        const seasonBody = document.createElement('div');
        seasonBody.className = 'rpgib-hol-season-body';
        list.forEach(item => {
            const row = document.createElement('div');
            row.className = `rpgib-hol-row rpgib-hol-pool-card${item.used ? ' is-used' : ''}`;
            row.innerHTML = `
                <div class="rpgib-hol-meta-line">
                    <input type="text" class="text_pole rpgib-hol-emoji" maxlength="12" value="${escapeHtml(item.emoji || '🎉')}" title="${escapeHtml(t('ph_emoji'))}">
                    <input type="text" class="text_pole flex1 rpgib-hol-name" maxlength="100" value="${escapeHtml(item.name || '')}">
                    ${item.used ? `<span class="rpgib-hol-used">${escapeHtml(t('holUsed'))}</span>` : ''}
                    <button type="button" class="menu_button rpgib-hol-pin" title="${escapeHtml(t('holPinTitle'))}"><i class="fa-solid fa-calendar-day"></i></button>
                    <button type="button" class="menu_button rpgib-hol-del" title="${escapeHtml(t('remove'))}"><i class="fa-solid fa-trash"></i></button>
                </div>
                <input type="text" class="text_pole rpgib-hol-note" maxlength="140" value="${escapeHtml(item.note || '')}" placeholder="${escapeHtml(t('holNotePh'))}">
            `;
            const emojiIn = row.querySelector('.rpgib-hol-emoji');
            const nameIn = row.querySelector('.rpgib-hol-name');
            const noteIn = row.querySelector('.rpgib-hol-note');
            const commit = () => {
                const nm = String(nameIn.value || '').trim();
                if (!nm) { nameIn.value = item.name; return; }
                updatePoolHoliday(key, item.id, { emoji: emojiIn.value, name: nm, note: noteIn.value });
            };
            emojiIn.addEventListener('change', commit);
            nameIn.addEventListener('change', commit);
            noteIn.addEventListener('change', commit);
            row.querySelector('.rpgib-hol-pin').addEventListener('click', () => {
                const existing = row.querySelector('.rpgib-hol-pin-bar');
                if (existing) { existing.remove(); return; }
                const def = SEASON_DEFAULT_DATE[key] || { day: 15, month: 1 };
                const bar = document.createElement('div');
                bar.className = 'rpgib-hol-pin-bar';
                bar.innerHTML = `
                    <input type="number" class="text_pole rpgib-hol-day" min="1" max="31" value="${def.day}" title="${escapeHtml(t('holDayPh'))}">
                    <select class="text_pole rpgib-hol-month"></select>
                    <button type="button" class="menu_button rpgib-hol-pin-ok" title="${escapeHtml(t('save_lbl'))}"><i class="fa-solid fa-check"></i></button>
                    <button type="button" class="menu_button rpgib-hol-pin-cancel" title="${escapeHtml(t('cancel_lbl'))}"><i class="fa-solid fa-xmark"></i></button>
                `;
                const dIn = bar.querySelector('.rpgib-hol-day');
                const mSel = bar.querySelector('.rpgib-hol-month');
                fillMonthSelect(mSel, def.month);
                const confirmPin = () => {
                    const day = parseInt(dIn.value, 10) || def.day;
                    const month = parseInt(mSel.value, 10) || def.month;
                    const moved = pinPoolHolidayToDate(key, item.id, { day, month });
                    if (moved) {
                        renderManualHolidayList();
                        renderPoolHolidayList();
                        updateContextInjection();
                        window.toastr?.success?.(t('holPinDone').replace('{day}', String(moved.day)).replace('{month}', t('m' + moved.month)));
                    }
                };
                bar.querySelector('.rpgib-hol-pin-ok').addEventListener('click', confirmPin);
                bar.querySelector('.rpgib-hol-pin-cancel').addEventListener('click', () => bar.remove());
                dIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmPin(); } });
                row.appendChild(bar);
                enhanceSelects(bar);
                dIn.focus();
                dIn.select();
            });
            row.querySelector('.rpgib-hol-del').addEventListener('click', () => {
                removePoolHoliday(key, item.id);
                renderPoolHolidayList();
            });
            seasonBody.appendChild(row);
        });

        const addRow = document.createElement('div');
        addRow.className = 'rpgib-hol-add rpgib-hol-pool-add rpgib-hol-manual-grid';
        addRow.innerHTML = `
            <div class="rpgib-hol-meta-line">
                <input type="text" class="text_pole rpgib-hol-emoji" maxlength="12" value="${emoji}" title="${escapeHtml(t('ph_emoji'))}">
                <input type="text" class="text_pole flex1 rpgib-hol-name" maxlength="100" placeholder="${escapeHtml(t('holPoolAddPh'))}">
                <button type="button" class="menu_button rpgib-hol-plus" title="${escapeHtml(t('holAddTitle'))}"><i class="fa-solid fa-plus"></i></button>
            </div>
            <input type="text" class="text_pole rpgib-hol-note" maxlength="140" placeholder="${escapeHtml(t('holNotePh'))}">
        `;
        const aEmoji = addRow.querySelector('.rpgib-hol-emoji');
        const aName = addRow.querySelector('.rpgib-hol-name');
        const aNote = addRow.querySelector('.rpgib-hol-note');
        const doAdd = () => {
            const nm = String(aName.value || '').trim();
            if (!nm) return;
            if (addPoolHoliday(key, { emoji: aEmoji.value, name: nm, note: aNote.value })) {
                openSeasons.add(key);
                aName.value = '';
                aNote.value = '';
                renderPoolHolidayList();
            }
        };
        addRow.querySelector('.rpgib-hol-plus').addEventListener('click', doAdd);
        aName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });
        aNote.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });
        seasonBody.appendChild(addRow);
        sec.appendChild(seasonBody);
        body.appendChild(sec);
    });
}

export function refreshHolidaysUI() {
    if (!document.getElementById('rpgib-hol-enabled')) return;
    const s = state.settings;
    $('#rpgib-hol-enabled').prop('checked', !!s.holidaysEnabled);
    syncHolidayBodyVisibility();
    $('#rpgib-hol-chance').val(s.holidayChance ?? 7);
    updateHolidayChanceLabel();
    $('#rpgib-hol-cooldown').val(s.holidayCooldown ?? 6);
    $('#rpgib-hol-quiet').val(s.holidayQuietBefore ?? 2);
    $('#rpgib-hol-hint-before').prop('checked', s.holidayHintBefore !== false);
    $('#rpgib-hol-scan-card').prop('checked', s.holidayScanCard !== false);
    $('#rpgib-hol-scan-lore').prop('checked', s.holidayScanLore !== false);
    $('#rpgib-hol-scan-scene').prop('checked', !!s.holidayScanScene);
    const addMon = document.getElementById('rpgib-hol-add-month');
    const prevMon = addMon && addMon.value ? Number(addMon.value) : 1;
    fillMonthSelect(addMon, prevMon);
    renderManualHolidayList();
    renderPoolHolidayList();
}

function setupHolidaysUI() {
    const s = state.settings;
    const toggleHolHead = () => {
        if (!state.settings.holidaysEnabled) return;
        holBodyCollapsed = !holBodyCollapsed;
        syncHolidayBodyVisibility();
    };
    $('#rpgib-hol-head').on('click', toggleHolHead).on('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleHolHead(); }
    });
    $('#rpgib-hol-enabled').prop('checked', !!s.holidaysEnabled).on('change', function () {
        state.settings.holidaysEnabled = this.checked;
        if (this.checked) holBodyCollapsed = false;
        flushSave();
        syncHolidayBodyVisibility();
        updateContextInjection();
        rerenderAll();
    });
    $('#rpgib-hol-chance').on('input', function () {
        state.settings.holidayChance = Math.max(0, Math.min(20, parseInt(this.value, 10) || 0));
        updateHolidayChanceLabel();
    }).on('change', function () {
        state.settings.holidayChance = Math.max(0, Math.min(20, parseInt(this.value, 10) || 0));
        updateHolidayChanceLabel();
        flushSave();
    });
    $('#rpgib-hol-cooldown').on('change', function () {
        const v = Math.max(0, Math.min(30, parseInt(this.value, 10) || 0));
        state.settings.holidayCooldown = v;
        this.value = String(v);
        flushSave();
    });
    $('#rpgib-hol-quiet').on('change', function () {
        const v = Math.max(0, Math.min(7, parseInt(this.value, 10) || 0));
        state.settings.holidayQuietBefore = v;
        this.value = String(v);
        flushSave();
    });
    $('#rpgib-hol-hint-before').on('change', function () {
        state.settings.holidayHintBefore = this.checked;
        flushSave();
        updateContextInjection();
    });
    $('#rpgib-hol-scan-card').on('change', function () { state.settings.holidayScanCard = this.checked; flushSave(); });
    $('#rpgib-hol-scan-lore').on('change', function () { state.settings.holidayScanLore = this.checked; flushSave(); });
    $('#rpgib-hol-scan-scene').on('change', function () { state.settings.holidayScanScene = this.checked; flushSave(); });

    const doAddManual = () => {
        const emojiEl = document.getElementById('rpgib-hol-add-emoji');
        const dayEl = document.getElementById('rpgib-hol-add-day');
        const monEl = document.getElementById('rpgib-hol-add-month');
        const nameEl = document.getElementById('rpgib-hol-add-name');
        const noteEl = document.getElementById('rpgib-hol-add-note');
        const nm = String(nameEl?.value || '').trim();
        if (!nm) return;
        const added = addManualHoliday({
            emoji: emojiEl?.value || '🎉',
            day: parseInt(dayEl?.value, 10) || 1,
            month: parseInt(monEl?.value, 10) || 1,
            name: nm,
            note: noteEl?.value || '',
        });
        if (added) {
            nameEl.value = '';
            if (noteEl) noteEl.value = '';
            renderManualHolidayList();
            updateContextInjection();
        }
    };
    $('#rpgib-hol-add-btn').on('click', doAddManual);
    $('#rpgib-hol-add-name').on('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doAddManual(); } });
    $('#rpgib-hol-add-note').on('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doAddManual(); } });

    $('#rpgib-hol-basic').on('click', () => {
        const added = addBasicHolidays(state.settings.language);
        renderManualHolidayList();
        updateContextInjection();
        if (added > 0) window.toastr?.success?.(t('holBasicDone').replace('{n}', String(added)));
        else window.toastr?.info?.(t('holBasicNone'));
    });

    $('#rpgib-hol-gen').on('click', async function () {
        if (!apiKey()) { window.toastr?.warning?.(t('holErrNoKey')); return; }
        const btn = this;
        if (btn.disabled) return;
        const icon = btn.querySelector('i');
        const label = btn.querySelector('span');
        const prevIcon = icon ? icon.className : '';
        btn.disabled = true;
        if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
        if (label) label.textContent = t('holGenBusy');
        try {
            const res = await generateWorldHolidays();
            const mNow = getHolidayMeta();
            SEASONS.forEach(k => { if (mNow.pool[k].length) openSeasons.add(k); });
            renderPoolHolidayList();
            const wrap = document.getElementById('rpgib-hol-pool-wrap');
            if (wrap) wrap.open = true;
            window.toastr?.success?.(t('holGenDone').replace('{n}', String(res.added)).replace('{total}', String(res.total)));
        } catch (e) {
            console.error('[RPG Scene Card] holiday generation failed:', e);
            window.toastr?.error?.(t('holErrGen').replace('{err}', explainError(e)));
        } finally {
            btn.disabled = false;
            if (icon) icon.className = prevIcon;
            if (label) label.textContent = t('holGenBtn');
        }
    });

    refreshHolidaysUI();
}
