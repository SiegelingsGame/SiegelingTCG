// The service worker must never stand between an online player and the game.
// When the browser cannot use its cache (full disk, blocked or damaged storage)
// caches.open()/put()/match() reject; every request still has to be answered
// from the network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/main/resources/static/sw.js', 'utf8');
const ORIGIN = 'https://example.test';
const fail = () => Promise.reject(new Error('UnknownError: Unexpected internal error.'));

function memoryCaches() {
    const stores = {};
    const open = async (name) => {
        const store = stores[name] || (stores[name] = new Map());
        return {
            match: async (req) => store.get(req.url || ORIGIN + req),
            put: async (req, res) => { store.set(req.url, res); },
            add: async () => {},
            keys: async () => [...store.keys()].map((url) => ({ url })),
            delete: async (req) => store.delete(req.url)
        };
    };
    return {
        stores, open,
        match: async (key) => {
            for (const store of Object.values(stores)) if (store.has(ORIGIN + key)) return store.get(ORIGIN + key);
        },
        keys: async () => Object.keys(stores),
        delete: async (name) => delete stores[name]
    };
}

function worker(caches, network) {
    const handlers = {};
    const errorResponse = { ok: false, type: 'error' };
    const self = {
        location: { origin: ORIGIN }, clients: { claim: async () => {} }, skipWaiting: async () => {},
        addEventListener: (type, fn) => { handlers[type] = fn; }
    };
    vm.runInNewContext(source, { self, caches, fetch: network, URL, Response: { error: () => errorResponse }, Promise });
    return {
        errorResponse,
        request(path, destination, mode = 'no-cors') {
            let answer;
            handlers.fetch({
                request: { url: ORIGIN + path, method: 'GET', mode, destination, headers: { has: () => false } },
                respondWith: (p) => { answer = p; }
            });
            return answer;
        },
        async run(type) {
            const waits = [];
            handlers[type]({ waitUntil: (p) => waits.push(p) });
            await Promise.all(waits);
        }
    };
}

const online = async (req) => ({ ok: true, redirected: false, url: req.url, clone() { return this; } });
const offline = async () => { throw new TypeError('Failed to fetch'); };
const REQUESTS = [
    ['page', '/play', 'document', 'navigate'],
    ['script', '/js/game.js?v=1', 'script'],
    ['style', '/css/style.css?v=1', 'style'],
    ['image', '/img/a.webp', 'image'],
    ['font', '/fonts/a.woff2', 'font']
];

const unhandled = [];
process.on('unhandledRejection', (e) => unhandled.push(e));

(async () => {
    const broken = {
        'cache cannot be opened': { open: fail, match: fail, keys: fail, delete: fail },
        'cache cannot be written': { ...memoryCaches(), open: async () => ({ match: async () => undefined, put: fail, add: fail, keys: async () => [], delete: fail }) },
        'cache cannot be read': { open: async () => ({ match: fail, put: fail, add: fail, keys: fail, delete: fail }), match: fail, keys: fail, delete: fail }
    };
    const problems = [];
    for (const [name, caches] of Object.entries(broken)) {
        const sw = worker(caches, online);
        for (const [kind, path, destination, mode] of REQUESTS) {
            const res = await Promise.resolve(sw.request(path, destination, mode)).catch((e) => ({ ok: false, e }));
            if (!res.ok) problems.push(`${name}: ${kind} not served`);
        }
        for (const type of ['install', 'activate']) await sw.run(type).catch(() => problems.push(`${name}: ${type} failed`));
        // Offline with no usable cache is an ordinary network error, not a rejection.
        const off = worker(caches, offline);
        for (const [kind, path, destination, mode] of REQUESTS) {
            const res = await Promise.resolve(off.request(path, destination, mode)).catch(() => null);
            if (res !== off.errorResponse) problems.push(`${name}: offline ${kind} rejected`);
        }
    }
    await new Promise((r) => setTimeout(r, 20));
    if (unhandled.length) problems.push(`${unhandled.length} unhandled rejections`);
    assert.deepEqual(problems, []);

    // A healthy cache keeps working as before: saved while online, used offline.
    const caches = memoryCaches();
    let live = true;
    let hits = 0;
    const sw = worker(caches, (req) => { hits += 1; return live ? online(req) : offline(); });
    for (const [, path, destination, mode] of REQUESTS) assert.ok((await sw.request(path, destination, mode)).ok);
    const before = hits;
    assert.ok((await sw.request('/img/a.webp', 'image')).ok);
    assert.equal(hits, before, 'images come from the cache');
    live = false;
    for (const [kind, path, destination, mode] of REQUESTS) assert.ok((await sw.request(path, destination, mode)).ok, `${kind} served offline`);
    assert.equal(sw.request('/api/game/options', ''), undefined, 'API traffic is left alone');
    console.log('service worker storage check passed');
})().catch((e) => { console.error(e.message); process.exit(1); });
