/* Arena Table: the wide-desktop presentation of the Battle Table.
 *
 * game.js still owns every rule and every element. This file only decides,
 * on a landscape screen over 1200px, where those elements sit: the board
 * leans back like a table in the middle of the screen, the hand lies under
 * it, the card preview is a pop-up, and the space around the table is the
 * place the match is fought in. Looks live in css/arena-table.css.
 *
 * Kill switch: /play?table=0, or localStorage arenaTable = "off", falls back
 * to the older side-panel desk layout (body.arena-desk).
 */
(function () {
    'use strict';

    var STORE_KEY = 'arenaTable';
    var TILT_KEY = 'arenaTableTilt';
    var PHONE_KEY = 'arenaTablePhone';
    var VIEW_KEY = 'arenaTableView';
    var PREVIEW_KEY = 'arenaTablePreviewPos';
    // Long enough to travel from a card to the pop-up's move bar.
    var PREVIEW_LINGER = 700;
    // The board is laid out at this fixed size and then scaled, so card text
    // and notch geometry are identical on every screen.
    var DESK_FIELD = { w: 760, h: 1500, tilt: { all: 42, mine: 34, theirs: 30, top: 0 } };
    // A sideways phone has a third of the height, so its table is squatter:
    // the same grid on a mat that hugs it, leaned less to keep rows tappable.
    var PHONE_FIELD = { w: 400, h: 850, tilt: { all: 26, mine: 28, theirs: 22, top: 0 } };
    var VIEWS = ['mine', 'theirs', 'all', 'top', 'auto'];
    var FIELD_W = DESK_FIELD.w;
    var FIELD_H = DESK_FIELD.h;
    var TILT = DESK_FIELD.tilt;
    // Locations painted for each realm; anything else borrows the relic ruin.
    var PLACES = ['aurora', 'badlands', 'earth', 'electric', 'fire', 'ice', 'light', 'metal',
        'obsidian', 'poison', 'psychic', 'relic', 'shadow', 'undead', 'water', 'wind'];

    var scene = null;
    var camPanel = null;
    var previewBar = null;
    // Where the player put the pop-up, as fractions of the window; null = automatic.
    var previewPos = null;
    var view = 'auto';
    var tiltAdj = 0;
    var lastPlace = '';
    var lastFrame = '';
    var previewTimer = 0;
    var hitTimer = 0;

    function readStore(key) {
        try { return window.localStorage.getItem(key); } catch (e) { return null; }
    }
    function writeStore(key, value) {
        try { window.localStorage.setItem(key, value); } catch (e) { /* private mode */ }
    }

    function enabled() {
        if (/[?&]table=0(?:&|$)/.test(window.location.search)) return false;
        return readStore(STORE_KEY) !== 'off';
    }

    // The table is also what a sideways phone gets. Classic in the battle menu
    // (or /play?table=0 for one visit) goes back; the choice stays on the device.
    function phoneEnabled() {
        if (/[?&]table=0(?:&|$)/.test(window.location.search)) return false;
        return readStore(PHONE_KEY) !== 'off';
    }

    function setPhoneEnabled(on) {
        writeStore(PHONE_KEY, on ? 'on' : 'off');
        if (typeof updateResponsiveLayoutVars === 'function') updateResponsiveLayoutVars(true);
        if (typeof render === 'function' && state()) render();
    }

    function onPhone() {
        return document.body.classList.contains('arena-table-phone');
    }

    function active() {
        return document.body.classList.contains('arena-table');
    }

    function reducedMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function state() {
        return (typeof gameState !== 'undefined' && gameState) ? gameState : null;
    }

    /* ---------- the place ---------- */
    function ensureScene() {
        if (scene) return scene;
        scene = document.createElement('div');
        scene.className = 'arena-table-scene';
        scene.id = 'arenaTableScene';
        scene.setAttribute('aria-hidden', 'true');
        var html = '<div class="ats-art"></div><div class="ats-glow"></div>'
            + '<div class="ats-smoke ats-smoke-a"></div><div class="ats-smoke ats-smoke-b"></div>'
            + '<i class="ats-flier"></i><i class="ats-flier ats-flier-b"></i><i class="ats-flier ats-flier-c"></i>';
        // Motes stay at the sides so they never drift across card text.
        for (var i = 0; i < 40; i++) {
            var left = i % 2 ? (i * 13 + 3) % 28 : 72 + (i * 17 + 5) % 28;
            html += '<i class="ats-mote" style="left:' + left + '%;--ats-drift:' + ((i * 29) % 90 - 45)
                + 'px;scale:' + (0.6 + (i % 5) * 0.25) + ';animation-duration:' + (6 + (i % 5) * 1.3)
                + 's;animation-delay:' + (-i * 0.9) + 's"></i>';
        }
        scene.innerHTML = html + '<div class="ats-shade"></div>';
        document.body.insertBefore(scene, document.body.firstChild);
        return scene;
    }

    function syncPlace() {
        var gs = state();
        var el = String((gs && gs.player && gs.player.trainer && gs.player.trainer.element) || 'NEUTRAL').toLowerCase();
        var place = PLACES.indexOf(el) >= 0 ? el : 'relic';
        if (place === lastPlace) return;
        lastPlace = place;
        var s = ensureScene();
        s.querySelector('.ats-art').style.backgroundImage = 'url("/img/lands/locations/' + place + '-boss.webp")';
        var hex = (typeof getElementHex === 'function' && getElementHex(el.toUpperCase())) || '#d9b45f';
        s.style.setProperty('--ats-glow', hex);
    }

    function flashScene() {
        if (!scene || reducedMotion()) return;
        scene.classList.add('is-hit');
        window.clearTimeout(hitTimer);
        hitTimer = window.setTimeout(function () { scene.classList.remove('is-hit'); }, 90);
    }

    /* ---------- camera ---------- */
    // The field's centre is pinned to the vanishing point (pivotY), so a view
    // is "fit this slice of the field between two screen lines".
    function fit(y0, y1, tilt, top, bottom, maxWidth, pivotY, persp) {
        var q = tilt * Math.PI / 180, cs = Math.cos(q), sn = Math.sin(q);
        var py = function (y, cy, z) { var d = (y - cy) * z; return pivotY + d * cs * persp / (persp - d * sn); };
        var centre = function (z) {
            var lo = y0 - 3000, hi = y1 + 3000;
            for (var i = 0; i < 34; i++) {
                var cy = (lo + hi) / 2;
                if ((py(y0, cy, z) + py(y1, cy, z)) / 2 > (top + bottom) / 2) lo = cy; else hi = cy;
            }
            return (lo + hi) / 2;
        };
        var zl = 0.1, zh = 2.4;
        for (var i = 0; i < 26; i++) {
            var z = (zl + zh) / 2, cy = centre(z), d = (y1 - cy) * z;
            var ok = d * sn < persp * 0.6
                && py(y1, cy, z) - py(y0, cy, z) <= bottom - top
                && FIELD_W * z * persp / (persp - d * sn) <= maxWidth;
            if (ok) zl = z; else zh = z;
        }
        return { z: zl, cy: centre(zl) };
    }

    // In battle the automatic view closes in on the rows that hold Siegelings
    // (always keeping both front rows), so an early fight is not six rows of
    // mostly empty stone. Offsets are layout values, untouched by the tilt.
    function actionSpan(field) {
        var gs = state();
        if (!gs || gs.currentPhase !== 'BATTLE') return null;
        var cells = field.querySelectorAll('.board-cell.has-card');
        var any = field.querySelector('.board-cell');
        if (!cells.length || !any) return null;
        var rowH = any.offsetHeight || 200, lo = Infinity, hi = -Infinity;
        Array.prototype.forEach.call(cells, function (c) {
            var y = 0, n = c;
            while (n && n !== field) { y += n.offsetTop; n = n.offsetParent; }
            if (n !== field) return;
            lo = Math.min(lo, y - FIELD_H / 2);
            hi = Math.max(hi, y + c.offsetHeight - FIELD_H / 2);
        });
        if (!isFinite(lo)) return null;
        var pad = rowH * 0.22;
        return [Math.max(-FIELD_H / 2 - 12, Math.min(lo - pad, -rowH * 1.25)),
            Math.min(FIELD_H / 2 + 12, Math.max(hi + pad, rowH * 1.25))];
    }

    function currentView() {
        if (view === 'top' || view === 'all') return view;
        var gs = state();
        var setup = Boolean(gs && gs.currentPhase === 'SETUP');
        var v = view !== 'auto' ? view : setup && gs.activeSide !== 'ENEMY' ? 'mine' : 'all';
        // Whatever is being aimed at has to be on screen, whichever side the
        // camera is on: each side view leaves the other's back rows out.
        var foe = document.querySelector('#enemyGrid .board-cell.targetable');
        var own = document.querySelector('#playerGrid .board-cell.targetable');
        if (foe && v === 'mine') return own || !setup ? 'all' : 'theirs';
        if (own && v === 'theirs') return 'all';
        return v;
    }

    // The phone hand is one or two shallow fans in the column above the dock:
    // whole cards, as large as the box allows, closing up when it is narrow.
    function layoutPhoneHand(hand) {
        var row = document.getElementById('playerHand');
        if (!row || !hand || document.body.classList.contains('arena-table-battle')) return;
        var box = hand.getBoundingClientRect();
        if (box.width < 100 || box.height < 100) return;
        var cards = row.querySelectorAll('.hand-card');
        var n = Math.max(1, cards.length);
        var cols = n > 3 ? Math.ceil(n / 2) : n;
        // Always sized for two rows, so cards keep their size as the hand empties.
        var w = Math.floor(Math.min((box.height - 14) / 2 / 1.4, box.width / 2.9));
        var step = cols > 1 ? Math.min(w + 4, Math.floor((box.width - 8 - w) / (cols - 1))) : w;
        var root = document.documentElement.style;
        root.setProperty('--atp-card-w', w + 'px');
        root.setProperty('--atp-step', step + 'px');
        root.setProperty('--atp-cols', String(cols));
        Array.prototype.forEach.call(cards, function (card, i) {
            var inRow = i < cols ? cols : n - cols;
            var off = i % cols - (inRow - 1) / 2;
            card.style.setProperty('--atp-rot', (off * 1.5).toFixed(2) + 'deg');
            card.style.setProperty('--atp-dip', (off * off * 1.2).toFixed(1) + 'px');
            // A shorter second row is centred under the first.
            card.style.setProperty('--atp-x', ((cols - inRow) * step / 2).toFixed(1) + 'px');
            card.style.setProperty('--atp-z', String(i + 1));
        });
    }

    function layout(force) {
        if (!active()) return;
        var field = document.getElementById('boardArea');
        if (!field) return;
        var vw = window.innerWidth, vh = window.innerHeight;
        var root = document.documentElement;
        var phone = onPhone();
        var shape = phone ? PHONE_FIELD : DESK_FIELD;
        FIELD_W = shape.w; FIELD_H = shape.h; TILT = shape.tilt;
        var dockH = parseFloat(getComputedStyle(document.body).getPropertyValue('--sn-dock-h')) || 96;
        var handCard = Math.round(Math.max(92, Math.min(150, vh * 0.125)));
        var handH = Math.round(handCard * 1.4);
        // A full hand is seven cards (GameState.MAX_HAND_SIZE) and must show whole.
        // The game divides this row by seven to size the cards, so its width is
        // seven cards of the size wanted: about a seventh of the screen's height.
        var handW = Math.round(Math.min(vw - 320, vh * 0.1445 * 7 + 6 * 10 + 6));
        var plateW = Math.round(Math.max(260, Math.min(360, vw * 0.19)));
        var previewW = Math.round(Math.max(360, Math.min(500, (vw - FIELD_W * 0.8) / 2 - 36)));
        root.style.setProperty('--hand-card-width', handCard + 'px');
        root.style.setProperty('--arena-table-hand-width', handW + 'px');
        root.style.setProperty('--arena-table-plate-width', plateW + 'px');
        root.style.setProperty('--arena-table-preview-width', previewW + 'px');

        // On a phone the pop-up is a slim column left of the table.
        var cardW = phone ? Math.min(150, Math.max(118, vw * 0.19) - 16) : previewW * 0.46;
        root.style.setProperty('--desktop-preview-card-width', Math.round(cardW) + 'px');
        root.style.setProperty('--desktop-preview-card-max-height', Math.round(cardW * 1.4) + 'px');
        // The hand row scales its own cards, so measure where it really starts.
        var hand = document.getElementById('desktopHandSection');
        var handTop = hand && hand.getClientRects().length ? hand.getBoundingClientRect().top : 0;
        var top = 78, bottom = (handTop > vh * 0.4 ? handTop : vh - dockH - handH - 12) - 14;
        var pivotY = Math.round(vh * 0.42), persp = Math.round((phone ? 1000 * vh / 390 : 1500 * vh / 900));
        // The phone table stands between the pop-up's column and the hand's, and
        // stays put in battle, when the moves take the hand's place.
        var midX = vw / 2, maxW = vw - 40;
        if (phone) {
            layoutPhoneHand(hand);
            var dock = document.querySelector('.arena-fab-dock');
            var x1 = (dock && dock.getClientRects().length && dock.getBoundingClientRect().left > vw * 0.4
                ? dock.getBoundingClientRect().left : vw * 0.63) - 12;
            // The camera panel already stands clear of the notch.
            var cam = ensureCamPanel();
            var safeL = cam.getClientRects().length ? cam.getBoundingClientRect().left : 8;
            var x0 = safeL + Math.min(176, Math.max(118, vw * 0.19)) - 6;
            top = 42;
            bottom = vh - 10;
            midX = (x0 + x1) / 2;
            maxW = x1 - x0;
        }
        var v = currentView();
        var tilt = Math.max(0, TILT[v] + tiltAdj);
        // "My side" keeps the enemy front row in sight, like looking up from your seat.
        // "Enemy side" is the same slice from their edge.
        var peek = FIELD_H * (phone ? 0.05 : 0.11);
        var y0 = v === 'mine' ? -peek : -FIELD_H / 2 - 12;
        var y1 = v === 'theirs' ? peek : FIELD_H / 2 + 12;
        if (v === 'all' && view === 'auto') {
            var span = actionSpan(field);
            // A phone keeps the enemy's back row in view even while it is empty.
            if (span) { y0 = phone ? y0 : span[0]; y1 = span[1]; }
        }
        // "Top down" lays the table on its side, enemy left and you right as in
        // the bar above. Turning the whole field keeps every link and socket
        // where it was; arena-table.css stands the card faces back up.
        var side = v === 'top';
        document.body.classList.toggle('arena-table-top', side);
        var f;
        if (side) {
            tilt = 0;
            if (phone) { x0 = safeL; midX = (x0 + x1) / 2; maxW = x1 - x0; top = 80; }
            pivotY = Math.round((top + bottom) / 2);
            f = { z: Math.min(maxW / (FIELD_H + 12), (bottom - top) / (FIELD_W + 12)), cy: 0 };
        } else {
            f = fit(y0, y1, tilt, top, bottom, maxW, pivotY, persp);
        }
        var key = [phone, vw, vh, v, tilt, Math.round(midX), Math.round(maxW), Math.round(bottom), Math.round(y0), Math.round(y1)].join(':');
        if (!force && key === lastFrame) return;
        var first = !lastFrame;
        lastFrame = key;
        if (first) document.body.classList.add('arena-table-no-anim');
        // These three decide the board's own width through the container-height
        // rule in style.css, so the field fills its fixed box exactly.
        // (The phone grid sizes itself from its half and needs none of them.)
        if (!phone) field.style.setProperty('--desktop-board-max-width', '900px');
        if (!phone) field.style.setProperty('--desktop-board-height-offset', '100px');
        if (!phone) field.style.setProperty('--desktop-board-height-ratio', '1.38');
        field.style.width = FIELD_W + 'px';
        field.style.height = FIELD_H + 'px';
        field.style.left = Math.round(midX - FIELD_W / 2) + 'px';
        field.style.top = Math.round(pivotY - FIELD_H / 2) + 'px';
        field.style.transform = 'perspective(' + persp + 'px) scale3d(' + [f.z, f.z, f.z].map(function (n) { return n.toFixed(4); }).join(',') + ') rotateX(' + tilt
            + 'deg) rotateZ(' + (side ? -90 : 0) + 'deg) translateY(' + (-f.cy).toFixed(1) + 'px)';
        if (first) {
            void field.offsetWidth;
            window.requestAnimationFrame(function () { document.body.classList.remove('arena-table-no-anim'); });
        }
        syncCamPanel(tilt);
    }

    function clearLayout() {
        var field = document.getElementById('boardArea');
        if (!field) return;
        ['width', 'height', 'left', 'top', 'transform'].forEach(function (p) { field.style[p] = ''; });
        ['--desktop-board-max-width', '--desktop-board-height-offset', '--desktop-board-height-ratio']
            .forEach(function (p) { field.style.removeProperty(p); });
        ['--atp-card-w', '--atp-step', '--atp-cols', '--arena-table-hand-width', '--arena-table-plate-width', '--arena-table-preview-width']
            .forEach(function (p) { document.documentElement.style.removeProperty(p); });
        document.body.classList.remove('arena-table-top');
        lastFrame = '';
    }

    function ensureCamPanel() {
        if (camPanel) return camPanel;
        camPanel = document.createElement('div');
        camPanel.className = 'arena-table-cam';
        camPanel.setAttribute('role', 'group');
        camPanel.setAttribute('aria-label', 'Table camera');
        camPanel.innerHTML = '<button type="button" data-view="mine">My side</button>'
            + '<button type="button" data-view="theirs">Enemy side</button>'
            + '<button type="button" data-view="all">Whole table</button>'
            + '<button type="button" data-view="top">Top down</button>'
            + '<button type="button" data-view="auto">Auto</button>'
            + '<label>Angle <output></output><input type="range" min="-24" max="12" step="1" aria-label="Table angle"></label>';
        camPanel.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-view]');
            if (!b) return;
            view = b.getAttribute('data-view');
            writeStore(VIEW_KEY, view);
            layout(true);
        });
        camPanel.querySelector('input').addEventListener('input', function (e) {
            tiltAdj = Number(e.target.value) || 0;
            writeStore(TILT_KEY, String(tiltAdj));
            layout(true);
        });
        document.body.appendChild(camPanel);
        return camPanel;
    }

    function syncCamPanel(tilt) {
        var p = ensureCamPanel();
        Array.prototype.forEach.call(p.querySelectorAll('button'), function (b) {
            b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view));
        });
        p.querySelector('output').textContent = Math.round(tilt) + '°';
        p.querySelector('input').value = String(tiltAdj);
    }

    /* ---------- card preview pop-up ---------- */
    function previewOn(fromEl) {
        window.clearTimeout(previewTimer);
        previewTimer = 0;
        if (fromEl) {
            // Open on the side away from the pointer so it never covers the card.
            // Once open it stays put while the pointer crosses other cards on
            // the way to the move bar, unless it would hide the one hovered.
            var r = fromEl.getBoundingClientRect();
            var host = previewHost();
            var h = host && document.body.classList.contains('arena-table-preview') ? host.getBoundingClientRect() : null;
            if (!h || (h.left < r.right && h.right > r.left && h.top < r.bottom && h.bottom > r.top)) {
                document.body.classList.toggle('arena-table-preview-left', r.left + r.width / 2 > window.innerWidth / 2);
            }
        }
        document.body.classList.add('arena-table-preview');
    }

    function previewOff() {
        window.clearTimeout(previewTimer);
        previewTimer = window.setTimeout(function () {
            previewTimer = 0;
            if (typeof selectedCard !== 'undefined' && selectedCard) return;
            // Only the bar and the buttons take the pointer, so :hover here
            // means the player is using the pop-up, not reaching past it.
            var host = previewHost();
            if (host && (host.matches(':hover') || host.classList.contains('is-moving')
                || host.contains(document.activeElement))) {
                previewOff();
                return;
            }
            document.body.classList.remove('arena-table-preview');
        }, PREVIEW_LINGER);
    }

    function previewHost() {
        return document.getElementById('desktopInspectSection');
    }

    function clamp(n, lo, hi) {
        return Math.max(lo, Math.min(hi, n));
    }

    // The pop-up's height follows its card, so the saved spot is re-clamped
    // each time it is placed. The dock stays uncovered.
    function placePreview() {
        var host = previewHost();
        if (!host) return;
        var moved = active() && Boolean(previewPos);
        document.body.classList.toggle('arena-table-preview-moved', moved);
        if (!moved) {
            host.style.left = host.style.top = '';
            return;
        }
        var dockH = parseFloat(getComputedStyle(document.body).getPropertyValue('--sn-dock-h')) || 96;
        var maxX = Math.max(8, window.innerWidth - host.offsetWidth - 8);
        var maxY = Math.max(8, window.innerHeight - dockH - host.offsetHeight - 8);
        host.style.left = Math.round(clamp(previewPos.x * window.innerWidth, 8, maxX)) + 'px';
        host.style.top = Math.round(clamp(previewPos.y * window.innerHeight, 8, maxY)) + 'px';
    }

    function movePreviewTo(left, top) {
        previewPos = { x: left / window.innerWidth, y: top / window.innerHeight };
        placePreview();
    }

    // Save the clamped spot, so the next drag starts from what is on screen.
    function savePreviewPos() {
        var r = previewHost().getBoundingClientRect();
        previewPos = { x: r.left / window.innerWidth, y: r.top / window.innerHeight };
        writeStore(PREVIEW_KEY, JSON.stringify(previewPos));
    }

    function resetPreviewPos() {
        previewPos = null;
        writeStore(PREVIEW_KEY, '');
        placePreview();
    }

    function ensurePreviewBar() {
        var host = previewHost();
        if (previewBar || !host) return;
        previewBar = document.createElement('div');
        previewBar.className = 'arena-table-preview-bar';
        previewBar.innerHTML = '<button type="button" class="atp-grip" aria-label="Move card preview. Drag, or use the arrow keys."'
            + ' title="Drag to move"><span aria-hidden="true"></span></button>'
            + '<button type="button" class="atp-reset">Reset position</button>'
            + '<button type="button" class="arena-table-panel-close" aria-label="Close panel">&times;</button>';
        host.insertBefore(previewBar, host.firstChild);
        var grip = previewBar.querySelector('.atp-grip');
        var drag = null;
        grip.addEventListener('pointerdown', function (e) {
            if (e.button) return;
            var r = host.getBoundingClientRect();
            drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, on: false };
            grip.setPointerCapture(e.pointerId);
        });
        grip.addEventListener('pointermove', function (e) {
            if (!drag) return;
            if (!drag.on && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 4) return;
            drag.on = true;
            host.classList.add('is-moving');
            movePreviewTo(e.clientX - drag.dx, e.clientY - drag.dy);
        });
        var end = function () {
            if (drag && drag.on) savePreviewPos();
            // A mouse press leaves focus on the grip, which would hold the pop-up open.
            if (drag) grip.blur();
            drag = null;
            host.classList.remove('is-moving');
            if (!document.body.classList.contains('arena-table-panel')) previewOff();
        };
        grip.addEventListener('pointerup', end);
        grip.addEventListener('pointercancel', end);
        grip.addEventListener('keydown', function (e) {
            var step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
            if (!step) return;
            e.preventDefault();
            e.stopPropagation();
            var r = host.getBoundingClientRect();
            movePreviewTo(r.left + step[0], r.top + step[1]);
            savePreviewPos();
        });
        previewBar.querySelector('.atp-reset').addEventListener('click', function (e) {
            resetPreviewPos();
            e.currentTarget.blur();
        });
        previewBar.querySelector('.arena-table-panel-close').addEventListener('click', function () {
            if (typeof setDesktopInspectTab === 'function') setDesktopInspectTab('card');
            sync();
        });
        if (window.ResizeObserver) new ResizeObserver(placePreview).observe(host);
    }

    function isCardEl(t) {
        return t && t.closest ? t.closest('#playerHand .hand-card, .board-cell.has-card') : null;
    }

    function wirePreview() {
        document.addEventListener('mouseover', function (e) {
            if (!active()) return;
            var c = isCardEl(e.target);
            if (c) previewOn(c);
        });
        document.addEventListener('mouseout', function (e) {
            if (!active()) return;
            if (isCardEl(e.target) && !isCardEl(e.relatedTarget)) previewOff();
        });
        document.addEventListener('focusin', function (e) {
            if (active() && isCardEl(e.target)) previewOn(isCardEl(e.target));
        });
    }

    // Deck, Log, Energy and the other inspector tabs open the same pop-up, pinned
    // until closed. The Card tab is the hover preview and is never pinned.
    function syncPanel() {
        var pinned = false;
        if (typeof desktopInspectTab !== 'undefined') pinned = desktopInspectTab && desktopInspectTab !== 'card';
        document.body.classList.toggle('arena-table-panel', Boolean(pinned));
    }

    /* ---------- lifecycle ---------- */
    function sync() {
        if (!active()) return;
        var gs = state();
        document.body.classList.toggle('arena-table-battle', Boolean(gs && gs.currentPhase === 'BATTLE'));
        ensureScene();
        syncPlace();
        syncPanel();
        if (typeof selectedCard !== 'undefined' && selectedCard) document.body.classList.add('arena-table-preview');
        else if (!document.querySelector('#playerHand .hand-card:hover, .board-cell.has-card:hover')) {
            if (!previewTimer && document.body.classList.contains('arena-table-preview')) previewOff();
        }
        layout(false);
    }

    function apply(on) {
        if (on) {
            ensureScene();
            ensureCamPanel();
            ensurePreviewBar();
            layout(true);
            placePreview();
            sync();
        } else {
            clearLayout();
            placePreview();
            document.body.classList.remove('arena-table-preview', 'arena-table-panel', 'arena-table-battle',
                'arena-table-preview-left');
        }
    }

    if (/[?&]table=1(?:&|$)/.test(window.location.search)) writeStore(PHONE_KEY, 'on');
    tiltAdj = Math.max(-24, Math.min(12, Number(readStore(TILT_KEY)) || 0));
    view = VIEWS.indexOf(readStore(VIEW_KEY)) >= 0 ? readStore(VIEW_KEY) : 'auto';
    try {
        var saved = JSON.parse(readStore(PREVIEW_KEY) || 'null');
        if (saved && isFinite(saved.x) && isFinite(saved.y)) previewPos = { x: Number(saved.x), y: Number(saved.y) };
    } catch (e) { previewPos = null; }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wirePreview);
    else wirePreview();

    window.SiegeArenaTable = {
        enabled: enabled,
        phoneEnabled: phoneEnabled,
        setPhoneEnabled: setPhoneEnabled,
        active: active,
        apply: apply,
        layout: layout,
        sync: sync,
        flash: flashScene
    };
})();
