// Browser regression for the real Card Dashboard, against a disposable mock API.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, mkdir } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assets = resolve(__dirname, '../src/main/resources/static');
const directions = ['TOP_LEFT', 'TOP', 'TOP_RIGHT', 'LEFT', 'RIGHT', 'BOTTOM_LEFT', 'BOTTOM', 'BOTTOM_RIGHT'];
const cards = [
    { type: 'SIEGLING', id: 'iternity', name: 'Iternity', element: 'NEUTRAL', rarity: 'LEGENDARY', health: 30, speed: 20,
        costAmount: 10, costElement: 'NEUTRAL', notches: directions.map((direction, i) => ({ direction, element: i % 2 ? 'LIGHT' : 'PSYCHIC' })), abilities: [] },
    { type: 'SIEGLING', id: 'sundile', name: 'Sundile', element: 'FIRE', rarity: 'COMMON', health: 8, speed: 6,
        costAmount: 2, costElement: 'FIRE', notches: [{ direction: 'LEFT', element: 'FIRE' }, { direction: 'TOP_RIGHT', element: 'FIRE' }], abilities: [] },
    { type: 'SPELL', id: 'fire-plan', name: 'Fire Plan', element: 'FIRE', rarity: 'UNCOMMON', costAmount: 3,
        costElement: 'FIRE', requiredComboSize: 2, requiredComboSignature: 'EARTH+FIRE', abilities: [] },
    { type: 'TRAP', id: 'late-snow', name: 'Late Snow', element: 'ICE', rarity: 'RARE', trapBucketAmount: 2,
        trapBucketElement: 'ICE', abilities: [] }
];
const metadata = {
    elements: ['NEUTRAL', 'FIRE', 'ICE', 'LIGHT', 'PSYCHIC', 'EARTH'],
    rarities: ['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY'], rows: ['FRONT', 'BACK', 'ANY'],
    cardTypes: ['SIEGLING', 'SPELL', 'TRAP'], notchDirections: directions,
    targetTypes: ['SELF'], effects: [], reactions: [], effectTypes: [], targetRules: {}
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
    '.webp': 'image/webp', '.png': 'image/png' };

(async () => {
    const fixture = process.env.DASHBOARD_PAYLOAD ? JSON.parse(await readFile(process.env.DASHBOARD_PAYLOAD)) : {
        data: { cards, trainers: [], decks: [], moves: [] }, metadata, source: 'local', canSaveToProjectFile: true,
        auth: { available: false }, liveEditingEnabled: false
    };
    const server = createServer(async (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const send = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
        if (url.pathname === '/api/cards/editor/auth/gate') return send({ required: false });
        if (url.pathname === '/api/cards/editor') return send(fixture);
        if (url.pathname.startsWith('/api/')) return send({});
        try {
            const path = resolve(assets, '.' + url.pathname);
            if (!path.startsWith(assets + sep)) throw new Error('Outside assets');
            const data = await readFile(path);
            res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
            res.end(data);
        } catch { res.writeHead(404).end(); }
    });
    let browser;
    try {
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
        const dir = process.env.DASHBOARD_SCREENSHOT_DIR;
        if (dir) await mkdir(dir, { recursive: true });
        for (const [width, height] of [[1440, 900], [390, 844], [320, 660], [844, 390]]) {
            const errors = [];
            const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce',
                isMobile: width < 1000, hasTouch: width < 1000 });
            page.setDefaultTimeout(6000);
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`http://127.0.0.1:${server.address().port}/card-dashboard.html`, { waitUntil: 'domcontentloaded' });
            const row = page.locator('#cardList [data-card-id="iternity"]');
            const workspace = page.locator('#cardWorkspace');
            const nav = workspace.getByRole('navigation', { name: 'Card workspace' });
            const compact = width <= 1080;
            await row.waitFor();
            assert.match(await row.innerText(), /Cost\s+10 Neutral/);
            assert.match(await row.innerText(), /HP\s+30/);
            assert.match(await row.innerText(), /Speed\s+20/);
            assert.match(await row.innerText(), /8\/8 notches/);
            assert.equal(await row.locator('.card-notch-dot.is-on').count(), 8);
            assert.match(await row.locator('.card-notch-preview').getAttribute('aria-label'), /Top Left Psychic/);
            assert.equal(await nav.isVisible(), compact);
            await workspace.evaluate(el => el.scrollIntoView({ block: 'start' }));
            if (dir && width === 390) await page.screenshot({ path: resolve(dir, 'card-dashboard-browse-390.png') });

            const advanced = workspace.locator('#dashboardAdvancedFilters');
            await advanced.locator('summary').click();
            await advanced.locator('#rarityFilterSelect').selectOption('LEGENDARY');
            assert.match(await advanced.locator('#dashboardFilterCount').innerText(), /1 active/);
            assert.equal(await workspace.locator('#cardList [data-card-id="sundile"]').count(), 0);
            await advanced.locator('#rarityFilterSelect').selectOption('ALL');
            await advanced.locator('summary').click();

            await workspace.getByRole('searchbox').fill('sundile');
            const sundile = workspace.locator('#cardList [data-card-id="sundile"]');
            await sundile.press('Enter');
            if (compact) assert(await workspace.locator('#dashboardCardBrowse').isHidden());
            const selected = workspace.locator('#dashboardSelectedOverview');
            assert.match(await selected.innerText(), /Sundile/);
            const notchCountBefore = await selected.locator('.card-notch-dot.is-on').count();
            const battleGroup = workspace.locator('.card-editor-group').filter({ hasText: 'Stats, cost & notches' });
            if (compact) {
                assert.equal(await battleGroup.getAttribute('open'), null);
                await battleGroup.locator('summary').click();
            }
            const notch = workspace.locator('#notchGrid [data-notch-direction="TOP"]');
            const isOn = (await notch.getAttribute('class')).split(' ').includes('active');
            await notch.click();
            assert.equal(await selected.locator('.card-notch-dot.is-on').count(), notchCountBefore + (isOn ? -1 : 1));
            await workspace.locator('#cardHealthInput').fill('42');
            assert.match(await selected.innerText(), /HP\s+42/);

            const effects = workspace.locator('.card-editor-group').filter({ hasText: 'Assigned moves & shared pool' });
            assert.equal(await effects.getAttribute('open'), null);
            await effects.locator('summary').click();
            assert(await workspace.locator('#openMovePickerBtn').isVisible());
            await effects.locator('summary').click();
            if (dir && width === 390) {
                await battleGroup.locator('summary').click();
                await workspace.evaluate(el => el.scrollIntoView({ block: 'start' }));
                await page.screenshot({ path: resolve(dir, 'card-dashboard-edit-390.png') });
                await battleGroup.locator('summary').click();
                await workspace.locator('#notchGrid').evaluate(el => el.scrollIntoView({ block: 'center' }));
                await page.screenshot({ path: resolve(dir, 'card-dashboard-battle-390.png') });
            }
            if (compact) {
                await nav.getByRole('button', { name: 'Preview' }).click();
                assert(await workspace.locator('#dashboardCardEdit').isHidden());
                assert.match(await workspace.locator('#dashboardReviewOverview').innerText(), /Sundile/);
            }
            await workspace.locator('.card-json-group summary').click();
            const raw = JSON.parse(await workspace.locator('#jsonPreview').inputValue());
            assert.equal(raw.health, 42);
            if (compact) await nav.getByRole('button', { name: 'Browse' }).click();
            assert.equal(await workspace.getByRole('searchbox').inputValue(), 'sundile');
            await workspace.getByRole('searchbox').fill('');
            await page.locator('#showActionCardsBtn, [data-editor-page="ACTION"]').click();
            const action = workspace.locator('#cardList .card-row').first();
            await action.waitFor();
            assert.equal(await action.locator('.card-notch-preview').count(), 0);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log('Card Dashboard browse, filters, editing groups, notch/health edits, preview/export and responsive navigation passed.');
    } finally {
        await browser?.close();
        server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
