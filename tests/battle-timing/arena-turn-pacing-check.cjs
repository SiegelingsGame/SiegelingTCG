// Serve static Arena with python3 -m http.server 8795 --directory src/main/resources/static.
// ARENA_COMPARE_REF optionally plays the same captured response with older scripts.
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const actual = require('./battle-state-fixture.json').next2;
const base = process.env.ARENA_URL || 'http://127.0.0.1:8795';
const root = path.resolve(__dirname, '../..');

function states() {
    const next = structuredClone(actual);
    const previous = {
        ...structuredClone(next), currentPhase: 'SETUP', activeSide: 'PLAYER', activeSideLabel: 'You',
        pendingBattle: null, battleWaitingOn: null, playerTurn: true
    };
    const row = previous.enemyBoard.find(cells => cells.some(Boolean));
    if (row) row[row.findIndex(Boolean)] = null; // AI made a real, visible placement in the returned state.
    return [previous, next];
}

async function run(browser, viewport, ref) {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    for (const name of ['game.js', 'action-queue.js']) {
        const asset = 'src/main/resources/static/js/' + name;
        let src = ref ? cp.execFileSync('git', ['show', ref + ':' + asset], { cwd: root, encoding: 'utf8', maxBuffer: 16e6 })
            : fs.readFileSync(path.join(root, asset), 'utf8');
        if (name === 'action-queue.js') {
            src = src.replace('    window.SieglingsActionQueue = {',
                '    window.__testArenaQueue = queue;\n    window.SieglingsActionQueue = {');
        }
        await page.route('**/js/' + name + '*', r => r.fulfill({ body: src, contentType: 'text/javascript' }));
    }
    try {
        await page.goto(base + '/play.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => typeof window.endTurn === 'function' && window.__testArenaQueue);
        return await page.evaluate(async ({ previous, next, ref }) => {
            const route = window.fetch;
            const queue = window.__testArenaQueue;
            queue.setSpeed('normal');
            let startedAt, requestAt, resultAt, posted = 0, requestIndicator = false;
            const queued = [];
            const enqueue = queue.enqueueAction.bind(queue);
            queue.enqueueAction = action => { queued.push(action.kind); return enqueue(action); };
            window.fetch = async (url, opts) => {
                if (String(url).includes('/api/game/endturn')) {
                    posted += 1;
                    requestAt = performance.now();
                    requestIndicator = !!document.querySelector('.sgl-thinking-indicator');
                    await new Promise(r => setTimeout(r, 130));
                    resultAt = performance.now();
                    return new Response(JSON.stringify(next), { headers: { 'Content-Type': 'application/json' } });
                }
                if (String(url).includes('/api/game/state')) {
                    return new Response(JSON.stringify(previous), { headers: { 'Content-Type': 'application/json' } });
                }
                return route(url, opts);
            };
            await window.api('state', 'GET');
            await queue.onIdle();
            startedAt = performance.now();
            const move = window.endTurn();
            let gateDuring;
            if (!ref) {
                // An impatient duplicate tap while AI is pending must not post a second command.
                await window.endTurn();
            }
            await move;
            gateDuring = !!queue.isProcessing() && document.querySelectorAll('.battle-ability-btn').length === 0;
            await queue.onIdle();
            const finishedAt = performance.now();
            window.fetch = route;
            return {
                requestDelay: Math.round(requestAt - startedAt),
                playback: Math.round(finishedAt - resultAt), total: Math.round(finishedAt - startedAt),
                posted, gateDuring, queued, requestIndicator,
                released: !queue.isProcessing() && !queue.opponentThinking
            };
        }, { previous: states()[0], next: states()[1], ref });
    } finally {
        await page.close();
    }
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader'] });
    try {
        for (const viewport of [{ width:390,height:844 }, { width:1440,height:900 }]) {
            const after = await run(browser, viewport, null);
            assert.equal(after.posted, 1);
            assert.ok(after.requestIndicator && after.gateDuring && after.released, JSON.stringify(after));
            assert.ok(after.requestDelay < 400, JSON.stringify(after));
            assert.ok(after.queued.includes('PLAY') && after.queued.includes('PHASE'));
            assert.ok(!after.queued.includes('THINK') && !after.queued.includes('CHAT'));
            const ref = process.env.ARENA_COMPARE_REF;
            const before = ref ? await run(browser, viewport, ref) : null;
            if (before) assert.ok(after.total < before.total * 0.75, JSON.stringify({before,after}));
            console.log(viewport, { before, after });
        }
    } finally {
        await browser.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
