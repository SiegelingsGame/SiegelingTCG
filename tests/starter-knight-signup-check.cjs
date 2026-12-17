// Exercise the real /login frontend, substituting only account APIs and unrelated assets.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assets = resolve(__dirname, '../src/main/resources/static');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };
const defaults = [
    { id: 'glacia', name: 'Glacia', element: 'ICE', artUrl: '/img/knights/glacia-full-card.webp' },
    { id: 'ser-airek', name: 'Ser Airek', element: 'WIND', artUrl: '/img/knights/ser-airek-full-card.webp' },
    { id: 'pyla', name: 'Lady Pyla', element: 'FIRE', artUrl: '/img/knights/lady-pyla-full-card.webp' },
    { id: 'tweeg', name: 'Tweeg', element: 'EARTH', artUrl: '/img/knights/tweeg-sproutmend-card-v2.webp' }
];
let lineup = defaults;
const changeChoiceError = 'Choose a SiegeKnight from the current signup lineup.';
const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const filepath = resolve(assets, '.' + (path === '/login' ? '/home-next.html' : path));
    if (path.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json');
        return res.end(path === '/api/auth/signup-choices' ? JSON.stringify({ choices: lineup })
            : path === '/api/auth/me' ? '{"authenticated":false}' : '{}');
    }
    try {
        if (!filepath.startsWith(assets + sep)) throw Error();
        const data = await readFile(filepath);
        res.setHeader('Content-Type', types[extname(filepath)] || 'application/octet-stream');
        res.end(data);
    } catch { res.writeHead(404).end(); }
});

(async () => {
    let browser;
    try {
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
        for (const viewport of [{ width: 1280, height: 800 }, { width: 320, height: 650 }, { width: 844, height: 390 }]) {
            const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
            const requests = [];
            lineup = defaults;
            let stale = false;
            page.setDefaultTimeout(7000);
            await page.addInitScript(() => localStorage.setItem("siegelingsInstallGuideDismissed.v2", "1"));
            await page.route('**/api/auth/{register,login}', route => {
                requests.push([new URL(route.request().url()).pathname, route.request().postDataJSON()]);
                return route.fulfill({ json: { authenticated: false, error: stale ? changeChoiceError : 'Server validation fixture' } });
            });
            await page.goto(`http://127.0.0.1:${server.address().port}/login`, { waitUntil: 'domcontentloaded' });
            const form = page.locator('form[data-auth]');
            const picker = form.locator('[data-starter-picker]');
            const enter = form.getByRole('button', { name: 'Log in', exact: true }).last();
            assert(await picker.isHidden());
            await form.locator('[name=email]').fill('knight@example.test');
            await form.locator('[name=password]').fill('shield-pass');
            await enter.click();
            await form.getByRole('alert').getByText('Server validation fixture').waitFor();
            assert.deepEqual(requests.shift(), ['/api/auth/login', { email: 'knight@example.test', password: 'shield-pass' }]);

            await form.getByRole('button', { name: 'Register', exact: true }).click();
            await picker.waitFor();
            const name = form.locator('[name=displayName]');
            await name.fill('Player');
            const create = form.getByRole('button', { name: 'Create account', exact: true });
            await create.click();
            await form.getByRole('alert').getByText('Choose one starter SiegeKnight.').waitFor();
            assert.deepEqual(requests, [], 'Do not call registration without choosing a knight');
            await picker.getByRole('radio').first().waitFor();
            const values = await picker.getByRole('radio').evaluateAll(radios => radios.map(r => r.value));
            assert.deepEqual(values, ['glacia', 'ser-airek', 'pyla', 'tweeg']);
            await page.waitForFunction(() => [...document.querySelectorAll('.starter-knight-art img')].every(img => img.naturalWidth > 100));
            const cards = await picker.locator('.starter-knight-option').evaluateAll(nodes => nodes.map(n => {
                const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, width: r.width, height: r.height };
            }));
            assert(cards.every(card => card.x >= 0 && card.right <= viewport.width && card.width >= 44 && card.height >= 44), JSON.stringify({ viewport, cards }));
            assert.equal(await page.evaluate(() => document.activeElement.value), 'glacia');
            await page.keyboard.press('ArrowRight');
            assert(await picker.getByRole('radio', { name: /Ser Airek/ }).isChecked());
            await picker.getByText('Tweeg', { exact: true }).click();
            assert(await picker.getByRole('radio', { name: /Tweeg/ }).isChecked());
            await create.click();
            await form.getByRole('alert').getByText('Server validation fixture').waitFor();
            assert.deepEqual(requests.shift(), ['/api/auth/register', {
                email: 'knight@example.test', password: 'shield-pass', displayName: 'Player', starterKnightId: 'tweeg'
            }]);
            assert(await picker.getByRole('radio', { name: /Tweeg/ }).isChecked());
            lineup = [{ id: 'aldera', name: 'Aldera', element: 'EARTH' }];
            stale = true;
            await create.click();
            await picker.getByRole('radio', { name: /Aldera/ }).waitFor();
            assert.equal(await picker.getByRole('radio', { name: /Tweeg/ }).count(), 0);
            await picker.getByRole('radio', { name: /Aldera/ }).check({ force: true });
            await create.click();
            assert.equal(requests.pop()[1].starterKnightId, 'aldera');
            const arena = await page.evaluate(() => {
                gameOptions = { trainers: ['squire-bob', 'glacia', 'ser-airek', 'pyla', 'tweeg'].map(id => ({ id })) };
                authState.profile = null;
                const guest = getVisibleLoadoutTrainers().map(t => t.id);
                authState.profile = { authenticated: true, user: { starterKnightId: 'tweeg' },
                    progression: { ownedTrainers: [{ id: 'tweeg' }, { id: 'glacia' }] } };
                const account = getVisibleLoadoutTrainers().map(t => t.id);
                return { guest, account };
            });
            assert.deepEqual(arena, { guest: ['squire-bob'], account: ['squire-bob', 'glacia', 'tweeg'] });
            await page.close();
        }
        console.log('Real /login markup passed desktop, mobile portrait/landscape, keyboard, register validation and payload, and unchanged sign-in.');
    } finally {
        await browser?.close();
        server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
