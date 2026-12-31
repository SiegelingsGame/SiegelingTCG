/**
 * Landing page — Siege mechanic demos: the Advantage token walking the Speed
 * order, and travel on a branching map. They are self-contained teaching toys;
 * the rules they mirror are server-side (SiegeAdvantage.java) and the numbers
 * are copied from there.
 */
(function () {
    'use strict';

    const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, reducedMotion() ? Math.min(ms, 120) : ms));

    function bindTabs(root, onSelect) {
        // The root's first tablist is its own; nested demos carry their own lists.
        const tabs = Array.from(root.querySelector('[role="tablist"]').querySelectorAll('[role="tab"]'));
        function select(tab) {
            tabs.forEach((t) => {
                const on = t === tab;
                t.setAttribute('aria-selected', String(on));
                t.tabIndex = on ? 0 : -1;
                document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
            });
            if (onSelect) onSelect(tab);
        }
        tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => select(tab));
            tab.addEventListener('keydown', (event) => {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
                select(next);
                next.focus();
            });
        });
        return select;
    }

    function popText(host, text, kind) {
        if (!host) return;
        const pop = document.createElement('span');
        pop.className = 'sg-pop' + (kind ? ' is-' + kind : '');
        pop.textContent = text;
        host.appendChild(pop);
        window.setTimeout(() => pop.remove(), 1300);
    }

    // ── Siege: Advantage ────────────────────────────────────────────────
    // Speeds are illustrative; the order rule (fastest first, both sides in one
    // queue) and the riders are SiegeAdvantage's.
    const SIEGE_UNITS = {
        draco:   { name: 'Draco',   element: 'fire',  speed: 5, side: 'ally' },
        frostag: { name: 'Frostag', element: 'ice',   speed: 4, side: 'foe', move: 'Antler Rime', rider: 'Deep Chill', riderText: 'Slows its target', status: 'Slow' },
        cacty:   { name: 'Cacty',   element: 'earth', speed: 3, side: 'ally' },
        breezee: { name: 'Breezee', element: 'wind',  speed: 2, side: 'foe', move: 'Gale Peck', rider: 'Headwind', riderText: 'Shocks its target', status: 'Shock' }
    };
    const SIEGE_CARDS = [
        { id: 'ember', owner: 'draco', name: 'Ember Snap', element: 'fire', base: 'Deal 4 damage to an enemy.', rider: 'Sear', riderText: '+2 damage', target: 'frostag' },
        { id: 'thorn', owner: 'cacty', name: 'Thorn Guard', element: 'earth', base: 'Grant 4 Shield to an ally.', rider: 'Fortify', riderText: '+4 Shield', target: 'draco' }
    ];

    function spriteMarkup(id) {
        const sheet = window.SiegeSprites?.forCard(id);
        if (!sheet) return '<span class="sg-sprite is-missing"></span>';
        const frames = sheet.frames.idle;
        // Size from the sheet's own fit so every body renders at the same height.
        return `<span class="sg-sprite" style="--frames:${frames};--cell-ratio:${sheet.w / sheet.h};--fit:${sheet.fit};--base:${sheet.base}">` +
            `<img src="${esc(sheet.dir)}idle.webp" alt="" loading="lazy" decoding="async"></span>`;
    }

    function bindSiegeAdvantage(panel) {
        const order = Object.keys(SIEGE_UNITS).sort((a, b) => SIEGE_UNITS[b].speed - SIEGE_UNITS[a].speed);
        const state = { holder: 0, cycle: 1, played: new Set(), busy: false };

        const unitMarkup = (id) => {
            const u = SIEGE_UNITS[id];
            return `<div class="sg-unit is-${u.side}" data-unit="${id}" style="--el:var(--element-${u.element})">
                <span class="sg-token" aria-hidden="true">◆</span>
                ${spriteMarkup(id)}
                <span class="sg-unit-name">${esc(u.name)} <small>SPD ${u.speed}</small></span>
            </div>`;
        };

        panel.innerHTML = `
            <div class="sg-queue" aria-label="Speed order">
                <span class="sg-queue-label">Speed order</span>
                <ol class="sg-queue-list"></ol>
                <span class="sg-cycle"></span>
            </div>
            <div class="sg-arena">
                <div class="sg-side is-ally" aria-label="Your warband">${order.filter((id) => SIEGE_UNITS[id].side === 'ally').map(unitMarkup).join('')}</div>
                <span class="sg-versus" aria-hidden="true">VS</span>
                <div class="sg-side is-foe" aria-label="Enemies">${order.filter((id) => SIEGE_UNITS[id].side === 'foe').map(unitMarkup).join('')}</div>
            </div>
            <div class="placement-feedback sg-feedback" role="status" aria-live="polite"></div>
            <div class="sg-hand" aria-label="Your hand"></div>
            <div class="mode-demo-actions"><button class="mode-demo-btn is-primary" type="button" data-sg-end>End turn <b aria-hidden="true">›</b></button></div>`;

        const queue = panel.querySelector('.sg-queue-list');
        const cycle = panel.querySelector('.sg-cycle');
        const feedback = panel.querySelector('.sg-feedback');
        const hand = panel.querySelector('.sg-hand');
        const endBtn = panel.querySelector('[data-sg-end]');
        const holderId = () => order[state.holder];
        const unitEl = (id) => panel.querySelector(`[data-unit="${id}"]`);

        function render() {
            const holder = holderId();
            queue.innerHTML = order.map((id) => {
                const u = SIEGE_UNITS[id];
                const on = id === holder;
                return `<li class="sg-chip is-${u.side}${on ? ' is-holder' : ''}" style="--el:var(--element-${u.element})"${on ? ' aria-current="true"' : ''}>${on ? '<b aria-hidden="true">◆</b>' : ''}${esc(u.name)}<small>${u.speed}</small></li>`;
            }).join('');
            cycle.textContent = `Cycle ${state.cycle}`;
            panel.querySelectorAll('.sg-unit').forEach((el) => el.classList.toggle('is-holder', el.dataset.unit === holder));
            hand.innerHTML = SIEGE_CARDS.map((card) => {
                const owner = SIEGE_UNITS[card.owner];
                const ready = card.owner === holder;
                const played = state.played.has(card.id);
                return `<button class="sg-card${ready ? ' is-ready' : ''}" type="button" data-sg-card="${card.id}" style="--el:var(--element-${card.element})"${played || state.busy ? ' disabled' : ''}>
                    <span class="sg-card-owner">${esc(owner.name)}</span>
                    <strong>${esc(card.name)}</strong>
                    <small>${esc(card.base)}</small>
                    <span class="sg-card-rider">◆ ${esc(card.rider)}: ${esc(card.riderText)}</span>
                    <span class="sg-card-state">${played ? 'Played' : ready ? '◆ Advantage ready' : 'No token: base effect only'}</span>
                </button>`;
            }).join('');
            endBtn.disabled = state.busy;
        }

        function advance() {
            state.holder += 1;
            if (state.holder >= order.length) {
                state.holder = 0;
                state.cycle += 1;
            }
        }

        function yourTurnText() {
            const holder = SIEGE_UNITS[holderId()];
            return holder.side === 'ally'
                ? `<strong>Your turn.</strong> ${esc(holder.name)} holds ◆ Advantage, so ${esc(holder.name)}'s card gains its rider.`
                : `<strong>Your turn.</strong> ${esc(holder.name)} holds the token, so your cards play at base strength.`;
        }

        hand.addEventListener('click', (event) => {
            const button = event.target.closest('[data-sg-card]');
            if (!button || state.busy) return;
            const card = SIEGE_CARDS.find((c) => c.id === button.dataset.sgCard);
            const owner = SIEGE_UNITS[card.owner];
            const fires = card.owner === holderId();
            state.played.add(card.id);
            const target = unitEl(card.target);
            if (card.id === 'ember') popText(target, fires ? '−6' : '−4', 'damage');
            else popText(target, fires ? '+8 🛡' : '+4 🛡', 'shield');
            feedback.innerHTML = fires
                ? `<strong>${esc(card.rider)} fires!</strong> ${esc(owner.name)} holds ◆, so ${esc(card.name)} adds ${esc(card.riderText)}.`
                : `<strong>${esc(card.name)}: base effect.</strong> ${esc(owner.name)} doesn't hold ◆, so ${esc(card.rider)} stays quiet.`;
            render();
        });

        // The token only passes once its holder's team has had its turn
        // (SiegeAdvantage.advanceAfterTeamTurn), so a foe holding it acts with
        // its rider before it moves on.
        endBtn.addEventListener('click', async () => {
            if (state.busy) return;
            state.busy = true;
            if (SIEGE_UNITS[holderId()].side === 'ally') advance();
            render();
            const holder = SIEGE_UNITS[holderId()];
            if (holder.side === 'foe') {
                const victim = unitEl('draco');
                feedback.innerHTML = `<strong>Enemy turn.</strong> ${esc(holder.name)} took ◆: ${esc(holder.move)} gains ${esc(holder.rider)} and ${esc(holder.riderText.toLowerCase())}.`;
                await wait(450);
                popText(victim, holder.status, 'status');
                await wait(1100);
                advance();
            } else {
                feedback.innerHTML = '<strong>Enemy turn.</strong> No foe holds ◆, so their strikes land plain.';
                await wait(1000);
            }
            state.played.clear();
            state.busy = false;
            feedback.innerHTML = yourTurnText();
            render();
        });

        feedback.innerHTML = yourTurnText();
        render();
    }

    // ── Siege: map ──────────────────────────────────────────────────────
    // Node copy is adventure.js's NODE_LEGEND; positions are in % of the map.
    const MAP_NODES = {
        camp:  { icon: '⚑', label: 'Camp', x: 50, y: 88, text: 'Your warband sets out. Only joined roads are open.' },
        fight: { icon: '⚔️', label: 'Skirmish', x: 26, y: 64, text: 'A standard fight. Win for XP, gold and a reward pick.' },
        event: { icon: '❔', label: 'Event', x: 74, y: 64, text: 'An encounter with a choice; outcomes vary.' },
        elite: { icon: '🔺', label: 'Elite', x: 14, y: 38, text: 'A harder fight with a richer reward, and real risk.' },
        rest:  { icon: '🏕️', label: 'Rest', x: 50, y: 38, text: 'Heal the warband, upgrade a card or shop the camp stock.' },
        cache: { icon: '💎', label: 'Cache', x: 86, y: 38, text: 'Dig for loot. Digging deeper pays more and wakes trouble.' },
        boss:  { icon: '👑', label: 'Siegelord', x: 50, y: 12, text: 'The stage boss. Clearing it ends the stage.' }
    };
    const MAP_EDGES = [['camp', 'fight'], ['camp', 'event'], ['fight', 'elite'], ['fight', 'rest'], ['event', 'rest'], ['event', 'cache'], ['elite', 'boss'], ['rest', 'boss'], ['cache', 'boss']];

    function bindSiegeMap(panel) {
        const state = { at: 'camp', path: ['camp'] };
        const reachable = () => MAP_EDGES.filter(([a]) => a === state.at).map(([, b]) => b);

        panel.innerHTML = `
            <div class="sm-map" aria-label="Expedition map">
                <svg class="sm-roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
                <div class="sm-nodes"></div>
            </div>
            <div class="placement-feedback sm-feedback" role="status" aria-live="polite"></div>
            <div class="sm-key" aria-hidden="true"><span class="is-current">You are here</span><span class="is-open">Open road</span><span class="is-locked">No road from here</span></div>
            <div class="mode-demo-actions"><button class="mode-demo-btn" type="button" data-sm-reset hidden>New expedition</button></div>`;

        const roads = panel.querySelector('.sm-roads');
        const nodes = panel.querySelector('.sm-nodes');
        const feedback = panel.querySelector('.sm-feedback');
        const reset = panel.querySelector('[data-sm-reset]');

        function render() {
            const open = reachable();
            const travelled = (a, b) => state.path.some((id, i) => id === a && state.path[i + 1] === b);
            roads.innerHTML = MAP_EDGES.map(([a, b]) => {
                const cls = travelled(a, b) ? 'is-travelled' : a === state.at ? 'is-open' : '';
                return `<line class="${cls}" x1="${MAP_NODES[a].x}" y1="${MAP_NODES[a].y}" x2="${MAP_NODES[b].x}" y2="${MAP_NODES[b].y}" vector-effect="non-scaling-stroke"/>`;
            }).join('');
            nodes.innerHTML = Object.keys(MAP_NODES).map((id) => {
                const n = MAP_NODES[id];
                const status = id === state.at ? 'current' : open.includes(id) ? 'open' : state.path.includes(id) ? 'cleared' : 'locked';
                const label = status === 'open' ? `Travel to ${n.label}` : status === 'current' ? `${n.label}, you are here` : `${n.label}, ${status === 'cleared' ? 'cleared' : 'not connected'}`;
                return `<button class="sm-node is-${status}${id === 'boss' ? ' is-boss' : ''}" type="button" data-sm-node="${id}" style="left:${n.x}%;top:${n.y}%" aria-label="${esc(label)}">
                    <span class="sm-node-icon" aria-hidden="true">${status === 'cleared' ? '✓' : n.icon}</span>
                    <span class="sm-node-label" aria-hidden="true">${esc(n.label)}</span>
                </button>`;
            }).join('');
            reset.hidden = state.at === 'camp';
        }

        nodes.addEventListener('click', (event) => {
            const button = event.target.closest('[data-sm-node]');
            if (!button) return;
            const id = button.dataset.smNode;
            const n = MAP_NODES[id];
            if (id === state.at) {
                feedback.innerHTML = `<strong>${esc(n.label)}.</strong> ${esc(n.text)}`;
                return;
            }
            if (!reachable().includes(id)) {
                feedback.innerHTML = state.path.includes(id)
                    ? `<strong>Already cleared.</strong> The march only goes forward.`
                    : `<strong>No road there.</strong> Pick a pulsing node joined to ${esc(MAP_NODES[state.at].label)}.`;
                return;
            }
            state.at = id;
            state.path.push(id);
            feedback.innerHTML = id === 'boss'
                ? `<strong>Siegelord ahead!</strong> ${esc(n.text)} Every road on this map led here.`
                : `<strong>${esc(n.label)}.</strong> ${esc(n.text)}`;
            render();
        });
        reset.addEventListener('click', () => {
            state.at = 'camp';
            state.path = ['camp'];
            feedback.innerHTML = `<strong>Camp.</strong> ${esc(MAP_NODES.camp.text)} Tap a pulsing node.`;
            render();
        });

        feedback.innerHTML = `<strong>Camp.</strong> ${esc(MAP_NODES.camp.text)} Tap a pulsing node.`;
        render();
    }

    // The mode pane: Battle / Siege pages. The pane's backdrop follows
    // the mode, and #arena or #siege links open straight onto that page.
    function bindModePane() {
        const pane = document.getElementById('modes');
        if (!pane) return;
        const select = bindTabs(pane, (tab) => { pane.dataset.mode = tab.dataset.mode; });
        const fromHash = () => {
            const mode = String(window.location.hash || '').replace('#', '');
            const tab = pane.querySelector(`.modes-switch [data-mode="${mode}"]`);
            if (!tab) return;
            select(tab);
            pane.scrollIntoView({ block: 'start' });
        };
        window.addEventListener('hashchange', fromHash);
        fromHash();
    }

    function init() {
        bindModePane();
        const siege = document.getElementById('siegeDemo');
        if (siege) {
            bindTabs(siege);
            bindSiegeAdvantage(document.getElementById('siegePanelAdvantage'));
            bindSiegeMap(document.getElementById('siegePanelMap'));
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
