import { getContext } from '../../../../extensions.js';
import { saveChatDebounced } from '../../../../../script.js';
import { SCENE_LIMIT_MS, PRE_LIMIT_MS } from '../core/constants.js';
import { state, isReal } from '../core/state.js';
import { messageTime, latestBotIndex, sceneText, findPrevBoxes, keepVersion } from '../core/utils.js';
import { t } from '../locales/i18n.js';
import { apiKey, explainError, buildCardData } from '../core/api.js';
import { takePreCard, updateContextInjection, syncWeather } from '../core/bridge.js';
import { removeBox, clearOtherBoxes, renderInfoBox, syncMenuButtons } from '../ui/renderer.js';

export function whyDropped(chatId, messageId, msg, swipeAt, token) {
    const c = getContext();
    if (c.chatId !== chatId) return 'chat changed';
    if (c.chat[messageId] !== msg) return 'message replaced or moved';
    if ((msg.swipe_id ?? 0) !== (swipeAt ?? 0)) return 'swiped';
    if (state.inflight.get(messageId) !== token) return state.inflight.has(messageId) ? 'a newer run' : 'let go';
    return '?';
}

export function stopCard(messageId) {
    state.stoppedByHand.add(messageId);
    const ac = state.aborters.get(messageId);
    if (ac) ac.abort('stop');
    setTimeout(() => { if (!state.aborters.has(messageId)) { const tk = state.inflight.get(messageId); settleBox(messageId, tk, new Error('SCENE_STOP')); } }, 0);
}

/* A run that ends without writing its card (the message changed, it was stopped, it failed late)
   lets go of the message and puts the box back to what is saved: the old card, or "stopped" with
   a retry. A newer run for the same message keeps the box as it is. */
/* A run dropped on its own — the message changed under it, a second run took over and then let go, an
   abort nobody asked for — used to say "Stopped." with a retry, as if Stop had been pressed: it showed up
   very often and meant nothing. Now only Stop says "Stopped."; the newest reply is simply made again once
   (for the text it has now), an older one goes back to what it had, or to the "make the card" button. */
export function settleBox(messageId, token, err) {
    if (token !== undefined && state.inflight.get(messageId) === token) state.inflight.delete(messageId);
    if (state.inflight.has(messageId)) return;
    try {
        const m = (getContext().chat || [])[messageId];
        if (!m || m.is_user || m.is_system) { removeBox(messageId); return; }
        const byHand = state.stoppedByHand.delete(messageId);
        const realErr = err && !/SCENE_STOP/.test(String(err.message));
        if (m.extra && m.extra.rpg_info_box) renderInfoBox(messageId, m.extra.rpg_info_box);
        else if (byHand || realErr) renderInfoBox(messageId, err ? err.message : 'SCENE_STOP', false, true);
        else if (messageId === latestBotIndex() && !state.autoRetried.has(m) && !state.swipedFresh.has(messageId) && String(m.mes || '').trim() && state.settings.enabled) {
            state.autoRetried.add(m);
            console.log(`[RPG Scene Card] #${messageId}: its card run was dropped — made again for the text it has now`);
            setTimeout(() => { if (!state.inflight.has(messageId) && getContext().chat[messageId] === m && !m.extra?.rpg_info_box) processMessage(messageId, false); }, 0);
        }
        else removeBox(messageId);
        syncMenuButtons();
    } catch (e) { console.warn('[RPG Scene Card] settle', e); }
}

export async function processMessage(messageId, forceUpdate = false) {
    const s = state.settings;
    if (!s.enabled) return;
    const ctx = getContext();
    const chat = ctx.chat;
    const msg = chat[messageId];
    if (!msg || msg.is_user || msg.is_system) return;

    if (s.onlyLast) {
        if (messageId !== latestBotIndex()) { removeBox(messageId); return; }
        clearOtherBoxes(messageId);
    }

    if (!forceUpdate && msg.extra?.rpg_info_box) {
        renderInfoBox(messageId, msg.extra.rpg_info_box);
        updateContextInjection();
        syncMenuButtons();
        return;
    }
    /* The answer comes back seconds later. By then the reply may have been swiped to
       another variant, regenerated, deleted, or the chat changed — a card written then
       would land on the wrong text. It is kept only if the message is still the same. */
    const chatId = ctx.chatId;
    const swipeAt = msg.swipe_id;
    const token = {};
    state.inflight.set(messageId, token);
    /* A request that never answers (a local model stuck, a provider that keeps the line open)
       used to leave the card spinning for ever, with nothing to press. Now it has a limit, and
       a Stop button on the card. */
    const ac = new AbortController();
    state.aborters.get(messageId)?.abort('stop');
    state.aborters.set(messageId, ac);
    const limit = setTimeout(() => ac.abort('timeout'), SCENE_LIMIT_MS);
    // (a swipe number that was not set yet and is now 0 is the same variant: the tavern fills it in lazily)
    const stillSame = () => getContext().chatId === chatId && getContext().chat[messageId] === msg && (msg.swipe_id ?? 0) === (swipeAt ?? 0) && state.inflight.get(messageId) === token;
    // nothing on screen yet: say that it is coming (a card being redone keeps its spinning button)
    if (!msg.extra?.rpg_info_box) renderInfoBox(messageId, null, true);
    syncMenuButtons();
    try {
        /* "Before the reply": the card was made from the user's message before this reply was
           written, and the bot answered from it. It becomes this reply's card as it is — no second
           request. If that run failed or was skipped, the card is made the usual way now. */
        const pre = takePreCard(messageId);
        let data;
        if (pre) data = pre;
        else {
            const n = Math.max(1, parseInt(s.scanCount) || 10);
            data = await buildCardData(sceneText(messageId, n), findPrevBoxes(messageId, s.statsCount), ac.signal, messageTime(msg), findPrevBoxes(messageId, 1)[0]);
        }
        if (!stillSame()) { console.log(`[RPG Scene Card] #${messageId} changed while its card was being written — that card is dropped (${whyDropped(chatId, messageId, msg, swipeAt, token)})`); settleBox(messageId, token); return; }
        state.inflight.delete(messageId); state.stoppedByHand.delete(messageId);
        if (!msg.extra) msg.extra = {};
        keepVersion(msg);
        msg.extra.rpg_info_box = data;
        saveChatDebounced();
        renderInfoBox(messageId, data);
        syncMenuButtons();
        updateContextInjection();
        syncWeather();
        // Lets RPG Map (and anyone else) follow the scene without polling. Only the
        // newest card counts: a regenerated old message must not drag the map back.
        if (messageId === latestBotIndex()) {
            try { window.dispatchEvent(new CustomEvent('rpg:scene-updated', { detail: { messageId, data } })); } catch (e) { /* old browser */ }
        }
    } catch (e) {
        console.error('[RPG Scene Card] failed:', e);
        if (!stillSame()) { settleBox(messageId, token, e); return; }
        // stopped, but not by Stop on this card (a second run, the tavern, another extension): not an error to show
        if (/SCENE_STOP/.test(String(e && e.message)) && !state.stoppedByHand.has(messageId)) { console.log(`[RPG Scene Card] #${messageId}: its run was stopped by something else`); settleBox(messageId, token); return; }
        state.inflight.delete(messageId);
        // a card that was there stays; the error is shown on a message that has none
        if (msg.extra?.rpg_info_box) { renderInfoBox(messageId, msg.extra.rpg_info_box); if (!/SCENE_STOP/.test(String(e.message))) window.toastr?.error?.(explainError(e.message), t('err')); }   // stopped by hand: the old card simply stays
        else renderInfoBox(messageId, e.message, false, true);
        syncMenuButtons();
    } finally {
        clearTimeout(limit);
        if (state.aborters.get(messageId) === ac) state.aborters.delete(messageId);
    }
}

/* ===================== "BEFORE THE REPLY" ===================== */
/* With "Make the card: before the reply" the card is made from the user's message and the scene
   before it, the moment a reply is asked for, and goes to the bot with that very request — so the
   reply is written knowing the date, the hour and the place. The tavern waits for it (it waits for
   every extension at this point); Stop in the tavern stops it too. When the reply arrives, it gets
   this card as it is: still one card request per reply. */
export function wantsPre() { return state.settings.enabled && state.settings.cardWhen === 'before'; }

/* kind: normal | swipe | regenerate. `typed` is the text still in the box (solo chats: the tavern
   adds the message to the chat only after this point). */
export async function makePreCard(kind, typed) {
    if (!wantsPre() || (!isReal() && !apiKey())) return;
    const s = state.settings;
    const ctx = getContext();
    const chat = ctx.chat || [];
    let last = chat.length - 1;
    // a swipe or a regenerate replaces the newest reply: the card is read from what came before it
    if ((kind === 'swipe' || kind === 'regenerate') && last >= 0 && chat[last] && !chat[last].is_user) last--;
    let after = last;
    const n = Math.max(1, parseInt(s.scanCount) || 10);
    let text = sceneText(last, typed ? n - 1 : n);
    if (typed) {
        after = chat.length;   // the message about to be added
        text = (text ? text + '\n\n' : '') + `${ctx.name1 || 'User'}: ${typed}`;
    }
    if (!text.trim()) return;
    state.preRun?.ac.abort('stop');
    const ac = new AbortController();
    const run = { ac };
    state.preRun = run;
    const chatId = ctx.chatId;
    const limit = setTimeout(() => ac.abort('timeout'), PRE_LIMIT_MS);
    const note = window.toastr?.info?.(t('preWait'), '', { timeOut: 0, extendedTimeOut: 0, tapToDismiss: false });
    try {
        const data = await buildCardData(text, findPrevBoxes(last + 1, s.statsCount), ac.signal, 0, findPrevBoxes(last + 1, 1)[0]);
        if (state.preRun !== run || getContext().chatId !== chatId || !data || typeof data !== 'object') return;
        state.preCard = { chatId, after, at: Date.now(), data };
        updateContextInjection();
    } catch (e) {
        // the reply goes ahead with the newest card as before; its own card is made after it
        if (!/SCENE_STOP/.test(String(e && e.message))) console.warn('[RPG Scene Card] before the reply: not made —', e);
    } finally {
        clearTimeout(limit);
        if (state.preRun === run) state.preRun = null;
        try { if (note) window.toastr.clear(note); } catch (e) { /* gone */ }
    }
}
