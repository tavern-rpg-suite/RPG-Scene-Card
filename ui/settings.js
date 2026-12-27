import { defaultSettings, DEFAULT_PROMPT_EN, DEFAULT_PROMPT_RU, OPENING_PROMPT_EN, OPENING_PROMPT_RU } from '../core/constants.js';
import { state, isReal, saveSettings, sanitizeCustomFields, sanitizeRealPlace } from '../core/state.js';
import { escapeHtml } from '../core/utils.js';
import { t } from '../locales/i18n.js';
import { geocode, placeLabel, getWeather } from '../features/realtime.js';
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
    renderCustomList();
    applyI18n(root);
    enhanceSelects(root[0]);
}
