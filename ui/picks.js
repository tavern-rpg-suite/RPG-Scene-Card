/* ============================================================
   RPG Scene Card — custom rounded dropdowns matching the
   SillyTavern settings drawer. Keeps native <select> elements
   intact so existing listeners and state stay in sync.
   ============================================================ */

let openPop = null;
let openBtn = null;
let openAt = 0;
let globalBound = false;

export function closeOpenPick() {
    if (openPop) { openPop.remove(); openPop = null; }
    if (openBtn) {
        openBtn.setAttribute('aria-expanded', 'false');
        openBtn.classList.remove('open');
        openBtn = null;
    }
}

function bindGlobalListeners() {
    if (globalBound) return;
    globalBound = true;
    document.addEventListener('pointerdown', e => {
        if (!openPop) return;
        if (openPop.contains(e.target) || (openBtn && openBtn.contains(e.target))) return;
        closeOpenPick();
    }, true);
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && openPop) {
            e.stopPropagation();
            e.preventDefault();
            const btn = openBtn;
            closeOpenPick();
            btn?.focus();
        }
    }, true);
    window.addEventListener('resize', closeOpenPick, { passive: true });
    document.addEventListener('scroll', e => {
        if (!openPop || openPop.contains(e.target)) return;
        const t = e.target;
        const affectsBtn = t === document || t === document.documentElement || (openBtn && t instanceof Node && t.contains(openBtn));
        if (!affectsBtn) return;
        if (performance.now() - openAt < 180) {
            if (openBtn) positionPop(openPop, openBtn);
            return;
        }
        closeOpenPick();
    }, true);
}

/* Dark text means a light theme: the solid base under the list and its button follows it. */
function solidBase(el) {
    const rgb = (getComputedStyle(el).color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const darkText = rgb.length === 3 && (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 < 128;
    el.style.setProperty('--rpgib-pick-base', darkText ? '#f4f5f8' : '#1c1f28');
}

function positionPop(pop, btn) {
    const r = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    pop.style.minWidth = `${Math.max(120, Math.round(r.width))}px`;
    pop.style.maxWidth = `${Math.max(200, Math.min(380, vw - 16))}px`;
    const pr = pop.getBoundingClientRect();
    let left = r.left;
    if (left + pr.width > vw - 8) left = Math.max(8, r.right - pr.width);
    if (left < 8) left = 8;
    let top = r.bottom + 5;
    if (top + pr.height > vh - 8 && r.top - pr.height - 5 >= 8) {
        top = r.top - pr.height - 5;
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(Math.max(8, top))}px`;
}

export function syncPick(sel) {
    if (!sel) return;
    const wrap = sel.closest('.rpgib-pick');
    if (!wrap) return;
    const btn = wrap.querySelector('.rpgib-pick-btn');
    const lbl = wrap.querySelector('.rpgib-pick-label');
    if (!btn || !lbl) return;
    solidBase(btn);
    const opt = sel.options[sel.selectedIndex] || sel.options[0];
    lbl.textContent = opt ? (opt.textContent || opt.value) : '—';
    btn.disabled = !!sel.disabled;
    wrap.classList.toggle('is-disabled', !!sel.disabled);
    const hide = !!sel.hidden || sel.style.display === 'none';
    wrap.hidden = hide;
    wrap.style.display = hide ? 'none' : '';
}

function openSelectPop(sel, btn) {
    if (sel.disabled) return;
    if (openBtn === btn) { closeOpenPick(); return; }
    closeOpenPick();
    const pop = document.createElement('div');
    pop.className = 'rpgib-pick-pop';
    pop.setAttribute('role', 'listbox');
    ['click', 'mousedown', 'pointerdown'].forEach(ev => pop.addEventListener(ev, e => e.stopPropagation()));

    const opts = [...sel.options];
    const buttons = opts.map((opt, idx) => {
        const ob = document.createElement('button');
        ob.type = 'button';
        ob.className = 'rpgib-pick-opt' + (opt.selected ? ' active' : '');
        ob.setAttribute('role', 'option');
        ob.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
        ob.textContent = opt.textContent || opt.value;
        ob.disabled = !!opt.disabled;
        ob.addEventListener('click', e => {
            e.stopPropagation();
            if (opt.disabled) return;
            sel.value = opt.value;
            syncPick(sel);
            closeOpenPick();
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            btn.focus();
        });
        ob.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                buttons[(idx + 1) % buttons.length]?.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
            } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                ob.click();
            }
        });
        pop.appendChild(ob);
        return ob;
    });

    document.body.appendChild(pop);
    solidBase(pop);
    solidBase(btn);
    positionPop(pop, btn);
    btn.setAttribute('aria-expanded', 'true');
    btn.classList.add('open');
    openPop = pop;
    openBtn = btn;
    openAt = performance.now();
    const active = pop.querySelector('.rpgib-pick-opt.active');
    if (active) {
        pop.scrollTop = Math.max(0, active.offsetTop - Math.round((pop.clientHeight - active.offsetHeight) / 2));
    }
}

export function enhanceSelects(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    bindGlobalListeners();
    root.querySelectorAll('select').forEach(sel => {
        if (sel.dataset.rpgibPick === '1' || sel.closest('.rpgib-pick')) {
            syncPick(sel);
            return;
        }
        sel.dataset.rpgibPick = '1';
        const wrap = document.createElement('span');
        wrap.className = 'rpgib-pick';
        if (sel.style.width === '100%' || sel.classList.contains('flex1')) wrap.classList.add('full');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rpgib-pick-btn';
        btn.setAttribute('aria-haspopup', 'listbox');
        btn.setAttribute('aria-expanded', 'false');
        const ariaLabel = sel.getAttribute('aria-label') || sel.getAttribute('title');
        if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
        if (sel.title) btn.title = sel.title;

        const lbl = document.createElement('span');
        lbl.className = 'rpgib-pick-label';
        const chev = document.createElement('i');
        chev.className = 'fa-solid fa-chevron-down rpgib-pick-chev';
        chev.setAttribute('aria-hidden', 'true');
        btn.append(lbl, chev);

        sel.parentNode.insertBefore(wrap, sel);
        wrap.appendChild(btn);
        wrap.appendChild(sel);
        sel.classList.add('rpgib-pick-native');
        sel.tabIndex = -1;

        btn.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            openSelectPop(sel, btn);
        });
        btn.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openSelectPop(sel, btn);
            }
        });
        sel.addEventListener('change', () => syncPick(sel));
        syncPick(sel);
    });
}
