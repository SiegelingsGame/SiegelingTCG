const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, sep, extname } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { buildMetadata } = require('../functions/editorMetadata');
const assets = resolve(__dirname, '../src/main/resources/static');
const contentTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
    '.png': 'image/png', '.webp': 'image/webp' };

(async () => {
    const fixture = process.env.STARTER_EDITOR_PAYLOAD
        ? JSON.parse(await readFile(process.env.STARTER_EDITOR_PAYLOAD)).data
        : { cards: [{ type: 'SIEGLING', id: 'sundile', name: 'Sundile', element: 'FIRE', rarity: 'COMMON',
            health: 8, speed: 6, costElement: 'FIRE', costAmount: 2, abilities: [] }], moves: [], decks: [],
            trainers: [{ id: 'ser-tweeg', name: 'Ser Tweeg', element: 'EARTH', rarity: 'COMMON',
                active: true, cardArtUrl: '/img/knights/tweeg-sproutmend-card-v2.png', cardArtMode: 'FULL_CARD' }] };
    const origTrainer = fixture.trainers.find(t => t.id === 'ser-tweeg');
    assert(origTrainer);
    let data = structuredClone(fixture);
    const posts = [];
    const server = createServer(async (req, res) => {
        const path = new URL(req.url, 'http://localhost').pathname;
        const json = result => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(result)); };
        if (path === '/api/cards/editor/auth/gate') return json({ required: false });
        if (path === '/api/cards/editor') {
            if (req.method === 'POST') {
                let body = '';
                for await (const chunk of req) body += chunk;
                data = JSON.parse(body);
                posts.push(data);
            }
            return json({ data, metadata: buildMetadata(data.trainers), source: 'FIRESTORE',
                firestoreAvailable: true, liveEditingEnabled: true, auth: { canEdit: true, authenticated: true } });
        }
        if (path.startsWith('/api/')) return json({});
        try {
            const file = resolve(assets, '.' + path);
            assert(file.startsWith(assets + sep));
            const body = await readFile(file);
            res.setHeader('Content-Type', contentTypes[extname(file)] || 'application/octet-stream');
            res.end(body);
        } catch { res.writeHead(404).end(); }
    });
    let browser;
    try {
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
        for (const [width, height] of [[390, 844], [1440, 900]]) {
            data = structuredClone(fixture);
            posts.length = 0;
            const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt' ? 'PUBLISH' : undefined));
            await page.goto('http://127.0.0.1:' + server.address().port + '/card-dashboard.html',
                { waitUntil: 'domcontentloaded' });
            await page.locator('#showTrainersBtn').click();
            const find = page.locator('#trainerSearchInput');
            await find.fill('glacia');
            const glacia = page.locator('[data-trainer-id="glacia"]');
            await glacia.waitFor();
            assert.match(await glacia.innerText(), /Signup choice.*Bundled default/);
            await glacia.click();
            assert.equal(await page.locator('#trainerActiveNameInput').inputValue(), 'Snowflake Seal');
            await find.fill('tweeg');
            const tweeg = page.locator('[data-trainer-id="tweeg"]');
            assert.match(await tweeg.innerText(), /Signup choice.*Bundled default/);
            await tweeg.click();
            assert.equal(await page.locator('#trainerActiveNameInput').inputValue(), 'Sproutmend');
            assert(await page.locator('img[src="/img/knights/tweeg-sproutmend-action-v1.webp"]').count());
            if (process.env.STARTER_DASHBOARD_SHOT && width === 390) {
                await page.locator('[data-trainer-id="ser-tweeg"]').scrollIntoViewIfNeeded();
                await page.screenshot({ path: process.env.STARTER_DASHBOARD_SHOT });
            }
            const serTweeg = page.locator('[data-trainer-id="ser-tweeg"]');
            const publish = async () => {
                const done = page.waitForResponse(r => r.url().endsWith('/api/cards/editor') && r.request().method() === 'POST');
                await page.locator('#saveProjectBtn').click();
                await done;
                await page.locator('#saveProjectBtn').waitFor();
                await page.waitForFunction(() => document.querySelector('#saveProjectBtn').disabled);
            };
            // Edit a distinct existing card: unchanged starter fallbacks must stay out of the POST.
            await serTweeg.click();
            await page.locator('#trainerNameInput').fill('Ser Tweeg fixture edit');
            await publish();
            assert(!posts[0].trainers.some(t => t.id === 'tweeg' || t.id === 'glacia'));
            assert.equal(posts[0].trainers.find(t => t.id === 'ser-tweeg').cardArtUrl, origTrainer.cardArtUrl);
            // Intentional edits to a bundled knight are allowed and only store that knight.
            await tweeg.click();
            await page.locator('#trainerActiveDescriptionInput').fill('Fixture override');
            await publish();
            assert.equal(posts[1].trainers.find(t => t.id === 'tweeg').activeAbility.description, 'Fixture override');
            assert(!posts[1].trainers.some(t => t.id === 'glacia'));
            assert(!/Bundled default/.test(await tweeg.innerText()));
            assert.equal(await serTweeg.count(), 1);
            assert.deepEqual(errors, []);
            console.log(width + '×' + height + ': starter search, art references, and two fixture publish round trips passed');
            await page.close();
        }
    } finally {
        await browser?.close();
        server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
