/**
 * Siegelings TCG — Loading Gate (Versus screen)
 *
 * Runs between "Start Match" and the first rendered game state. Builds its
 * DOM once on demand; the only integration point is window.SieglingsLoadingGate.
 *
 * Public API:
 *   show(opts) — opts: { player, opponent, minDurationMs }
 *     each side: { name, element, trainerName, tier, passive, active,
 *                  art, artChain[], artMode, cardTemplate, artStyle, mystery }
 *     A second show() while visible updates the sides in place: a side whose
 *     knight did not change keeps its live <img>, so nothing re-downloads.
 *   hide()       — fades out once the minimum time has passed and the
 *                  opponent's card has been revealed (or a short cap expires).
 *   setProgress(0..1)
 *   isVisible()
 *
 * Phone first: opponent on top, the clash line through the middle, you below.
 * The opponent's card starts face down and flips over only once its art has
 * actually decoded, so the reveal never shows an empty frame.
 */
(function () {
    'use strict';

    const ELEMENT_COLOR = {
        FIRE: '#ff6b35', WATER: '#3d8bff', ICE: '#7fdcff', EARTH: '#c08a4a', WIND: '#6fe3b4',
        ELECTRIC: '#ffd23f', STORM: '#ffd23f', METAL: '#b8c4d6', MECH: '#b8c4d6', POISON: '#b46cff',
        SHADOW: '#9b6bff', PSYCHIC: '#ff6bd6', LIGHT: '#ffe9a8', UNDEAD: '#7ad6a0', LOVE: '#ff7aa8',
        NEUTRAL: '#8fb3ff'
    };
    const ELEMENT_GLYPH = {
        FIRE: '🔥', WATER: '💧', ICE: '❄️', EARTH: '⛰️', WIND: '🌪️', ELECTRIC: '⚡', STORM: '⚡',
        METAL: '⚙️', MECH: '⚙️', POISON: '☠️', SHADOW: '🌑', PSYCHIC: '🔮', LIGHT: '✨',
        UNDEAD: '💀', LOVE: '💗', NEUTRAL: '◆'
    };
    const FALLBACK_HINTS = [
        { kind: 'Hint', text: 'Two adjacent Siegelings whose notches point at each other form a link, and links pay for your spells.' },
        { kind: 'Hint', text: 'Element advantage changes everything.' },
        { kind: 'Lore', text: 'A SiegeKnight never retreats from the arena.' }
    ];
    // How long hide() will wait for the opponent's art before fading anyway,
    // and how long a fresh reveal stays on screen so the player can read it.
    const REVEAL_WAIT_CAP_MS = 1600;
    const REVEAL_HOLD_MS = 900;

    let root = null;
    let sides = {};
    let progressFill = null;
    let hintKindEl = null;
    let hintTextEl = null;
    let hintTimer = null;
    let progressTimer = null;
    let showStartedAt = 0;
    let minDurationMs = 1800;
    let visible = false;
    let pendingHide = null;
    let hideRequested = false;

    const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const elKey = (e) => { const k = String(e || 'NEUTRAL').toUpperCase(); return ELEMENT_COLOR[k] ? k : 'NEUTRAL'; };
    const titleCase = (s) => String(s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

    function hints() {
        const shared = window.SiegelingsLoadingArt && window.SiegelingsLoadingArt.hints ? window.SiegelingsLoadingArt.hints() : null;
        return shared && shared.length ? shared : FALLBACK_HINTS;
    }

    function sideMarkup(which) {
        const label = which === 'opponent' ? 'Opponent' : 'You';
        return `
            <section class="vg-side vg-${which}" data-side="${which}">
                <div class="vg-card" aria-hidden="true">
                    <div class="vg-card-inner">
                        <div class="vg-face vg-back"><img src="/img/siegelings-icon-256.webp" alt="" draggable="false"><span>?</span></div>
                        <div class="vg-face vg-front"></div>
                    </div>
                </div>
                <div class="vg-info">
                    <span class="vg-kicker">${label}</span>
                    <span class="vg-player-name"></span>
                    <span class="vg-knight-name"></span>
                    <span class="vg-meta"><span class="vg-element"></span><span class="vg-tier"></span></span>
                    <div class="vg-abilities"></div>
                </div>
            </section>`;
    }

    function buildRoot() {
        if (root) return root;
        root = document.createElement('div');
        root.className = 'vg-gate sgl-loading-gate';
        root.setAttribute('role', 'status');
        root.setAttribute('aria-live', 'polite');
        root.innerHTML = `
            <div class="vg-bg" aria-hidden="true"><i class="vg-half vg-half-top"></i><i class="vg-half vg-half-bottom"></i></div>
            <header class="vg-brand"><img src="/img/siegelings-icon-256.webp" alt="" draggable="false"><span>Siegelings</span></header>
            ${sideMarkup('opponent')}
            <div class="vg-clash" aria-hidden="true"><i class="vg-clash-line"></i><span class="vg-vs">VS</span></div>
            ${sideMarkup('player')}
            <footer class="vg-foot">
                <div class="vg-progress" aria-hidden="true"><i class="vg-progress-fill"></i></div>
                <p class="vg-hint"><b class="vg-hint-kind"></b><span class="vg-hint-text"></span></p>
            </footer>`;
        document.body.appendChild(root);
        ['opponent', 'player'].forEach((w) => {
            const el = root.querySelector(`.vg-${w}`);
            sides[w] = { el, key: '', revealed: false, revealedAt: 0, loadToken: 0 };
        });
        progressFill = root.querySelector('.vg-progress-fill');
        hintKindEl = root.querySelector('.vg-hint-kind');
        hintTextEl = root.querySelector('.vg-hint-text');
        return root;
    }

    // The front face: FULL_CARD art is a finished card face; OVERLAY art is the
    // illustration alone, inset into the shared template's window (same
    // geometry as .knight-overlay-art-window in style.css).
    function frontMarkup(info, src) {
        const el = elKey(info.element);
        if (!src) {
            return `<div class="vg-sigil">${ELEMENT_GLYPH[el]}</div>`;
        }
        const fallback = (info.artChain || []).filter((u) => u && u !== src).join(' ');
        const img = `<img class="vg-art" src="${esc(src)}" alt="" draggable="false" decoding="async"`
            + (fallback ? ` data-img-fallback="${esc(fallback)}"` : '')
            + (info.artStyle ? ` style="${esc(info.artStyle)}"` : '') + '>';
        if (String(info.artMode || '').toUpperCase() === 'OVERLAY') {
            const tpl = String(info.cardTemplate || '').toUpperCase() === 'CORNER_CREST' ? ' is-corner-crest' : '';
            return `<div class="vg-overlay${tpl}"><div class="vg-window">${img}</div><i class="vg-template"></i></div>`;
        }
        return img;
    }

    // Walks the thumbnail → mirror → original chain in an offscreen Image, so
    // the visible card only ever receives a URL that has already decoded.
    function loadArt(chain, onDone) {
        const urls = (chain || []).filter(Boolean);
        let i = 0;
        const tryNext = () => {
            if (i >= urls.length) { onDone(''); return; }
            const url = urls[i++];
            const probe = new Image();
            probe.decoding = 'async';
            probe.onload = () => {
                const ready = probe.decode ? probe.decode().catch(() => {}) : Promise.resolve();
                ready.then(() => onDone(url));
            };
            probe.onerror = tryNext;
            probe.src = url;
        };
        tryNext();
    }

    function abilitiesMarkup(info) {
        const row = (label, text) => (text
            ? `<div class="vg-ability"><b>${label}</b><span>${esc(text)}</span></div>` : '');
        return row('Passive', info.passive) + row('Active', info.active);
    }

    function setSide(which, info) {
        const side = sides[which];
        const data = info || {};
        const chain = (data.artChain && data.artChain.length) ? data.artChain : (data.art ? [data.art] : []);
        const key = JSON.stringify([data.mystery, data.name, data.trainerName, chain[0] || '', data.element, data.passive, data.active, data.tier]);
        if (side.key === key) return;
        side.key = key;
        const el = elKey(data.element);
        const node = side.el;
        node.style.setProperty('--vg-color', ELEMENT_COLOR[el]);
        root.style.setProperty(which === 'opponent' ? '--vg-top' : '--vg-bottom', ELEMENT_COLOR[el]);
        node.classList.toggle('is-mystery', !!data.mystery);
        node.querySelector('.vg-player-name').textContent = data.name || (which === 'opponent' ? 'Opponent' : 'Player');
        node.querySelector('.vg-knight-name').textContent = data.mystery ? 'Choosing a rival…' : (data.trainerName || 'SiegeKnight');
        node.querySelector('.vg-element').textContent = data.mystery ? '' : `${ELEMENT_GLYPH[el]} ${titleCase(el)}`;
        node.querySelector('.vg-tier').textContent = data.mystery ? '' : (data.tier || '');
        node.querySelector('.vg-abilities').innerHTML = data.mystery ? '<i class="vg-skeleton"></i><i class="vg-skeleton is-short"></i>' : abilitiesMarkup(data);

        const token = ++side.loadToken;
        const reveal = (src) => {
            if (token !== side.loadToken) return; // a newer knight replaced this one
            node.querySelector('.vg-front').innerHTML = frontMarkup(data, src);
            const wasRevealed = side.revealed;
            side.revealed = true;
            side.revealedAt = performance.now();
            if (!wasRevealed) node.classList.add('is-revealed');
            if (hideRequested) scheduleHide();
        };
        if (data.mystery) {
            side.revealed = false;
            node.classList.remove('is-revealed');
            return;
        }
        if (!chain.length) { reveal(''); return; }
        loadArt(chain, reveal);
    }

    function rotateHints() {
        const list = hints();
        let idx = Math.floor(Math.random() * list.length);
        const paint = () => {
            const h = list[idx % list.length];
            hintKindEl.textContent = h.kind || 'Hint';
            hintTextEl.textContent = h.text || String(h);
        };
        paint();
        clearInterval(hintTimer);
        hintTimer = setInterval(() => {
            root.classList.add('is-hint-fading');
            setTimeout(() => { idx += 1; paint(); root.classList.remove('is-hint-fading'); }, 300);
        }, 5200);
    }

    function setProgress(frac) {
        if (!progressFill) return;
        const pct = Math.max(0, Math.min(1, Number(frac) || 0));
        progressFill.style.transform = `scaleX(${pct})`;
    }

    // Eases toward 90%; hide() fills the rest.
    function startProgress() {
        let pct = 0.06;
        setProgress(pct);
        clearInterval(progressTimer);
        progressTimer = setInterval(() => {
            if (pct >= 0.9) return;
            pct = Math.min(0.9, pct + (0.9 - pct) * 0.08 + Math.random() * 0.012);
            setProgress(pct);
        }, 240);
    }

    function show(opts = {}) {
        const wasVisible = visible;
        buildRoot();
        if (!wasVisible) {
            // A fresh match: forget the last one's cards so the opponent starts face down.
            Object.keys(sides).forEach((w) => {
                sides[w].key = ''; sides[w].revealed = false; sides[w].loadToken += 1;
                sides[w].el.classList.remove('is-revealed');
            });
            minDurationMs = Number.isFinite(opts.minDurationMs) ? opts.minDurationMs : 1800;
            showStartedAt = performance.now();
            hideRequested = false;
            rotateHints();
            startProgress();
        }
        const opponent = opts.opponent || { name: 'Opponent', mystery: true };
        // The placeholder opponent shown before the server picks one stays face down.
        if (!opponent.art && !opponent.artChain && /mystery/i.test(opponent.trainerName || '')) opponent.mystery = true;
        setSide('player', opts.player || { name: 'Player' });
        setSide('opponent', opponent);
        root.classList.toggle('is-reduced', reducedMotion());
        root.classList.add('visible');
        visible = true;
        if (pendingHide) { clearTimeout(pendingHide); pendingHide = null; }
        if (hideRequested) scheduleHide();
    }

    function finish() {
        pendingHide = null;
        clearInterval(progressTimer); progressTimer = null;
        clearInterval(hintTimer); hintTimer = null;
        setProgress(1);
        setTimeout(() => {
            visible = false;
            hideRequested = false;
            // The arena ripples in from the centre as the gate clears
            // (page-transitions.js); without it, the gate's own fade.
            const drop = () => {
                if (visible) return;
                root.style.transition = 'none';
                root.classList.remove('visible');
                void root.offsetWidth;
                root.style.transition = '';
            };
            if (!(window.SgTransition && window.SgTransition.splashOut(root, drop))) {
                root.classList.remove('visible');
            }
        }, 220);
    }

    // Fade once (a) the minimum time is up and (b) the opponent is face up and
    // has been for a moment — or the reveal wait cap ran out (slow art never
    // holds the match hostage).
    function scheduleHide() {
        if (!visible) return;
        if (pendingHide) clearTimeout(pendingHide);
        const now = performance.now();
        const opp = sides.opponent;
        const minLeft = Math.max(0, minDurationMs - (now - showStartedAt));
        let revealLeft;
        if (opp.el.classList.contains('is-mystery')) revealLeft = 0; // no opponent to wait for (start failed)
        else if (opp.revealed) revealLeft = Math.max(0, REVEAL_HOLD_MS - (now - opp.revealedAt));
        else revealLeft = Math.max(0, REVEAL_WAIT_CAP_MS - (now - hideRequestedAt));
        const wait = Math.max(minLeft, revealLeft);
        pendingHide = setTimeout(finish, wait);
    }

    let hideRequestedAt = 0;
    function hide() {
        if (!root || !visible) return;
        if (!hideRequested) { hideRequested = true; hideRequestedAt = performance.now(); }
        scheduleHide();
    }

    function isVisible() { return visible; }

    window.SieglingsLoadingGate = { show, hide, setProgress, isVisible };
})();
