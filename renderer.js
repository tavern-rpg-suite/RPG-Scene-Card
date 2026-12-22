import { getContext } from '../../../extensions.js';
import { saveChatDebounced } from '../../../../script.js';
import { state } from './state.js';
import { escapeHtml, latestBotIndex, keepVersion } from './utils.js';
import { t } from './locales/i18n.js';
import { syncWeather, updateContextInjection } from './bridge.js';

let cardActions = {
    processMessage: () => {},
    stopCard: () => {},
};

export function setCardActions(actions) {
    if (actions && typeof actions.processMessage === 'function') cardActions.processMessage = actions.processMessage;
    if (actions && typeof actions.stopCard === 'function') cardActions.stopCard = actions.stopCard;
}

/* ---- folding ---- */
export function foldKey(id) {
    const m = (getContext().chat || [])[id];
    return `${getContext().chatId}#${id}#${m ? (m.swipe_id ?? 0) : 0}`;
}

export function isFoldable(id) {
    return state.settings.foldOld !== false && !state.settings.onlyLast && id !== latestBotIndex();
}

/* ===================== RENDER (VIEW) ===================== */
export function rowHtml(emoji, html) {
    return `<div class="rpgib-row"><span class="rpgib-emoji">${emoji}</span><span class="rpgib-text">${html}</span></div>`;
}

/* A card above the newest reply: one line — title, date, time, place — and nothing else in the
   page until it is opened. A long chat keeps dozens of cards, and every full one is rows of DOM. */
export function boxFoldedHtml(data) {
    const s = state.settings;
    const bits = [];
    if (s.showDate && data.date) bits.push(escapeHtml(data.date));
    if (s.showTime && data.time) bits.push(escapeHtml(data.time));
    if (s.showLocation && data.location) bits.push('📍 ' + escapeHtml(data.location));
    return `<div class="rpgib-head rpgib-foldhead" role="button" tabindex="0">
            <span class="rpgib-title">${escapeHtml(s.title || 'Scene Card')}</span>
            <span class="rpgib-foldline">${bits.join(' · ')}</span>
            <i class="fa-solid fa-chevron-down rpgib-chev"></i>
        </div>`;
}

export function boxViewHtml(data, canBack = false, canFold = false) {
    const s = state.settings;
    const rows = [];
    if (s.showDate && (data.date || data.weather)) {
        const parts = [];
        if (data.date) parts.push(escapeHtml(data.date));
        if (data.weather) parts.push(escapeHtml(data.weather));
        rows.push(rowHtml('🗓️', parts.join(' &nbsp;|&nbsp; ')));
    }
    if (s.showTime && data.time) rows.push(rowHtml('⏳', escapeHtml(data.time)));
    if (s.showLocation && data.location) rows.push(rowHtml('📍', escapeHtml(data.location)));
    if (s.showCharacters) {
        const chars = Array.isArray(data.characters) ? data.characters : [];
        if (chars.length) {
            const parts = chars.map(c => {
                const bits = [c.name, c.state, c.demeanor].filter(Boolean).map(escapeHtml).join(', ');
                return `<span class="rpgib-char">${escapeHtml(c.emoji || '👤')} ${bits}</span>`;
            }).join('<span class="rpgib-sep"> | </span>');
            rows.push(rowHtml('👥', parts));
        } else rows.push(rowHtml('👥', `<span class="rpgib-muted">${escapeHtml(t('none_chars'))}</span>`));
    }
    (s.customFields || []).filter(f => f.enabled && f.id).forEach(f => {
        const val = data.custom ? data.custom[f.id] : '';
        // Rendered like the built-in rows: an emoji and the value. The label is what
        // the model is told to fill in, not something to read back on the card — the
        // date row does not say "Date:" either.
        if (val) rows.push(rowHtml(escapeHtml(f.emoji || '🔹'), escapeHtml(val)));
    });

    return `<div class="rpgib-head">
            <span class="rpgib-title">${escapeHtml(s.title || 'Scene Card')}</span>
            <span class="rpgib-tools">
                ${canBack ? `<button type="button" class="rpgib-backbtn" title="${escapeHtml(t('back_lbl'))}"><i class="fa-solid fa-rotate-left"></i></button>` : ''}
                <button type="button" class="rpgib-regenbtn" title="${escapeHtml(t('regen_lbl'))}"><i class="fa-solid fa-rotate"></i></button>
                <button type="button" class="rpgib-editbtn" title="${escapeHtml(t('edit_lbl'))}"><i class="fa-solid fa-pen"></i></button>
                ${canFold ? `<button type="button" class="rpgib-foldbtn" title="${escapeHtml(t('fold_lbl'))}"><i class="fa-solid fa-chevron-up"></i></button>` : ''}
            </span>
        </div>
        <div class="rpgib-divider"></div>
        <div class="rpgib-rows">${rows.join('')}</div>`;
}

/* ===================== RENDER (EDIT) ===================== */
export function charsToText(chars) {
    return (Array.isArray(chars) ? chars : []).map(c => `${c.emoji || '👤'} | ${c.name || ''} | ${c.state || ''} | ${c.demeanor || ''}`).join('\n');
}

export function parseChars(text) {
    return String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const p = l.split('|').map(s => s.trim());
        return { emoji: p[0] || '👤', name: p[1] || '', state: p[2] || '', demeanor: p[3] || '' };
    });
}

export function field(labelKey, id, val) {
    return `<label class="rpgib-f"><span>${escapeHtml(t(labelKey))}</span><input type="text" data-k="${escapeHtml(id)}" value="${escapeHtml(val)}"></label>`;
}

export function boxEditHtml(data) {
    const s = state.settings;
    let f = '';
    if (s.showDate) { f += field('f_date', 'date', data.date || ''); f += `<label class="rpgib-f"><span>🌦️</span><input type="text" data-k="weather" value="${escapeHtml(data.weather || '')}"></label>`; }
    if (s.showTime) f += field('f_time', 'time', data.time || '');
    if (s.showLocation) f += field('f_loc', 'location', data.location || '');
    if (s.showCharacters) {
        f += `<label class="rpgib-f rpgib-f-col"><span>${escapeHtml(t('f_chars'))}</span>
            <textarea data-k="characters" rows="3" placeholder="${escapeHtml(t('chars_hint'))}">${escapeHtml(charsToText(data.characters))}</textarea>
            <small class="rpgib-hint">${escapeHtml(t('chars_hint'))}</small></label>`;
    }
    (s.customFields || []).filter(c => c.enabled && c.id).forEach(c => {
        const val = data.custom ? (data.custom[c.id] || '') : '';
        f += `<label class="rpgib-f"><span>${escapeHtml((c.emoji || '🔹') + ' ' + (c.label || ''))}</span><input type="text" data-k="cf_${escapeHtml(c.id)}" value="${escapeHtml(val)}"></label>`;
    });

    return `<div class="rpgib-head"><span class="rpgib-title">${escapeHtml(s.title || 'Scene Card')}</span></div>
        <div class="rpgib-divider"></div>
        <div class="rpgib-editform">${f}
            <div class="rpgib-edit-actions">
                <button type="button" class="rpgib-save menu_button"><i class="fa-solid fa-check"></i> ${escapeHtml(t('save_lbl'))}</button>
                <button type="button" class="rpgib-cancel menu_button"><i class="fa-solid fa-xmark"></i> ${escapeHtml(t('cancel_lbl'))}</button>
            </div>
        </div>`;
}

/* ===================== BOX PLACEMENT + WIRING ===================== */
export function getBox(messageId) {
    const messageElement = document.querySelector(`.mes[mesid="${messageId}"]`);
    if (!messageElement) return null;
    const mesText = messageElement.querySelector('.mes_text');
    if (!mesText) return null;
    const parent = mesText.parentElement;
    /* The top of the reply is the text — or what stands in for it: Living Scene's "replies by
       roles" puts its blocks right before the text (and hides the text). The card goes above
       those; one that is already somewhere above the text is left where it is. */
    let top = mesText;
    while (top.previousElementSibling && top.previousElementSibling.classList.contains('rls-parts')) top = top.previousElementSibling;
    let box = parent.querySelector(':scope > .rpgib-box');
    if (!box) {
        box = document.createElement('div');
        box.className = 'rpgib-box';
        parent.insertBefore(box, top);           // TOP, OUTSIDE .mes_text (survives edit mode)
    } else if (box.compareDocumentPosition(top) & 2 /* top comes before the box */) {
        parent.insertBefore(box, top);           // it slipped below the text: back on top
    }
    return box;
}

export function removeBox(messageId) {
    const mes = document.querySelector(`.mes[mesid="${messageId}"]`);
    const box = mes && mes.querySelector('.rpgib-box');
    if (box) box.remove();
}

export function clearOtherBoxes(keepId) {
    document.querySelectorAll('.rpgib-box').forEach(b => {
        const mes = b.closest('.mes'); const id = mes ? parseInt(mes.getAttribute('mesid')) : -1;
        if (id !== keepId) b.remove();
    });
}

function explainErrorSafe(e) {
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

export function renderInfoBox(messageId, data, isLoading = false, isError = false, editing = false) {
    const s = state.settings;
    const box = getBox(messageId);
    if (!box) return;

    if (isLoading) {
        box.className = 'rpgib-box rpgib-loading';
        box.innerHTML = `<div class="rpgib-head"><span class="rpgib-title">${escapeHtml(s.title || 'Scene Card')}</span></div>
            <div class="rpgib-divider"></div>
            <div class="rpgib-status"><i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(t('analysing'))}
                <button type="button" class="rpgib-stop menu_button" title="${escapeHtml(t('stop_lbl'))}" aria-label="${escapeHtml(t('stop_lbl'))}"><i class="fa-solid fa-stop"></i> ${escapeHtml(t('stop_lbl'))}</button></div>`;
        box.querySelector('.rpgib-stop')?.addEventListener('click', () => cardActions.stopCard(messageId));
        return;
    }
    if (isError) {
        box.className = 'rpgib-box rpgib-error';
        box.innerHTML = `<div class="rpgib-head"><span class="rpgib-title">${escapeHtml(s.title || 'Scene Card')}</span></div>
            <div class="rpgib-divider"></div>
            <div class="rpgib-status">⚠️ ${escapeHtml(t('err'))}: ${escapeHtml(explainErrorSafe(data))}</div>
            <button type="button" class="rpgib-retry menu_button"><i class="fa-solid fa-rotate"></i> ${escapeHtml(t('retry_lbl'))}</button>`;
        box.querySelector('.rpgib-retry')?.addEventListener('click', e => { e.currentTarget.disabled = true; cardActions.processMessage(messageId, true); });
        return;
    }

    box.className = 'rpgib-box';
    if (editing) {
        box.innerHTML = boxEditHtml(data || {});
        box.querySelector('.rpgib-save')?.addEventListener('click', () => {
            const d = JSON.parse(JSON.stringify(data || {}));   // a copy: the card being replaced is kept as it was
            const fields = Array.from(box.querySelectorAll('[data-k]'));
            const q = k => fields.find(el => el.dataset.k === k) || null;
            const setv = (k) => { const el = q(k); if (el) d[k] = el.value; };
            ['date', 'weather', 'time', 'location'].forEach(setv);
            if (s.showCharacters && q('characters')) d.characters = parseChars(q('characters').value);
            (s.customFields || []).filter(c => c.enabled && c.id).forEach(c => {
                const el = q('cf_' + c.id); if (el) { d.custom = d.custom || {}; d.custom[c.id] = el.value; }
            });
            const msg = getContext().chat[messageId];
            if (msg) { if (!msg.extra) msg.extra = {}; keepVersion(msg); msg.extra.rpg_info_box = d; saveChatDebounced(); }
            renderInfoBox(messageId, d);
            updateContextInjection();
            if (messageId === latestBotIndex()) {
                syncWeather();
                try { window.dispatchEvent(new CustomEvent('rpg:scene-updated', { detail: { messageId, data: d } })); } catch (e) { /* old browser */ }
            }
        });
        box.querySelector('.rpgib-cancel')?.addEventListener('click', () => renderInfoBox(messageId, data));
        return;
    }

    // an older card: folded to one line unless opened this session
    const old = isFoldable(messageId);
    if (old && !state.unfolded.has(foldKey(messageId))) {
        box.classList.add('rpgib-folded');
        box.innerHTML = boxFoldedHtml(data || {});
        const open = () => { state.unfolded.add(foldKey(messageId)); renderInfoBox(messageId, data); };
        const head = box.querySelector('.rpgib-foldhead');
        head.addEventListener('click', open);
        head.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
        return;
    }
    const msgNow = getContext().chat[messageId];
    const versions = msgNow && msgNow.extra && Array.isArray(msgNow.extra.rpg_info_box_versions) ? msgNow.extra.rpg_info_box_versions : [];
    box.innerHTML = boxViewHtml(data || {}, versions.length > 0, old);
    box.querySelector('.rpgib-foldbtn')?.addEventListener('click', () => { state.unfolded.delete(foldKey(messageId)); renderInfoBox(messageId, data); });
    // ↶ the previous card comes back; the one it replaces becomes the previous (pressing again swaps back)
    box.querySelector('.rpgib-backbtn')?.addEventListener('click', () => {
        const m = getContext().chat[messageId];
        const list = m && m.extra && m.extra.rpg_info_box_versions;
        if (!Array.isArray(list) || !list.length) return;
        const prev = list.pop();
        if (m.extra.rpg_info_box) list.push(m.extra.rpg_info_box);
        m.extra.rpg_info_box = prev;
        saveChatDebounced();
        renderInfoBox(messageId, prev);
        updateContextInjection();
        if (messageId === latestBotIndex()) { syncWeather(); try { window.dispatchEvent(new CustomEvent('rpg:scene-updated', { detail: { messageId, data: prev } })); } catch (e) { } }
    });
    box.querySelector('.rpgib-editbtn')?.addEventListener('click', () => renderInfoBox(messageId, data, false, false, true));
    box.querySelector('.rpgib-regenbtn')?.addEventListener('click', async (e) => {
        // Without this the button looks dead: the request takes seconds and nothing on
        // screen says so, so it gets pressed again and again.
        const btn = e.currentTarget;
        if (btn.classList.contains('rpgib-spinning')) { cardActions.stopCard(messageId); return; }   // pressed again while it spins: stop
        btn.classList.add('rpgib-spinning');
        btn.title = t('stop_lbl');
        const card = btn.closest('.rpgib-box');
        if (card) card.classList.add('rpgib-busy');
        try { await cardActions.processMessage(messageId, true); }
        finally {
            // The box is redrawn on success, so this button may be gone by now.
            if (btn.isConnected) { btn.classList.remove('rpgib-spinning'); btn.disabled = false; btn.title = t('regen_lbl'); }
            if (card && card.isConnected) card.classList.remove('rpgib-busy');
        }
    });
}

/* When a new reply becomes the newest, the card that was newest folds; cards opened by hand stay open. */
export function refoldOld() {
    if (typeof document.querySelectorAll !== 'function') return;
    const newest = latestBotIndex();
    if (newest === state.lastNewest) return;
    state.lastNewest = newest;
    const chat = getContext().chat || [];
    document.querySelectorAll('#chat .rpgib-box').forEach(b => {
        const id = Number(b.closest('.mes')?.getAttribute('mesid'));
        const m = chat[id];
        if (!m || !m.extra || !m.extra.rpg_info_box || state.inflight.has(id)) return;
        const want = isFoldable(id) && !state.unfolded.has(foldKey(id));
        if (want !== b.classList.contains('rpgib-folded')) renderInfoBox(id, m.extra.rpg_info_box);
    });
}

/* SillyTavern redraws messages without telling anyone: a swipe that failed and went back,
   older messages loaded by scrolling up, a stopped reply. The card's data is still in the
   message, only the box was gone. Every such moment, the boxes are put back where they
   are missing — drawn from what is saved, no request. */
export function ensureBoxes() {
    const s = state.settings;
    if (!s.enabled || typeof document.querySelectorAll !== 'function') return;
    const chat = getContext().chat || [];
    const last = latestBotIndex();
    document.querySelectorAll('#chat .mes[mesid]').forEach(el => {
        const id = Number(el.getAttribute('mesid'));
        const m = chat[id];
        if (!m || m.is_user || m.is_system) return;
        if (s.onlyLast && id !== last) { el.querySelector('.rpgib-box')?.remove(); return; }
        if (el.querySelector('.rpgib-box')) return;
        if (state.inflight.has(id)) renderInfoBox(id, null, true);
        else if (m.extra?.rpg_info_box) renderInfoBox(id, m.extra.rpg_info_box);
    });
}

/* A reply with no card — its request failed, it was stopped, it came before the card was
   switched on — gets "Make the Scene Card" in its own message menu. Only there: a reply
   that has a card already has its own redo button on the card. Nothing is sent by itself. */
export function syncMenuButtons() {
    const s = state.settings;
    if (typeof document.querySelectorAll !== 'function') return;
    const chat = getContext().chat || [];
    const last = latestBotIndex();
    document.querySelectorAll('#chat .mes[mesid]').forEach(el => {
        const id = Number(el.getAttribute('mesid'));
        const m = chat[id];
        const bar = el.querySelector('.extraMesButtons');
        if (!bar) return;
        let b = bar.querySelector('.rpgib-mes-btn');
        const want = s.enabled && m && !m.is_user && !m.is_system && !m.extra?.rpg_info_box && !state.inflight.has(id) && (!s.onlyLast || id === last);
        if (!want) { if (b) b.remove(); return; }
        if (!b) {
            b = document.createElement('div');
            b.className = 'mes_button rpgib-mes-btn fa-solid fa-clipboard-list';
            bar.prepend(b);
        }
        b.title = t('make_lbl');
    });
}

export function tidySoon() {
    clearTimeout(state.tidyTimer);
    state.tidyTimer = setTimeout(() => { try { ensureBoxes(); syncMenuButtons(); refoldOld(); } catch (e) { console.warn('[RPG Scene Card] tidy', e); } }, 150);
}

/* ===================== RE-RENDER CACHED ===================== */
export function rerenderAll() {
    const s = state.settings;
    if (!s.enabled) return;
    const chat = getContext().chat || [];
    const last = latestBotIndex();
    if (s.onlyLast) clearOtherBoxes(last);
    chat.forEach((m, id) => {
        if (m && !m.is_user && !m.is_system && m.extra?.rpg_info_box) {
            if (!s.onlyLast || id === last) renderInfoBox(id, m.extra.rpg_info_box);
        }
    });
}

let rerenderTimer = 0;
export function rerenderAllDebounced() {
    clearTimeout(rerenderTimer);
    rerenderTimer = setTimeout(() => rerenderAll(), 120);
}
