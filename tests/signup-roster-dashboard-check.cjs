// Exercise Dashboard -> publish -> the real /login UI against an isolated API fixture.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { eligibleKnights, validateRoster } = require('../functions/signupRoster');
const { starterKnightIds } = require('../functions/dashboardStarters');
const { buildMetadata } = require('../functions/editorMetadata');
const assets = resolve(__dirname, '../src/main/resources/static');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const trainers = [
    { id: 'squire-bob', name: 'Squire Bob', active: true, element: 'NEUTRAL', rarity: 'UNCOMMON' },
    { id: 'aldera', name: 'Aldera', active: true, element: 'EARTH', rarity: 'RARE' },
    { id: 'archived', name: 'Archived', active: false, element: 'WIND', rarity: 'RARE' }
];

(async () => {
    let browser;
    let ids = [...starterKnightIds];
    let publishes = 0;
    const server = createServer(async (req, res) => {
        const { pathname } = new URL(req.url, 'http://localhost');
        const json = (payload, status = 200) => {
            res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(payload));
        };
        if (pathname === '/api/cards/editor/auth/gate') return json({ required: false });
        if (pathname === '/api/cards/editor') return json({
            data: { cards: [], trainers, decks: [], moves: [] },
            auth: { authenticated: true, canEdit: true }, liveEditingEnabled: true, firestoreAvailable: true,
            metadata: { ...buildMetadata(trainers), starterKnightIds: ids, signupEligibleKnights: eligibleKnights(trainers) }
        });
        if (pathname === '/api/cards/editor/signup-roster' && req.method === 'POST') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const payload = JSON.parse(Buffer.concat(chunks));
            assert.equal(req.headers['x-card-editor-token'], 'editor-fixture');
            assert.equal(req.headers['x-card-editor-gate'], 'gate-fixture');
            assert.deepEqual(payload.expectedIds, ids);
            ids = validateRoster(payload.ids, trainers);
            publishes++;
            return json({ ids });
        }
        if (pathname === '/api/auth/signup-choices') return json({
            choices: ids.map(id => eligibleKnights(trainers).find(choice => choice.id === id))
        });
        if (pathname === '/api/auth/me') return json({ authenticated: false });
        if (pathname.startsWith('/api/')) return json({});
        try {
            const path = resolve(assets, '.' + (pathname === '/login' ? '/home-next.html' : pathname));
            if (!path.startsWith(assets + sep)) throw new Error('Outside assets');
            const data = await readFile(path);
            res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
            res.end(data);
        } catch { res.writeHead(404).end(); }
    });
    try {
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        const base = `http://127.0.0.1:${server.address().port}`;
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
        for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
            ids = [...starterKnightIds];
            const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
            page.setDefaultTimeout(6000);
            await page.addInitScript(() => {
                localStorage.setItem('sieglingsCardEditorToken', 'editor-fixture');
                localStorage.setItem('sieglingsCardDashboardGate', 'gate-fixture');
                localStorage.setItem('siegelingsInstallGuideDismissed.v2', '1');
            });
            await page.goto(base + '/card-dashboard.html', { waitUntil: 'domcontentloaded' });
            await page.locator('[data-editor-page="TRAINERS"]').click();
            await page.getByText('4 published choices').click();
            const form = page.locator('#signupRosterForm');
            const slots = form.locator('select');
            assert.equal(await slots.count(), 4);
            const current = () => slots.evaluateAll(selects => selects.map(select => select.value));
            assert.deepEqual(await current(), starterKnightIds);
            assert.equal(await slots.first().locator('option[value="squire-bob"], option[value="archived"]').count(), 0);
            await slots.nth(0).selectOption('aldera');
            assert.equal(await slots.nth(1).locator('option[value="aldera"]').evaluate(option => option.disabled), true);
            for (let i = 1; i < 4; i++) await slots.nth(i).selectOption('');
            await slots.first().selectOption('');
            assert(await form.getByRole('button', { name: 'Publish signup choices' }).isDisabled());
            await slots.first().selectOption('aldera');
            await form.getByRole('button', { name: 'Publish signup choices' }).click();
            await form.getByRole('status').getByText(/Published/).waitFor();
            assert.deepEqual(ids, ['aldera']);
            await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
            await page.locator('[data-auth-mode="register"]').click();
            const picker = page.locator('[data-starter-picker]');
            await picker.getByRole('radio', { name: /Aldera/ }).waitFor();
            assert.equal(await picker.getByRole('radio').count(), 1);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            await page.close();
        }
        assert.equal(publishes, 2);
        console.log('Published trainer lineup appears at the real /login entry point in desktop and mobile Chromium.');
    } finally {
        await browser?.close();
        server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
