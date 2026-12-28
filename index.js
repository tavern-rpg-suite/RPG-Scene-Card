import { getContext } from '../../../extensions.js';
import { eventSource, event_types } from '../../../../script.js';
import { state, loadSettings, isReal, resetChatRuntime } from './core/state.js';
import { latestBotIndex } from './core/utils.js';
import { realWeatherLine } from './core/api.js';
import { syncWeather, realInjectionText, updateContextInjection, installBridge } from './core/bridge.js';
import { setCardActions, removeBox, renderInfoBox, syncMenuButtons, tidySoon, rerenderAll } from './ui/renderer.js';
import { stopCard, processMessage, wantsPre, makePreCard } from './features/processor.js';
import { setupUI, refreshHolidaysUI } from './ui/settings.js';
import './suite-core.js';   // the suite's shared core: one seal for the floating buttons, the request queue, one "when and where"

installBridge();
setCardActions({ processMessage, stopCard });

/* ===================== INIT ===================== */
jQuery(() => {
    try {
        loadSettings();
        setupUI();
        updateContextInjection();

        eventSource.on(event_types.CHAT_CHANGED, () => {
            resetChatRuntime();
            rerenderAll();
            updateContextInjection();
            syncWeather();
            syncMenuButtons();
            refreshHolidaysUI();
        });
        // Real mode: the time (and, when due, the weather) is refreshed right before
        // every reply is generated, so he never answers with a stale clock. The tavern
        // waits for this; the weather request gives up after a few seconds.
        if (event_types.GENERATION_STARTED) eventSource.on(event_types.GENERATION_STARTED, async () => {
            if (!state.settings.enabled || !isReal()) return;
            try { await Promise.race([realWeatherLine(true), new Promise(r => setTimeout(r, 4000))]); } catch (e) { }
            updateContextInjection();
        });
        // "Before the reply": a solo chat is read here (with the line still in the box); a group
        // only once its user line is in and a member is about to answer
        if (event_types.GENERATION_STARTED) eventSource.on(event_types.GENERATION_STARTED, async (type, params, dryRun) => {
            if (!wantsPre() || dryRun) return;
            const kind = type === 'swipe' || type === 'regenerate' ? type : (type === 'normal' || type === undefined ? 'normal' : '');
            // a group: only remember what was asked — a quiet or continue run gets no card
            if (getContext().groupId) { state.groupKind = kind && !(params && params.quiet_prompt) ? kind : ''; return; }
            if (!kind || (params && (params.automatic_trigger || params.quiet_prompt))) return;
            const typed = kind === 'normal' ? String($('#send_textarea').val() || '').trim() : '';
            if (typed.startsWith('/')) return;              // a slash command, not a message
            await makePreCard(kind, typed);
        });
        if (event_types.GROUP_MEMBER_DRAFTED) eventSource.on(event_types.GROUP_MEMBER_DRAFTED, async () => {
            if (!wantsPre() || !getContext().groupId) return;
            const kind = state.groupKind;
            if (!kind) return;
            if (kind !== 'normal') state.groupKind = 'normal';   // only the first member replaces a swiped reply
            await makePreCard(kind, '');
        });
        if (event_types.GENERATION_STOPPED) eventSource.on(event_types.GENERATION_STOPPED, () => { state.preRun?.ac.abort('stop'); state.swipedFresh.clear(); });
        // …and once a minute otherwise, so the injection and the light never lag.
        setInterval(() => {
            if (!state.settings.enabled || !isReal()) return;
            realWeatherLine(true).then(() => { updateContextInjection(); syncWeather(); if ($('#rpgib-real-preview').is(':visible')) $('#rpgib-real-preview').text(realInjectionText()); }).catch(() => { });
        }, 60 * 1000);
        syncWeather();
        const reRender = (messageId) => {
            const s = state.settings;
            if (!s.enabled) return;
            const msg = getContext().chat[messageId];
            if (!(msg && !msg.is_user && !msg.is_system)) return;
            if (s.onlyLast && messageId !== latestBotIndex()) { removeBox(messageId); return; }
            if (msg.extra?.rpg_info_box) renderInfoBox(messageId, msg.extra.rpg_info_box);
            syncWeather();
        };
        eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, reRender);
        eventSource.on(event_types.MESSAGE_EDITED, reRender);
        if (event_types.MESSAGE_UPDATED) eventSource.on(event_types.MESSAGE_UPDATED, reRender);

        eventSource.on(event_types.MESSAGE_RECEIVED, (messageId, type) => {
            const msg = getContext().chat[messageId];
            // a fresh variant of a swipe is read anew; anything else keeps a card it already has
            state.swipedFresh.delete(messageId);
            if (msg && !msg.is_user && !msg.is_system) setTimeout(() => processMessage(messageId, type === 'swipe'), 50);
        });
        /* SillyTavern announces a swipe BEFORE it writes a new variant: the text then is
           still empty or the old one. A new variant is left to MESSAGE_RECEIVED, once it
           is written. A variant that exists keeps its own card (SillyTavern stores it with
           the variant) — read again only if it never had one. */
        eventSource.on(event_types.MESSAGE_SWIPED, (messageId) => {
            const msg = getContext().chat[messageId];
            if (!msg || msg.is_user || msg.is_system) return;
            state.aborters.get(messageId)?.abort('stop');
            state.inflight.delete(messageId);                       // an answer for the variant left behind is not wanted
            const fresh = Array.isArray(msg.swipes) && Number(msg.swipe_id) >= msg.swipes.length;
            if (fresh) {
                state.swipedFresh.add(messageId);
                // the card still in the message is the previous variant's (kept with it already)
                if (msg.extra && msg.extra.rpg_info_box) delete msg.extra.rpg_info_box;
                if (msg.extra && msg.extra.rpg_info_box_versions) delete msg.extra.rpg_info_box_versions;
                removeBox(messageId);
                updateContextInjection();   // the left-behind variant's card must not go with the request for the new one
                syncWeather();
                tidySoon();
                return;
            }
            setTimeout(() => processMessage(messageId, false), 50);
        });
        // a deleted reply takes its card out of what the model is told
        if (event_types.MESSAGE_DELETED) eventSource.on(event_types.MESSAGE_DELETED, () => { updateContextInjection(); syncWeather(); });
        $(document).on('click', '.rpgib-mes-btn', function (e) {
            e.stopPropagation();
            const id = Number($(this).closest('.mes').attr('mesid'));
            if (Number.isFinite(id)) processMessage(id, true);
        });
        ['GENERATION_ENDED', 'GENERATION_STOPPED', 'MESSAGE_DELETED', 'MORE_MESSAGES_LOADED', 'CHARACTER_MESSAGE_RENDERED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED', 'CHAT_CHANGED']
            .forEach(k => { if (event_types[k]) eventSource.on(event_types[k], tidySoon); });
        /* …and when SillyTavern redraws messages with no event at all (a failed swipe going
           back, a chat redisplayed): whole message rows replaced under #chat. Only the rows
           themselves are watched, not what is inside them, so the card's own drawing never
           sets this off. */
        const chatEl = document.getElementById('chat');
        if (chatEl && typeof MutationObserver === 'function') {
            new MutationObserver(list => { if (state.settings.enabled && list.some(r => r.addedNodes.length)) tidySoon(); }).observe(chatEl, { childList: true });
        }
    } catch (e) { console.error('[RPG Scene Card] Fatal init error:', e); }
});
