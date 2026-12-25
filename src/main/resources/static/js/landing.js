/**
 * Siegelings Landing Page — interactions
 * - Subtle 3-layer mouse parallax on the hero
 * - Renders the creature showcase grid (placeholder cards keyed on the
 *   canonical element palette so swapping in real art is a one-line edit)
 * - Trailer modal placeholder
 * - Tries the real Siegelings logo asset first; CSS-drawn fallback otherwise
 */
(function () {
    'use strict';

    /* Canonical element SVG sigils — stroke-only, uses currentColor */
    const ELEMENT_SVG = {
        FIRE:     `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.95"/><path d="M32 11 C38 19 29 24 34 32 C39 27 46 29 46 38 C46 47 39 53 31 53 C22 53 18 46 18 38 C18 30 25 25 25 17 C28 19 30 22 31 25 C32 20 33 16 32 11 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M31 27 C34 31 34 36 31 41 C28 37 28 31 31 27 Z" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        ICE:      `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.92"/><path d="M32 14 L32 50 M16.4 23 L47.6 41 M47.6 23 L16.4 41" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><polygon points="32,25 38.06,29.5 38.06,34.5 32,39 25.94,34.5 25.94,29.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
        WIND:     `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.92"/><path d="M18 25 C25 17 35 17 42 23 C37 23 33 26 30 30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M15 35 C23 28 35 28 46 35 C39 35 34 38 30 41" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M31 22 L36 32 L31 42 L26 32 Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
        EARTH:    `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><polygon points="32,10 49,20 49,43 32,54 15,43 15,20" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.95"/><path d="M18 43 L27 26 L34 34 L41 22 L46 43 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 17 L37 26 L32 35 L27 26 Z" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>`,
        WATER:    `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><path d="M32 10 C38 20 46 27 46 38 C46 47 40 53 32 53 C24 53 18 47 18 38 C18 27 26 20 32 10 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M20 37 C24 33 29 32 34 35 C38 38 42 38 46 34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="38" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`,
        SHADOW:   `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.9"/><path d="M38 16 C31 18 26 24 26 32 C26 40 31 46 38 48 C34 51 28 51 23 48 C17 44 14 38 14 31 C14 20 23 12 34 12 C35 13 37 14 38 16 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M42 21 L44 26 L49 28 L44 30 L42 35 L40 30 L35 28 L40 26 Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
        ELECTRIC: `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><polygon points="32,10 49,20 49,44 32,54 15,44 15,20" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.95"/><path d="M36 16 L27 31 L35 31 L28 47 L40 31 L32 31 L39 16 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        METAL:    `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.92"/><path d="M32 14 L38 22 L46 22 L40 28 L42 36 L32 30 L22 36 L24 28 L18 22 L26 22 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="32" cy="32" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`,
        UNDEAD:   `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.92"/><path d="M22 34 C22 22 28 14 32 14 C36 14 42 22 42 34 C42 38 40 40 38 40 L36 36 L34 40 L30 40 L28 36 L26 40 C24 40 22 38 22 34 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="27" cy="28" r="3.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="37" cy="28" r="3.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`,
        PSYCHIC:  `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.92"/><path d="M32 12 C40 12 46 18 46 26 C46 34 40 38 40 44 L24 44 C24 38 18 34 18 26 C18 18 24 12 32 12 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="32" cy="26" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`,
        NEUTRAL:  `<svg viewBox="0 0 64 64" class="sgl-element-svg" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.7"/><polygon points="32,14 46,32 32,50 18,32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
    };
    ELEMENT_SVG.STORM = ELEMENT_SVG.ELECTRIC;
    ELEMENT_SVG.MECH  = ELEMENT_SVG.METAL;

    function getElementSvg(element) {
        return ELEMENT_SVG[String(element).toUpperCase()] || ELEMENT_SVG.NEUTRAL;
    }

    // WebP delivery (self-contained; the landing page loads neither game.js nor
    // card-binder-visual.js). The legendary art is the heaviest thing here —
    // ~2.5 MB as PNG against ~0.5 MB as WebP — so prefer the twin and revert to
    // the original on any load error.
    // What matters is whether WebP *decodes*. The old probe asked a canvas to
    // *encode* WebP, which Safari never supports (it decodes WebP since iOS 14),
    // so every iPhone fell back to the multi-MB PNGs. Start from "supported" (the
    // stylesheets already use .webp unconditionally) and let a real decode probe
    // turn it off on a browser that cannot.
    let __landingWebp = true;
    (function probeWebpDecode() {
        try {
            const img = new Image();
            img.onload = () => { if (!img.width) __landingWebp = false; };
            img.onerror = () => { __landingWebp = false; };
            img.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
        } catch (e) {
            // No Image constructor (non-browser test harness): keep the default.
        }
    })();
    function landingWebpSupported() {
        return __landingWebp;
    }
    function landingImgAttrs(url) {
        const original = String(url || '');
        const preferred = landingWebpSupported()
            ? original.replace(/^(\/(?:img|assets)\/[^?#]+)\.(png|jpe?g)(\?[^#]*)?$/i, '$1.webp$3')
            : original;
        if (preferred === original) {
            return `src="${escapeAttr(original)}"`;
        }
        return `src="${escapeAttr(preferred)}" data-img-fallback="${escapeAttr(original)}" onerror="landingWebpFallback(this)"`;
    }
    // `data-img-fallback` lists the URLs to try after src, in order and
    // space-separated; the next is whichever follows the current src.
    function landingNextFallback(img) {
        const chain = String(img.getAttribute('data-img-fallback') || '').split(' ').filter(Boolean);
        return chain[chain.indexOf(img.getAttribute('src')) + 1] || null;
    }
    if (typeof window !== 'undefined' && !window.landingWebpFallback) {
        window.landingWebpFallback = function (img) {
            if (!img) {
                return;
            }
            const next = landingNextFallback(img);
            if (next) {
                img.setAttribute('src', next);
                return;
            }
            img.onerror = null;
        };
    }

    // Curated legendary copy. The live catalog supplies the real card art and
    // stats; the shipped loading art keeps the row painted when the API is away.
    const FEATURED_SIEGELINGS = [
        { id: 'pylord',       name: 'Pylord',       element: 'FIRE',  rarity: 'LEGENDARY', cardArtUrl: '/img/art/loading/pylord-landscape.webp',       description: 'A crown-forged fire titan that turns every linked ember into a decisive opening.' },
        { id: 'glaciemperor', name: 'Glaciemperor', element: 'ICE',   rarity: 'LEGENDARY', cardArtUrl: '/img/art/loading/glaciemperor-landscape.webp', description: 'An ancient ruler of the frostbound reaches, patient enough to freeze an entire board in place.' },
        { id: 'gymstone',     name: 'Gymstone',     element: 'EARTH', rarity: 'LEGENDARY', cardArtUrl: '/img/art/loading/gymstone-landscape.webp',     description: 'A living fortress of stone and root, built to hold the field when the battle turns.' },
        { id: 'aerovane',     name: 'Aerovane',     element: 'WIND',  rarity: 'LEGENDARY', cardArtUrl: '/img/art/loading/aerovane-landscape.webp',     description: 'A skyborne tactician whose shifting currents reward players who never stand still.' },
    ];

    // Keep the landing legendary row in the same order as the hub element filters.
    const LEGENDARY_ELEMENT_ORDER = [
        'FIRE', 'ICE', 'EARTH', 'WIND', 'WATER', 'ELECTRIC',
        'METAL', 'POISON', 'PSYCHIC', 'UNDEAD', 'LIGHT', 'SHADOW'
    ];
    const LEGENDARY_ELEMENT_RANK = new Map(LEGENDARY_ELEMENT_ORDER.map((element, index) => [element, index]));

    // Offline roster: shipped art only, so the card rows still move in a static
    // preview or while Cloud Run is cold.
    const ROSTER_FALLBACK = [
        { name: 'Applehead', element: 'EARTH', rarity: 'COMMON',   art: '/img/art/loading/applehead-portrait.webp',        description: 'The peaceful applehead, often found sleeping at the base of orchard trees.' },
        { name: 'Draco',     element: 'FIRE',  rarity: 'COMMON',   art: '/img/art/loading/dracos-portrait.webp',           description: 'A hatchling of the Draco brood, already breathing sparks.' },
        { name: 'Cacty',     element: 'EARTH', rarity: 'COMMON',   art: '/img/art/loading/cacty-earth-landscape.webp',     description: 'Adorable, until its razor thorns find you.' },
        { name: 'Bonoblade', element: 'EARTH', rarity: 'UNCOMMON', art: '/img/art/loading/bonoblade-ambush-landscape.webp', description: 'An ambusher that waits in the brush for a careless step.' },
    ].concat(FEATURED_SIEGELINGS.map((entry) => ({ name: entry.name, element: entry.element, rarity: entry.rarity, art: entry.cardArtUrl, description: entry.description })));

    // Art-first content. All three lists point at files that ship in the repo, so
    // the landing page stays fully painted even with the API unavailable (static
    // preview, cold Cloud Run, offline). `/img/art/loading/` is the same folder the
    // in-game art gallery scans, so anything dropped there can join these lists.
    const HERO_ART = [
        { id: 'fire-loading',  title: 'Emberwatch',      element: 'fire'  },
        { id: 'ice-peak',      title: 'The Ice Peak',    element: 'ice'   },
        { id: 'sky',           title: 'Skyward Reach',   element: 'wind'  },
        { id: 'apple-grove',   title: 'Apple Grove',     element: 'earth' },
        { id: 'water-beach',   title: 'Tidebreak Shore', element: 'water' },
        { id: 'dracos',        title: 'Draco Brood',     element: 'storm' },
    ];

    const ELEMENT_LANDS = [
        { key: 'FIRE',     label: 'Fire',     land: 'fire',     blurb: 'Burns Ice. Opens fast.' },
        { key: 'ICE',      label: 'Ice',      land: 'ice',      blurb: 'Freezes Wind. Holds ground.' },
        { key: 'WIND',     label: 'Wind',     land: 'wind',     blurb: 'Wears Earth. Never still.' },
        { key: 'EARTH',    label: 'Earth',    land: 'earth',    blurb: 'Smothers Fire. Outlasts all.' },
        { key: 'WATER',    label: 'Water',    land: 'water',    blurb: 'Drowns Fire and Ice alike.' },
        { key: 'ELECTRIC', label: 'Electric', land: 'electric', blurb: 'Splits Wind and Fire.' },
        { key: 'METAL',    label: 'Metal',    land: 'metal',    blurb: 'Cuts Earth and Wind.' },
        { key: 'POISON',   label: 'Poison',   land: 'poison',   blurb: 'Rots Ice and Earth.' },
        { key: 'PSYCHIC',  label: 'Psychic',  land: 'psychic',  blurb: 'Unravels Light.' },
        { key: 'SHADOW',   label: 'Shadow',   land: 'shadow',   blurb: 'Swallows Psychic.' },
        { key: 'LIGHT',    label: 'Light',    land: 'light',    blurb: 'Burns away the Undead.' },
        { key: 'UNDEAD',   label: 'Undead',   land: 'undead',   blurb: 'Creeps back through Shadow.' },
    ];

    // Offline fallback only. The live rail comes from the same trainer catalog the
    // game's loadout reads, so the cards carry real passives and actives; these
    // shipped cards keep the section painted (and readable) when the API is away.
    const SIEGE_KNIGHTS = [
        { name: 'Lady Pyla', element: 'FIRE',  tier: 'SiegeKnight', rarity: 'EPIC',      oncePerGame: true,  cardArtUrl: '/img/knights/lady-pyla-full-card.png', cardArtMode: 'FULL_CARD', passive: 'All Fire allies gain +2 attack damage', active: 'Deal 4 damage to all enemies' },
        { name: 'Lyria',     element: 'ICE',   tier: 'SiegeKnight', rarity: 'RARE',      oncePerGame: false, cardArtUrl: '/img/knights/lyria-full-card.png',     cardArtMode: 'FULL_CARD', passive: 'All Ice enemies lose 1 Speed', active: 'Grant an ally +3 Speed' },
        { name: 'Ser Airek', element: 'WIND',  tier: 'SiegeKnight', rarity: 'UNCOMMON',  oncePerGame: false, cardArtUrl: '/img/knights/ser-airek-full-card.png', cardArtMode: 'FULL_CARD', passive: 'All Wind allies gain +2 max HP', active: 'Grant a select row of allies +2 Shield' },
        { name: 'Aldera',    element: 'EARTH', tier: 'Raider',      rarity: 'RARE',      oncePerGame: false, cardArtUrl: '/img/knights/aldera-full-card.png',    cardArtMode: 'FULL_CARD', passive: 'All Earth allies gain +1 Damage', active: 'Grant a selected row of Earth allies +3 Speed' },
        { name: 'Cera',      element: 'WATER', tier: 'SiegeKnight', rarity: 'RARE',      oncePerGame: false, cardArtUrl: '/img/knights/cera-full-card.png',      cardArtMode: 'FULL_CARD', passive: 'All Water allies gain +2 max Health', active: 'Heal a selected row of allies +3' },
        { name: 'Squire Bob', element: 'NEUTRAL', tier: 'SiegeSquire', rarity: 'COMMON', oncePerGame: false, cardArtUrl: '/img/knights/squire-bob-full-card.png', cardArtMode: 'FULL_CARD', passive: 'Front Row allies gain +1 max Health', active: 'Heal 1 ally for 2' },
    ];

    const WORLD_ART = [
        { id: 'ember-burrow',  title: 'Ember Burrow',  element: 'fire'  },
        { id: 'ice-earth',     title: 'Frostfall',     element: 'ice'   },
        { id: 'air-battle',    title: 'Air Battle',    element: 'wind'  },
        { id: 'clawfloor',     title: 'Clawfloor',     element: 'earth' },
        { id: 'water-battle',  title: 'Water Battle',  element: 'water' },
        { id: 'electric',      title: 'Stormfield',    element: 'storm' },
        { id: 'light',         title: 'Hallowed Rise', element: 'ice'   },
        { id: 'void',          title: 'The Void',      element: 'storm' },
        { id: 'sand',          title: 'Sunken Sands',  element: 'earth' },
        { id: 'luvy',          title: 'Luvy Hollow',   element: 'love'  },
    ];

    // Seed lists above are the curated order and captions. The dashboard's art catalog (/api/art/loading) then decides
    // which of them still exist (a removed piece drops out), supplies the live file URL for each (a replaced file gets
    // a new URL or a `?v=` stamp so caches refresh), and adds pieces uploaded after these lists were written.
    const HERO_SEED = HERO_ART.slice();
    const WORLD_SEED = WORLD_ART.slice();
    let __artCatalog = null;

    function artUrl(id, orientation) {
        return `/img/art/loading/${id}-${orientation || 'landscape'}.webp`;
    }

    function stampedUrl(url, version) {
        if (!url || !version || /[?#]/.test(url)) return url;
        return `${url}?v=${version}`;
    }

    // URL for a list entry: the live catalog's file when known, else the shipped naming convention.
    function pieceUrl(art, orientation) {
        const live = orientation === 'portrait' ? art.portrait : art.landscape;
        return live || artUrl(art.id, orientation);
    }

    function loadArtCatalog() {
        if (!__artCatalog) {
            __artCatalog = fetch('/api/art/loading', { credentials: 'same-origin', cache: 'no-cache' })
                .then((response) => (response.ok ? response.json() : null))
                .catch(() => null);
        }
        return __artCatalog;
    }

    function applyArtCatalog(payload) {
        if (!payload || !Array.isArray(payload.art)) return false;
        const removed = new Set((payload.removed || []).map((id) => String(id).toLowerCase()));
        const live = new Map(payload.art.map((piece) => [String(piece.id).toLowerCase(), piece]));
        const withLive = (seed, requireFile) => seed
            .filter((entry) => !removed.has(entry.id.toLowerCase()))
            .map((entry) => {
                const piece = live.get(entry.id.toLowerCase());
                if (!piece) return requireFile ? null : { ...entry };
                return {
                    ...entry,
                    title: piece.title || entry.title,
                    landscape: stampedUrl(piece.landscape, piece.version),
                    portrait: stampedUrl(piece.portrait, piece.version)
                };
            })
            .filter(Boolean);
        const hero = withLive(HERO_SEED, false);
        const world = withLive(WORLD_SEED, false);
        // Pieces added from the dashboard since: show them after the curated tiles in the world marquee.
        const known = new Set(HERO_SEED.concat(WORLD_SEED).map((entry) => entry.id.toLowerCase()));
        payload.art
            .filter((piece) => piece.source === 'loading' && piece.hasLandscape && !piece.hidden && !known.has(String(piece.id).toLowerCase()))
            .slice(0, 10)
            .forEach((piece) => world.push({ id: piece.id, title: piece.title || piece.id, element: 'neutral', landscape: stampedUrl(piece.landscape, piece.version), portrait: stampedUrl(piece.portrait, piece.version) }));
        HERO_ART.length = 0; HERO_ART.push(...(hero.length ? hero : HERO_SEED));
        WORLD_ART.length = 0; WORLD_ART.push(...(world.length ? world : WORLD_SEED));
        return true;
    }

    const FLAVOR_LINES = [
        'Siegelings feed on raw elemental energy.',
        'A SiegeKnight never retreats from the arena.',
        'Element advantage changes everything.',
        'Every notch you link decides what spells you can cast.',
        'The crown belongs to whoever holds the field.',
        'Beware the silence between phases.'
    ];

    function rosterDescription(card) {
        const direct = String(card.description || '').trim();
        if (direct) return direct;
        const ability = card.ability?.description || card.abilities?.[0]?.description;
        if (ability) return String(ability);
        const move = card.moves?.find((entry) => entry && entry.description)?.description;
        if (move) return String(move);
        return `A ${String(card.element || 'neutral').toLowerCase()} Siegeling ready to shape your next battle.`;
    }

    function normalizeRosterCard(card) {
        return {
            ...card,
            name: String(card.name || 'Unknown Siegeling'),
            element: String(card.element || 'NEUTRAL').toUpperCase(),
            rarity: String(card.rarity || 'COMMON').toUpperCase(),
            art: String(card.cardArtUrl || ''),
            description: rosterDescription(card)
        };
    }

    // One catalog request feeds both the Siegeling roster and the SiegeKnight rail;
    // the payload carries `cardCatalog` and `trainers` together.
    let __gameOptions = null;
    // Evolution chips show the precursor's art, looked up by evolvesFromId.
    const __catalogById = new Map();

    function loadGameOptions() {
        if (!__gameOptions) {
            __gameOptions = fetch('/api/game/options', { credentials: 'same-origin' })
                .then((response) => {
                    if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
                    return response.json();
                })
                .then((payload) => {
                    (Array.isArray(payload?.cardCatalog) ? payload.cardCatalog : []).forEach((card) => {
                        if (card?.id) __catalogById.set(card.id, card);
                    });
                    return payload;
                });
        }
        return __gameOptions;
    }

    const PLACEMENT_FALLBACKS = {
        applehead: {
            id: 'applehead', name: 'Applehead', element: 'EARTH', rarity: 'COMMON', health: 14, speed: 2,
            cardArtUrl: '/img/art/loading/applehead-portrait.webp',
            notches: [
                { direction: 'TOP', element: 'EARTH' }, { direction: 'RIGHT', element: 'EARTH' },
                { direction: 'BOTTOM', element: 'EARTH' }, { direction: 'LEFT', element: 'EARTH' }
            ]
        },
        cacty: {
            id: 'cacty', name: 'Cacty', element: 'EARTH', rarity: 'COMMON', health: 13, speed: 3,
            cardArtUrl: '/img/art/loading/cacty-earth-landscape.webp',
            notches: [
                { direction: 'RIGHT', element: 'EARTH' }, { direction: 'LEFT', element: 'EARTH' },
                { direction: 'TOP_LEFT', element: 'EARTH' }
            ]
        },
        bonoblade: {
            id: 'bonoblade', name: 'Bonoblade', element: 'EARTH', rarity: 'UNCOMMON', health: 16, speed: 7,
            cardArtUrl: '/img/art/loading/bonoblade-ambush-landscape.webp',
            notches: [
                { direction: 'BOTTOM_RIGHT', element: 'EARTH' }, { direction: 'TOP', element: 'EARTH' },
                { direction: 'BOTTOM', element: 'EARTH' }, { direction: 'LEFT', element: 'EARTH' },
                { direction: 'TOP_LEFT', element: 'EARTH' }
            ]
        },
        draco: {
            id: 'draco', name: 'Draco', element: 'FIRE', rarity: 'COMMON', health: 9, speed: 5,
            cardArtUrl: '/img/art/loading/dracos-portrait.webp',
            notches: [
                { direction: 'LEFT', element: 'FIRE' }, { direction: 'TOP', element: 'FIRE' },
                { direction: 'RIGHT', element: 'FIRE' }
            ]
        }
    };

    // The demo draws the same binder card face as the roster rows, so its
    // notches sit exactly where the link line expects them.
    function placementCardFace(card) {
        return renderBinderFace({ ...card, description: rosterDescription(card) }, { thumbWidth: 320, eager: true });
    }

    async function bindPlacementDemo() {
        const demo = document.getElementById('placementDemo');
        const anchorHost = document.getElementById('placementAnchor');
        const target = document.getElementById('placementTarget');
        const hand = document.getElementById('placementHand');
        const feedback = document.getElementById('placementFeedback');
        const reset = document.getElementById('placementReset');
        if (!demo || !anchorHost || !target || !hand || !feedback || !reset) return;

        const cards = { ...PLACEMENT_FALLBACKS };
        try {
            const payload = await loadGameOptions();
            const catalog = Array.isArray(payload?.cardCatalog) ? payload.cardCatalog : [];
            Object.keys(cards).forEach((id) => {
                const live = catalog.find((card) => String(card?.id || '').toLowerCase() === id);
                if (live) cards[id] = { ...cards[id], ...live, id };
            });
        } catch (_ignored) {
            // Shipped artwork and canonical card values keep static previews interactive.
        }

        const anchor = cards.applehead;
        const choices = [cards.cacty, cards.bonoblade, cards.draco];
        let placed = null;
        let connected = false;
        let linkType = null;
        anchorHost.innerHTML = placementCardFace(anchor);
        scheduleDescriptionFit(anchorHost);
        hand.innerHTML = choices.map((card) => {
            const leftNotch = (Array.isArray(card.notches) ? card.notches : [])
                .find((notch) => String(notch?.direction || '').toUpperCase() === 'LEFT');
            const cardElement = String(leftNotch?.element || card.element || '').toUpperCase();
            const sameElement = cardElement === String(anchor.element || 'EARTH').toUpperCase();
            const linkLabel = !leftNotch ? 'No facing notch' : sameElement ? `${cardElement} energy link` : `Earth + ${cardElement} combo link`;
            const linkResult = !leftNotch ? 'No left notch to connect here.' : sameElement ? `Generates 1 ${cardElement} energy.` : 'Creates 1 combo energy.';
            return `
            <button class="placement-hand-card" type="button" data-placement-card="${escapeAttr(card.id)}"
                    aria-label="Place ${escapeAttr(card.name)} beside Applehead" aria-pressed="false">
                ${placementCardFace(card)}
                <span class="placement-choice-copy">
                    <strong>${escapeHtml(card.name)}</strong>
                    <span>${escapeHtml(linkLabel)}</span>
                    <small>${escapeHtml(linkResult)}</small>
                </span>
                <span class="placement-hand-action">Place card <b aria-hidden="true">→</b></span>
            </button>`;
        }).join('');
        scheduleDescriptionFit(hand);

        function resetDemo() {
            placed = null;
            connected = false;
            linkType = null;
            demo.dataset.state = 'ready';
            demo.style.removeProperty('--placement-link-left');
            demo.style.removeProperty('--placement-link-right');
            target.className = 'placement-board-slot is-target';
            target.setAttribute('aria-label', 'Open card slot');
            target.innerHTML = '<span class="placement-slot-plus" aria-hidden="true">+</span><span class="placement-slot-label">Place here</span>';
            feedback.innerHTML = 'Choose a card from your hand.';
            demo.querySelector('.placement-energy').textContent = '+1';
            reset.hidden = true;
            hand.querySelectorAll('[data-placement-card]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
        }

        function placeCard(card, button) {
            const anchorNotch = (Array.isArray(anchor.notches) ? anchor.notches : [])
                .find((notch) => String(notch?.direction || '').toUpperCase() === 'RIGHT');
            const cardNotch = (Array.isArray(card.notches) ? card.notches : [])
                .find((notch) => String(notch?.direction || '').toUpperCase() === 'LEFT');
            const anchorElement = String(anchorNotch?.element || anchor.element || 'EARTH').toUpperCase();
            const cardElement = String(cardNotch?.element || card.element || '').toUpperCase();
            connected = Boolean(anchorNotch && cardNotch);
            linkType = connected ? (anchorElement === cardElement ? 'energy' : 'combo') : null;
            placed = card;
            demo.dataset.state = connected ? (linkType === 'combo' ? 'combo' : 'connected') : 'blocked';
            demo.style.setProperty('--placement-link-left', `var(--element-${anchorElement.toLowerCase()})`);
            demo.style.setProperty('--placement-link-right', `var(--element-${cardElement.toLowerCase()})`);
            demo.querySelector('.placement-energy').textContent = linkType === 'combo' ? '' : '+1';
            target.className = `placement-board-slot is-target is-occupied is-placing${connected ? ' is-connected' : ''}`;
            target.setAttribute('aria-label', `${card.name} placed beside Applehead${linkType === 'combo' ? `, ${anchorElement} and ${cardElement} combo formed` : connected ? `, ${anchorElement} energy link formed` : ', notches do not link'}`);
            target.innerHTML = placementCardFace(card);
            scheduleDescriptionFit(target);
            // The entrance animation scales the card; measure again at rest.
            target.querySelector('.mulligan-card-slot')?.addEventListener('animationend', () => scheduleDescriptionFit(target), { once: true });
            feedback.innerHTML = linkType === 'combo'
                ? `<strong>${escapeHtml(anchorElement)} + ${escapeHtml(cardElement)} combo formed.</strong> It counts as 1 ${escapeHtml(anchorElement)} and 1 ${escapeHtml(cardElement)} for abilities and spells, and as 1 energy in the total.`
                : connected
                ? `<strong>${escapeHtml(anchorElement)} link formed.</strong> Applehead and ${escapeHtml(card.name)} generate 1 ${escapeHtml(anchorElement)} energy.`
                : `<strong>No link.</strong> ${escapeHtml(card.name)} needs a left-facing notch here.`;
            reset.hidden = false;
            hand.querySelectorAll('[data-placement-card]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        }

        hand.addEventListener('click', (event) => {
            const button = event.target.closest('[data-placement-card]');
            if (!button) return;
            const card = choices.find((entry) => entry.id === button.dataset.placementCard);
            if (card) placeCard(card, button);
        });
        reset.addEventListener('click', resetDemo);

        window.render_game_to_text = () => JSON.stringify({
            surface: 'landing-card-placement',
            coordinateSystem: 'two adjacent slots: Applehead on the left, chosen card on the right',
            anchor: anchor.name,
            placed: placed?.name || null,
            connected,
            linkType,
            status: feedback.textContent.trim()
        });
        if (!window.advanceTime) window.advanceTime = () => Promise.resolve();
    }

    // ── Binder card face ────────────────────────────────────────────────
    // The same markup card-binder-visual.js renderBinderCardTile produces for a
    // framed Siegeling (via game.js renderShowcaseCard), so css/card-face.css,
    // which is extracted from style.css, draws it identically. Kept local
    // because the landing page cannot afford to load game.js just for this.
    const FRAME_FAMILY = {
        FIRE: 'frame-fire-metal', METAL: 'frame-metal', EARTH: 'frame-earth', PSYCHIC: 'frame-psychic', POISON: 'frame-poison',
        ICE: 'frame-ice-water', WATER: 'frame-water', WIND: 'frame-air-electric', AIR: 'frame-air-electric', ELECTRIC: 'frame-electric',
        LIGHT: 'frame-light', SHADOW: 'frame-shadow', UNDEAD: 'frame-undead', NEUTRAL: 'frame-neutral'
    };
    const FRAME_RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
    const CARD_NOTCH_DIRECTIONS = ['TOP', 'TOP_RIGHT', 'RIGHT', 'BOTTOM_RIGHT', 'BOTTOM', 'BOTTOM_LEFT', 'LEFT', 'TOP_LEFT'];
    const ELEMENT_HEX = {
        FIRE: '#ff501e', EARTH: '#b48c50', WIND: '#96ffb4', WATER: '#3296ff', ICE: '#76e6ff', SHADOW: '#7832b4',
        ELECTRIC: '#ffe63c', METAL: '#a0aab4', UNDEAD: '#8c78a0', PSYCHIC: '#c896ff', POISON: '#7ecb4d', LIGHT: '#ffe59a', NEUTRAL: '#95a5a6'
    };
    // game.js getCompactSummaryInkPalette, Siegeling branch.
    const SUMMARY_INK = {
        FIRE:     ['#a8f4ff', '#fff7b0', '#dafbff', 'rgba(5, 18, 28, 0.94)'],
        EARTH:    ['#c8d7ff', '#fff0ac', '#e6ecff', 'rgba(13, 14, 27, 0.92)'],
        WIND:     ['#ffc1eb', '#f8ffb5', '#ffe0f6', 'rgba(22, 6, 24, 0.92)'],
        WATER:    ['#ffd59f', '#f8fff5', '#ffe8c9', 'rgba(25, 12, 4, 0.92)'],
        ICE:      ['#ffbd91', '#fff8d8', '#ffe2cf', 'rgba(28, 9, 3, 0.9)'],
        ELECTRIC: ['#cab8ff', '#fff8b8', '#e7ddff', 'rgba(16, 8, 35, 0.92)'],
        METAL:    ['#ffd1a5', '#f9fdff', '#ffe8d5', 'rgba(24, 13, 5, 0.9)'],
        PSYCHIC:  ['#c9ffba', '#fff7c4', '#e5ffde', 'rgba(6, 24, 5, 0.92)'],
        POISON:   ['#ffb8df', '#fff4b7', '#ffe0ef', 'rgba(25, 4, 15, 0.9)'],
        SHADOW:   ['#ffe889', '#f8fff4', '#fff4be', 'rgba(15, 9, 0, 0.94)'],
        UNDEAD:   ['#ddffae', '#fff1c6', '#f0ffd8', 'rgba(11, 22, 4, 0.92)'],
        // Pale cloud panel: dark ink, as game.js PALE_PANEL_INK_PALETTE.
        LIGHT:    ['#1b2231', '#8a4b06', '#3d4658', 'rgba(255, 255, 255, 0.85)']
    };
    const DEFAULT_INK = ['#e8f1ff', '#fff0a8', '#cfdcff', 'rgba(2, 8, 18, 0.92)'];

    function hasCardFrame(card) {
        return Boolean(FRAME_FAMILY[String(card?.element || '').toUpperCase()]);
    }

    function notchStyle(element) {
        const key = String(element || 'NEUTRAL').toUpperCase();
        return `--notch:${ELEMENT_HEX[key] || ELEMENT_HEX.NEUTRAL};--notch-icon:url('/img/notches/notch-${key.toLowerCase()}.webp?v=2');`;
    }

    // card-binder-visual.js buildArtTransformStyle: the dashboard's art crop.
    function cardArtTransform(card) {
        const num = (value) => (value === null || value === undefined || value === '' ? NaN : Number(value));
        const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
        const xPct = num(card.cardArtOffsetXPct);
        const yPct = num(card.cardArtOffsetYPct);
        const usePct = Number.isFinite(xPct) || Number.isFinite(yPct);
        const x = Number.isFinite(num(card.cardArtOffsetX)) ? num(card.cardArtOffsetX) : 0;
        const y = Number.isFinite(num(card.cardArtOffsetY)) ? num(card.cardArtOffsetY) : 0;
        const tx = usePct ? `${Number.isFinite(xPct) ? clamp(xPct, -200, 200) : 0}%` : `${x}px`;
        const ty = usePct ? `${Number.isFinite(yPct) ? clamp(yPct, -200, 200) : 0}%` : `${y}px`;
        const scale = Number.isFinite(num(card.cardArtScale)) ? clamp(num(card.cardArtScale), 0.25, 3) : 1;
        const rotation = Number.isFinite(num(card.cardArtRotation)) ? clamp(num(card.cardArtRotation), -180, 180) : 0;
        if (parseFloat(tx) === 0 && parseFloat(ty) === 0 && scale === 1 && !rotation) return '';
        return `transform:translate(${tx},${ty}) scale(${scale}) rotate(${rotation}deg);transform-origin:center center;`;
    }

    // Storage art is 1024x1536. A row of them decoded at full size is what got
    // the page killed and reloaded on iOS, so cards load a ready-made WebP cut
    // stored beside each art file under its download token (functions/
    // artThumbs.js) - a small static file, no server work, first visit or not -
    // then the art mirror, then the original. Same chain as game.js
    // sgArtThumbChain; keep the two in step.
    const STORAGE_ART_PREFIX = 'https://firebasestorage.googleapis.com/v0/b/siegelingstcgtesting.firebasestorage.app/o/';
    const ART_THUMB_WIDTHS = [160, 240, 320, 480, 640, 960];
    function storageThumbChain(url, width) {
        const original = String(url || '');
        if (!original.startsWith(STORAGE_ART_PREFIX)) return [];
        const mirror = `/api/cards/art-mirror?w=${width}&url=${encodeURIComponent(original)}`;
        const token = (original.match(/[?&]token=([0-9A-Za-z-]{8,64})(?:&|$)/) || [])[1];
        if (!token) return [mirror, original];
        const bucket = ART_THUMB_WIDTHS.find((w) => w >= width) || ART_THUMB_WIDTHS[ART_THUMB_WIDTHS.length - 1];
        return [`${STORAGE_ART_PREFIX}${encodeURIComponent(`art-thumbs/${token}/w${bucket}.webp`)}?alt=media&token=${token}`, mirror, original];
    }

    function thumbAttrs(url, width) {
        const chain = storageThumbChain(url, width);
        if (!chain.length) {
            return landingImgAttrs(String(url || ''));
        }
        return `src="${escapeAttr(chain[0])}" data-img-fallback="${escapeAttr(chain.slice(1).join(' '))}" onerror="landingWebpFallback(this)"`;
    }

    // The URLs thumbAttrs would try, in order.
    function artCandidates(url, width) {
        const original = String(url || '');
        if (!original) return [];
        const chain = storageThumbChain(original, width);
        if (chain.length) return chain;
        const preferred = (landingImgAttrs(original).match(/^src="([^"]*)"/) || [])[1];
        const decoded = preferred ? preferred.replace(/&amp;/g, '&').replace(/&quot;/g, '"') : original;
        return decoded === original ? [original] : [decoded, original];
    }

    if (typeof window !== 'undefined' && !window.landingEvoThumbFallback) {
        window.landingEvoThumbFallback = function (img) {
            if (!img) return;
            const next = landingNextFallback(img);
            if (next) {
                img.setAttribute('src', next);
                return;
            }
            const label = img.getAttribute('data-evo-label') || img.getAttribute('alt') || '';
            const node = document.createElement('span');
            node.className = 'card-corner-evo-name';
            node.textContent = label;
            const holder = img.closest('.card-corner-evo-thumb');
            if (holder) {
                holder.replaceWith(node);
            } else {
                img.replaceWith(node);
            }
        };
    }

    function evoThumbAttrs(url, width, label) {
        const original = String(url || '');
        const safeLabel = String(label || '');
        const chain = storageThumbChain(original, width);
        if (!chain.length) {
            return `src="${escapeAttr(original)}" data-evo-label="${escapeAttr(safeLabel)}" onerror="landingEvoThumbFallback(this)"`;
        }
        return `src="${escapeAttr(chain[0])}" data-img-fallback="${escapeAttr(chain.slice(1).join(' '))}" data-evo-label="${escapeAttr(safeLabel)}" onerror="landingEvoThumbFallback(this)"`;
    }

    // Only the transparent creature overlay reads at evolution-chip size.
    function evoSourceArt(card) {
        const source = __catalogById.get(card.evolvesFromId);
        return String(source?.cardArtMode || '').toUpperCase() === 'OVERLAY'
            ? String(source.cardArtUrl || '').trim() : '';
    }

    // The SP (special art) upload is stored as the holographic art. Mirrors
    // card-binder-visual.js withHolographicArt: REPLACE/OVERLAY SP art renders
    // through the standard template with its own placement. FULL_CARD SP art is
    // a whole pre-composited face, so those cards keep their standard art here.
    // Only the art changes; the landing deliberately shows no holo foil.
    function withSpArt(card) {
        const url = String(card?.holographicCardArtUrl || '').trim();
        const mode = String(card?.holographicCardArtMode || '').trim().toUpperCase();
        if (!url || (mode !== 'REPLACE' && mode !== 'OVERLAY')) return card;
        return {
            ...card,
            cardArtUrl: url,
            cardArtMode: mode,
            cardArtOffsetX: 0,
            cardArtOffsetY: 0,
            cardArtOffsetXPct: card.holographicCardArtOffsetXPct ?? 0,
            cardArtOffsetYPct: card.holographicCardArtOffsetYPct ?? 0,
            cardArtScale: card.holographicCardArtScale ?? 1,
            cardArtRotation: card.holographicCardArtRotation ?? 0
        };
    }

    function renderBinderFace(sourceCard, options) {
        const opts = options || {};
        const card = opts.spArt ? withSpArt(sourceCard) : sourceCard;
        const element = String(card.element || 'NEUTRAL').toUpperCase();
        const key = element.toLowerCase();
        const rarity = String(card.rarity || 'COMMON').toUpperCase();
        const frame = `${FRAME_FAMILY[element]} frame-rarity-${(FRAME_RARITIES.includes(rarity) ? rarity : 'COMMON').toLowerCase()}`;
        const notchMap = {};
        (Array.isArray(card.notches) ? card.notches : []).forEach((notch) => { if (notch?.direction) notchMap[String(notch.direction).toUpperCase()] = notch; });
        const notches = CARD_NOTCH_DIRECTIONS.map((dir) => {
            const notch = notchMap[dir];
            return notch
                ? `<div class="notch-dot ${escapeAttr(String(notch.element || element).toLowerCase())} notch-${dir}" style="${notchStyle(notch.element || element)}"></div><i class="notch-glow notch-${dir}" style="${notchStyle(notch.element || element)}"></i>`
                : `<div class="notch-dot notch-${dir}"></div>`;
        }).join('');
        const chips = [];
        const costAmount = Number(card.costAmount);
        if (card.costElement && costAmount > 0) {
            const shown = Math.min(costAmount, 4);
            let icons = '';
            for (let i = 0; i < shown; i += 1) icons += `<span class="card-summary-energy-icon" style="${notchStyle(card.costElement)}"></span>`;
            if (costAmount > shown) icons += `<span class="card-summary-energy-more">x${costAmount}</span>`;
            chips.push(`<div class="card-corner-chip card-corner-cost"><span class="card-summary-energy-icons energy-count-${Math.min(costAmount, 10)}">${icons}</span></div>`);
        }
        const evolvesFrom = String(card.evolvesFromName || '').trim()
            || String(card.evolvesFromId || '').split(/[-_\s]+/).filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join(' ');
        if (evolvesFrom) {
            // A card rendered from preloaded art (opts.loaded) shows the chip
            // image only if it loaded too; otherwise the name stands in.
            const sourceArt = opts.loaded ? (opts.loaded.evo || '') : evoSourceArt(card);
            const evoAttrs = opts.loaded ? `src="${escapeAttr(sourceArt)}"` : evoThumbAttrs(sourceArt, 64, evolvesFrom);
            const sourceHtml = sourceArt
                ? `<span class="card-corner-evo-thumb"><img ${evoAttrs} alt="${escapeAttr(evolvesFrom)}" decoding="async"></span>`
                : `<span class="card-corner-evo-name">${escapeHtml(evolvesFrom)}</span>`;
            chips.push(`<div class="card-corner-chip card-corner-evo" title="${escapeAttr(`Evolves from ${evolvesFrom}`)}"><span class="card-corner-evo-tag">Evo</span>${sourceHtml}</div>`);
        }
        const art = String(card.cardArtUrl || card.art || '');
        const transform = cardArtTransform(card);
        // REPLACE art is a full illustration tuned at the dashboard's cover fit,
        // the same crop game.js gives it (getCardArtMeta).
        const cropClass = String(card.cardArtMode || '').toUpperCase() === 'REPLACE' ? ' card-art-crop-illustration' : '';
        const ink = SUMMARY_INK[element] || DEFAULT_INK;
        const description = String(card.description || '').trim() || 'Description coming soon.';
        const stat = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : '-');
        const artAttrs = opts.loaded ? `src="${escapeAttr(opts.loaded.art)}"` : thumbAttrs(art, opts.thumbWidth || 320);
        // Preloaded art is already decoded in memory; lazy would ignore that copy
        // and hold the image back until it scrolls into view.
        const loading = opts.eager || opts.loaded ? 'eager' : 'lazy';
        // Held back until its creature art is ready (art-reveal.js), so the frame
        // never paints first with an empty art window.
        const pending = art && window.SieglingsArtReveal ? ` ${window.SieglingsArtReveal.PENDING}` : '';
        return `
            <div class="mulligan-card-slot binder-framed-slot${pending}">
                <div class="hand-card ${escapeAttr(key)} card-type-siegling mulligan-showcase binder-grid-showcase element-frame ${frame}">
                    <div class="hand-notches"><div class="notch-center"></div>${notches}</div>
                    <div class="hand-card-shell">
                        ${chips.join('')}
                        <div class="hand-card-header"><div class="card-title">${escapeHtml(card.name)}</div><div class="card-label">SIEGLING / ${escapeHtml(element.charAt(0) + element.slice(1).toLowerCase())}</div></div>
                        <div class="card-art card-art-preview${cropClass}">${art ? `<img ${artAttrs} alt="" loading="${loading}" decoding="async"${transform ? ` style="${transform}"` : ''}>` : ''}</div>
                        <div class="hand-card-body">
                            <div class="card-stat-pills"><span class="card-stat-pill card-stat-pill-hp">HP: ${stat(card.health)}</span><span class="card-stat-pill card-stat-pill-spd">SPD: ${stat(card.speed)}</span></div>
                            <div class="card-summary-list card-summary-description-list" style="--summary-ink:${ink[0]};--summary-strong:${ink[1]};--summary-muted:${ink[2]};--summary-shadow:${ink[3]}"><div class="card-summary-description">${escapeHtml(description)}</div></div>
                        </div>
                    </div>
                </div>
            </div>`;
    }

    // Scale the binder face off its rendered width (slots are often well under
    // the 146px binder default), then keep the name on one line so it cannot
    // mid-word wrap ("Applehea / d") the way overflow-wrap:anywhere does.
    function fitCardTitle(card) {
        const slot = card.closest('.mulligan-card-slot');
        if (slot) {
            const faceWidth = slot.clientWidth || card.clientWidth;
            if (faceWidth) {
                const slotSize = Math.min(15, Math.max(9, faceWidth * 0.12));
                slot.style.fontSize = `${slotSize.toFixed(2)}px`;
            }
        }
        const title = card.querySelector('.card-title');
        if (!title) return;
        title.style.fontSize = '';
        title.style.whiteSpace = 'nowrap';
        title.style.overflowWrap = 'normal';
        title.style.textWrap = 'nowrap';
        const width = title.clientWidth;
        if (!width) return;
        let size = parseFloat(window.getComputedStyle(title).fontSize) || 12;
        const minPx = Math.max(5.5, size * 0.55);
        let guard = 24;
        while (title.scrollWidth > width + 0.5 && size > minPx && guard-- > 0) {
            size = Math.max(minPx, size * 0.94);
            title.style.fontSize = `${size.toFixed(2)}px`;
        }
    }

    // Description fit: every card prints its whole description. Same binary
    // search as game.js fitFramedSummaryList, but with a lower floor, because
    // the binder's 7px floor still clips the longest lore on a phone-sized
    // card. The ceiling scales with the card, so short text on a big
    // legendary card reads larger instead of leaving the panel half empty.
    const DESCRIPTION_FLOOR_PX = 3;
    function fitCardDescription(card, memo) {
        const body = card.querySelector('.hand-card-body');
        const list = card.querySelector('.card-summary-list');
        const text = card.querySelector('.card-summary-description');
        if (!body || !list || !text || !body.clientHeight || !list.clientWidth) return;
        // Clones in a marquee row are the same card at the same width; measure once.
        const key = `${Math.round(card.clientWidth)}|${text.textContent}`;
        if (memo && memo.has(key)) {
            const [size, lineHeight, maxHeight, overflow, display, clamp] = memo.get(key);
            list.style.fontSize = size;
            text.style.lineHeight = lineHeight;
            text.style.maxHeight = maxHeight;
            text.style.overflow = overflow;
            text.style.display = display;
            text.style.webkitBoxOrient = display ? 'vertical' : '';
            text.style.webkitLineClamp = clamp;
            return;
        }
        list.style.fontSize = '';
        text.style.lineHeight = '';
        text.style.maxHeight = '';
        text.style.overflow = '';
        text.style.display = '';
        text.style.webkitLineClamp = '';
        const maxPx = Math.min(14, Math.max(7, card.clientWidth * 0.075));
        // The painted panel runs down behind the bottom notch row, so fitting
        // the panel alone lets the last lines sit under the sockets - worst at
        // the centre one. As in the binder (home-redesign.js fitOneDescription),
        // the text must also end above the highest bottom socket, with a
        // clearance that scales with the card.
        const sockets = [...card.querySelectorAll('.notch-dot.notch-BOTTOM, .notch-dot.notch-BOTTOM_LEFT, .notch-dot.notch-BOTTOM_RIGHT')];
        const clearance = Math.max(2, card.clientWidth * 0.015);
        const socketLine = () => (sockets.length ? Math.min(...sockets.map((dot) => dot.getBoundingClientRect().top)) - clearance : Infinity);
        // The list clips internally (overflow hidden), so check its own overflow
        // as well as the body's.
        const fits = () => body.scrollHeight <= body.clientHeight + 0.5
            && list.scrollHeight <= list.clientHeight + 0.5
            && text.getBoundingClientRect().bottom <= socketLine() + 0.25;
        const search = () => {
            let lo = DESCRIPTION_FLOOR_PX;
            let hi = maxPx;
            let best = DESCRIPTION_FLOOR_PX;
            for (let i = 0; i < 10; i += 1) {
                const mid = (lo + hi) / 2;
                list.style.fontSize = `${mid}px`;
                if (fits()) { best = mid; lo = mid; } else { hi = mid; }
            }
            // Round down: rounding the boundary size up can tip it back over.
            let size = Math.floor(best * 100) / 100;
            list.style.fontSize = `${size}px`;
            while (!fits() && size > DESCRIPTION_FLOOR_PX) {
                size = Math.max(DESCRIPTION_FLOOR_PX, size - 0.1);
                list.style.fontSize = `${size.toFixed(2)}px`;
            }
            return fits();
        };
        // Tighter leading buys a size step before the text has to shrink further.
        if (!search()) {
            text.style.lineHeight = '1.12';
            if (!search()) {
                // Even the floor runs into the sockets: clamp to the lines that fit
                // above them rather than draw over the frame.
                const room = socketLine() - text.getBoundingClientRect().top;
                const lineHeight = parseFloat(window.getComputedStyle(text).lineHeight) || 4;
                text.style.maxHeight = `${Math.max(lineHeight, room).toFixed(1)}px`;
                text.style.overflow = 'hidden';
                text.style.display = '-webkit-box';
                text.style.webkitBoxOrient = 'vertical';
                text.style.webkitLineClamp = String(Math.max(1, Math.floor(room / lineHeight)));
            }
        }
        if (memo) memo.set(key, [list.style.fontSize, text.style.lineHeight, text.style.maxHeight, text.style.overflow, text.style.display, text.style.webkitLineClamp]);
    }

    function fitCardDescriptions(root) {
        if (!root) return;
        const memo = new Map();
        root.querySelectorAll('.binder-framed-slot .hand-card').forEach((card) => {
            fitCardTitle(card);
            fitCardDescription(card, memo);
        });
    }

    // Cards are fitted after layout, again once web fonts settle (metrics
    // change), and on resize, since card widths are viewport-relative.
    const fitRoots = new Set();
    let fitFrame = null;
    function scheduleDescriptionFit(root) {
        if (root) fitRoots.add(root);
        if (fitFrame != null) window.cancelAnimationFrame(fitFrame);
        fitFrame = window.requestAnimationFrame(() => {
            fitFrame = null;
            fitRoots.forEach(fitCardDescriptions);
        });
    }
    document.fonts?.ready?.then(() => scheduleDescriptionFit());
    let fitResizeTimer = null;
    window.addEventListener('resize', () => {
        window.clearTimeout(fitResizeTimer);
        fitResizeTimer = window.setTimeout(() => scheduleDescriptionFit(), 160);
    });

    // Auto-drifting card rows. A real overflow scroller (not a CSS transform) so a
    // thumb swipe or trackpad flick still browses it; the drift pauses while the
    // player is touching, hovering or focused inside, and resumes a moment after.
    // The content is rendered twice and the position wraps by one copy's width,
    // so the row never runs out.
    function bindAutoScroll(row, options) {
        const opts = options || {};
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reducedMotion || !row.children.length) return;
        const reverse = row.hasAttribute('data-marquee-reverse');
        const speed = opts.speed || 28; // px per second
        let period = 0;
        let pos = 0;
        let pausedUntil = 0;
        let hovering = false;
        let visible = false;
        let last = 0;
        let lastSet = -1;

        // Rows that mark their copies (the roster may need more than one copy
        // to cover a wide screen) wrap at the first copy; the rest are two
        // equal halves.
        function measure() {
            const first = row.children[0];
            const twin = row.querySelector('[data-marquee-clone]') || row.children[row.children.length / 2];
            period = first && twin ? twin.offsetLeft - first.offsetLeft : 0;
        }
        function wrap(value) {
            if (period <= 0) return value;
            return ((value % period) + period) % period;
        }
        function hold(ms) { pausedUntil = performance.now() + ms; }

        measure();
        // keepPosition: the row was already on screen (and maybe swiped) before
        // it started moving, so a jump to a new offset would show.
        pos = opts.keepPosition ? wrap(row.scrollLeft) : (reverse ? period * 0.6 : 0);
        row.scrollLeft = pos;

        row.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') hovering = true; });
        row.addEventListener('pointerleave', () => { hovering = false; });
        row.addEventListener('pointerdown', () => hold(3200));
        row.addEventListener('touchstart', () => hold(3200), { passive: true });
        row.addEventListener('wheel', () => hold(2400), { passive: true });
        row.addEventListener('focusin', () => hold(6000));
        // Any scroll we did not cause is the player browsing: adopt their position.
        row.addEventListener('scroll', () => {
            if (Math.abs(row.scrollLeft - lastSet) > 2) {
                pos = row.scrollLeft;
                hold(2400);
            }
        }, { passive: true });
        window.addEventListener('resize', measure);
        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entries) => { visible = entries.some((entry) => entry.isIntersecting); }).observe(row);
        } else {
            visible = true;
        }

        function tick(now) {
            const dt = last ? Math.min(64, now - last) : 16;
            last = now;
            if (visible && !hovering && !document.hidden && now >= pausedUntil && period > 0) {
                pos = wrap(pos + (reverse ? -1 : 1) * speed * dt / 1000);
                row.scrollLeft = pos;
                lastSet = row.scrollLeft;
            }
            window.requestAnimationFrame(tick);
        }
        window.requestAnimationFrame(tick);
    }

    // Renders items twice for the seamless wrap; the second copy is hidden from
    // assistive tech and the tab order so each card is announced once.
    function fillMarquee(row, items, markup) {
        row.innerHTML = items.map((item, i) => markup(item, i, false)).join('')
            + items.map((item, i) => markup(item, i, true)).join('');
    }

    // The full roster comes from the same live catalog used by the deck builder.
    async function loadRosterEntries() {
        try {
            const payload = await loadGameOptions();
            const cards = Array.isArray(payload?.cardCatalog) ? payload.cardCatalog : [];
            const entries = cards
                .filter((card) => String(card?.type || '').toUpperCase() === 'SIEGLING' && String(card?.cardArtUrl || '').trim() && hasCardFrame(card))
                .map(normalizeRosterCard);
            if (entries.length) return { entries, live: true };
        } catch (_ignored) {
            // A static preview or an unavailable API still presents the curated fallback.
        }
        return { entries: ROSTER_FALLBACK.map((entry) => ({ ...entry })), live: false };
    }

    // The landing page shows a sample, not the catalog: a few per element, one
    // of each rarity where the element has it, so every element is represented
    // and the page loads two dozen cards instead of every Siegeling. Legendaries
    // have their own section below.
    const ROSTER_PER_ELEMENT = 4;
    const ROSTER_RARITY_ORDER = ['EPIC', 'RARE', 'UNCOMMON', 'COMMON'];
    function pickRosterShowcase(entries) {
        const byElement = new Map();
        entries.forEach((entry) => {
            if (entry.rarity === 'LEGENDARY') return;
            if (!byElement.has(entry.element)) byElement.set(entry.element, []);
            byElement.get(entry.element).push(entry);
        });
        const groups = [...byElement.values()].map((list) => {
            const chosen = [];
            ROSTER_RARITY_ORDER.forEach((rarity) => {
                const pick = list.find((entry) => entry.rarity === rarity);
                if (pick) chosen.push(pick);
            });
            list.forEach((entry) => { if (!chosen.includes(entry)) chosen.push(entry); });
            return chosen.slice(0, ROSTER_PER_ELEMENT);
        });
        // Round-robin across elements, alternating each element's row from one
        // round to the next, so both rows carry every element.
        const picks = [];
        for (let round = 0; round < ROSTER_PER_ELEMENT; round++) {
            groups.forEach((group, g) => { if (group[round]) picks.push({ entry: group[round], row: (g + round) % 2 }); });
        }
        return picks;
    }

    // Resolves with the first candidate that actually decodes, or null. The
    // Image objects are kept so the browser keeps the decoded art in memory for
    // the <img> that follows.
    const rosterArtKeep = [];
    function preloadFirst(candidates) {
        return candidates.reduce((chain, src) => chain.then((found) => found || new Promise((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
                rosterArtKeep.push(img);
                const decoded = typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
                decoded.then(() => resolve(src));
            };
            img.onerror = () => resolve(null);
            img.src = src;
        })), Promise.resolve(null));
    }

    /* Cards join the rows as their art arrives, each fading in, instead of every
       slot being laid out up front and filling in out of order. A row holds still
       while it fills, then gains its wrap copies and starts drifting. Anything
       still loading at the deadline is left out rather than shown half-drawn. */
    const ROSTER_FILL_DEADLINE_MS = 6000;
    const ROSTER_ARRIVAL_GAP_MS = 70;

    function fillRosterRow(row, items, entries, cardMarkup, onReady) {
        // landing.css reserves the row's height, so nothing below shifts as
        // the first card lands.
        const memo = new Map();
        row.innerHTML = '';
        const arrived = [];
        const queue = [];
        let flushing = false;
        let closed = false;
        let settled = 0;
        let resolveDone;
        const done = new Promise((resolve) => { resolveDone = resolve; });

        function place(item, loaded, clone) {
            const holder = document.createElement('div');
            holder.innerHTML = cardMarkup(item, loaded, clone).trim();
            const card = holder.firstElementChild;
            card.classList.add('is-arriving');
            card.addEventListener('animationend', function arrivedEnd(event) {
                if (event.target !== card) return;
                card.classList.remove('is-arriving');
                card.removeEventListener('animationend', arrivedEnd);
            });
            row.appendChild(card);
            const face = card.querySelector('.binder-framed-slot .hand-card');
            if (face) fitCardDescription(face, memo);
            return card;
        }
        function flush() {
            if (!queue.length) {
                flushing = false;
                if (closed) resolveDone();
                return;
            }
            flushing = true;
            const next = queue.shift();
            arrived.push(next);
            place(next.item, next.loaded, false);
            window.setTimeout(flush, ROSTER_ARRIVAL_GAP_MS);
        }
        function close() {
            if (closed) return;
            closed = true;
            if (!flushing) resolveDone();
        }
        items.forEach((item) => {
            const entry = entries[item];
            const evo = evoSourceArt(entry);
            const evoLoad = evo ? preloadFirst(artCandidates(evo, 64)) : Promise.resolve(null);
            // The evolution chip is a garnish: it gets a short grace period once
            // the creature has loaded, then the chip shows the name instead.
            preloadFirst(artCandidates(entry.art, 320)).then((art) => (art
                ? Promise.race([evoLoad, new Promise((resolve) => window.setTimeout(resolve, 400, null))])
                : null).then((evoArt) => [art, evoArt])).then(([art, evoArt]) => {
                settled += 1;
                if (!closed && art) {
                    queue.push({ item, loaded: { art, evo: evoArt } });
                    if (!flushing) flush();
                }
                if (settled === items.length) close();
            });
        });
        window.setTimeout(close, ROSTER_FILL_DEADLINE_MS);

        return done.then(() => {
            if (!arrived.length) {
                row.hidden = true;
                return;
            }
            // Copies to wrap on: enough that one full copy plus the visible
            // width is always laid out, however wide the screen.
            const first = row.firstElementChild;
            const last = row.lastElementChild;
            const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
            const period = last.offsetLeft + last.offsetWidth + gap - first.offsetLeft;
            const copies = Math.max(1, Math.ceil(row.clientWidth / Math.max(1, period)));
            for (let c = 0; c < copies; c++) {
                arrived.forEach(({ item, loaded }, i) => {
                    const card = place(item, loaded, true);
                    if (c === 0 && i === 0) card.setAttribute('data-marquee-clone', '');
                });
            }
            onReady();
        });
    }

    async function bindRosterMarquee() {
        const rowA = document.getElementById('rosterMarqueeA');
        const rowB = document.getElementById('rosterMarqueeB');
        const spotlight = document.getElementById('rosterSpotlight');
        if (!rowA || !rowB) return;
        const roster = await loadRosterEntries();
        // The offline fallback is already a short curated list; sample only the
        // live catalog.
        const showcase = roster.live ? pickRosterShowcase(roster.entries) : [];
        const picks = showcase.length ? showcase : roster.entries.map((entry, i) => ({ entry, row: i % 2 }));
        if (!picks.length) return;
        const entries = picks.map((pick) => pick.entry);
        const rows = [[], []];
        picks.forEach((pick, i) => rows[entries.length < 8 ? 0 : pick.row].push(i));
        if (!rows[1].length) rows[1] = rows[0].slice().reverse();

        const markup = (index, loaded, clone) => `
            <button class="marquee-card" type="button" data-roster-index="${index}"${clone ? ' aria-hidden="true" tabindex="-1"' : ''}
                    aria-label="Meet ${escapeAttr(entries[index].name)}">
                ${renderBinderFace(entries[index], { thumbWidth: 320, loaded })}
            </button>`;
        [rowA, rowB].forEach((row, r) => {
            fillRosterRow(row, rows[r], entries, markup, () => {
                scheduleDescriptionFit(row);
                bindAutoScroll(row, { speed: row === rowA ? 30 : 24, keepPosition: true });
            });
        });

        function show(index) {
            if (!spotlight) return;
            const entry = entries[index];
            const key = String(entry.element || 'NEUTRAL').toLowerCase();
            spotlight.hidden = false;
            spotlight.style.setProperty('--roster-color', `var(--element-${key}, #aeeaff)`);
            spotlight.innerHTML = `
                <img class="roster-spotlight-art" ${thumbAttrs(entry.art, 240)} alt="">
                <div class="roster-spotlight-copy">
                    <span class="roster-element">${escapeHtml(entry.element)} · ${escapeHtml(entry.rarity || 'Siegeling')}</span>
                    <h3>${escapeHtml(entry.name)}</h3>
                    <p>${escapeHtml(entry.description)}</p>
                </div>
                <button class="roster-spotlight-close" type="button" aria-label="Close ${escapeAttr(entry.name)}">×</button>`;
            spotlight.querySelector('.roster-spotlight-close')?.addEventListener('click', () => { spotlight.hidden = true; });
            [rowA, rowB].forEach((row) => row.querySelectorAll('[data-roster-index]').forEach((button) => {
                button.classList.toggle('is-active', Number(button.dataset.rosterIndex) === index);
            }));
        }
        [rowA, rowB].forEach((row) => {
            row.addEventListener('click', (event) => {
                const button = event.target.closest('[data-roster-index]');
                if (button) show(Number(button.dataset.rosterIndex));
            });
        });
    }

    // Legendary cards are shown as cards: live catalog art and stats where the
    // API answers, the curated copy for the words either way.
    // One-line pitches for legends outside the curated four, written from their
    // kits. Keyed by lower-case name: Zeel's catalog id is a placeholder.
    const LEGENDARY_PITCHES = {
        zeel: 'A storm serpent whose lightning chains from one foe to every enemy linked beside it.',
        conchious: 'The Defender of the Seas, raising living reefs that shield every ally on the tide line.'
    };

    // Any legend without a written pitch still gets a line: the first sentence
    // of its own text, cut at a word boundary so it stays a summary.
    function legendaryPitch(card, curated) {
        if (curated?.description) return curated.description;
        const written = LEGENDARY_PITCHES[String(card.name || '').trim().toLowerCase()];
        if (written) return written;
        const text = String(card.description || '').trim();
        const sentence = (text.match(/^[^.!?]+[.!?]/) || [text])[0].trim();
        if (sentence.length <= 110) return sentence;
        return `${sentence.slice(0, 107).replace(/\s+\S*$/, '')}…`;
    }

    async function renderLegendaryRow() {
        const host = document.getElementById('legendaryRow');
        if (!host) return;
        let legends = FEATURED_SIEGELINGS.map((entry) => ({ ...entry, pitch: entry.description }));
        try {
            const payload = await loadGameOptions();
            const live = (Array.isArray(payload?.cardCatalog) ? payload.cardCatalog : [])
                .filter((card) => String(card?.type || '').toUpperCase() === 'SIEGLING'
                    && String(card?.rarity || '').toUpperCase() === 'LEGENDARY'
                    && String(card?.cardArtUrl || '').trim()
                    && hasCardFrame(card));
            if (live.length) {
                // The card face prints the catalog text, as the binder does; the
                // curated line rides underneath as the pitch.
                legends = live.map((card) => {
                    const curated = FEATURED_SIEGELINGS.find((entry) => entry.id === String(card.id || '').toLowerCase());
                    const description = rosterDescription(card);
                    return { ...card, description, pitch: legendaryPitch({ ...card, description }, curated) };
                });
                // Match the hub's element filter order, which keeps Neutral last.
                legends.sort((a, b) => {
                    const elementRank = (card) => {
                        const element = String(card.element || '').toUpperCase();
                        if (element === 'NEUTRAL') return Number.MAX_SAFE_INTEGER;
                        return LEGENDARY_ELEMENT_RANK.get(element) ?? LEGENDARY_ELEMENT_ORDER.length;
                    };
                    const rank = (card) => { const i = FEATURED_SIEGELINGS.findIndex((entry) => entry.id === String(card.id || '').toLowerCase()); return i < 0 ? 99 : i; };
                    return elementRank(a) - elementRank(b) || rank(a) - rank(b);
                });
            }
        } catch (_ignored) {
            // Shipped art keeps the legendary row painted offline.
        }
        host.innerHTML = legends.map((card) => `
            <article class="legendary-card" aria-label="${escapeAttr(card.name)}, legendary ${escapeAttr(card.element)} Siegeling">
                ${renderBinderFace(card, { thumbWidth: 480, spArt: true })}
                ${card.pitch ? `<p>${escapeHtml(card.pitch)}</p>` : ''}
            </article>`).join('');
        scheduleDescriptionFit(host);
    }

    // ── Rarity and finish showcase ───────────────────────────────────────
    // Five Siegelings, one per rarity tier, in their own frames. The finish
    // picker re-dresses the same five the way the game draws each finish
    // (card-binder-visual.js holographicClass/renderFinishOverlay): Holo is a
    // sheen over the standard art; SP and up swap in the SP art. Bounties
    // mirror GameState.defeatBounty.
    const RARITY_SHOWCASE_IDS = ['cacty', 'gagglestand', 'dracoil', 'lumina', 'conchious'];
    const RARITY_INFO = {
        COMMON: { label: 'Common', bounty: 5 },
        UNCOMMON: { label: 'Uncommon', bounty: 6 },
        RARE: { label: 'Rare', bounty: 7 },
        EPIC: { label: 'Epic', bounty: 8 },
        LEGENDARY: { label: 'Legendary', bounty: 10 }
    };
    const GOLD_CARD_OVERLAY = '<div class="card-gold-finish" aria-hidden="true"><i class="card-gold-frame"></i><i class="card-gold-sheen"></i></div>';
    const GOLD_CAST_OVERLAY = '<div class="card-holo-gold-finish" aria-hidden="true"><i class="card-holo-gold-tint"></i><i class="card-holo-gold-warm"></i><i class="card-gold-sheen"></i><i class="card-holo-gold-rim"></i></div>';
    const CARD_FINISHES = [
        { id: 'STANDARD', label: 'Standard', blurb: 'The printed card.', spArt: false, cardClass: '', overlay: '' },
        { id: 'HOLO', label: 'Holo', blurb: 'A holographic sheen over the standard art.', spArt: false,
            cardClass: ' is-holo-plain', overlay: '<div class="card-holo-plain-overlay" aria-hidden="true"></div>' },
        { id: 'SP', label: 'SP', blurb: 'Special art: a new illustration of the card.', spArt: true, cardClass: '', overlay: '' },
        { id: 'HSP', label: 'HSP', blurb: 'Special art under full rainbow foil.', spArt: true,
            cardClass: ' is-holographic', overlay: '<div class="card-holographic-overlay" aria-hidden="true"></div>' },
        { id: 'GOLD', label: 'Gold', blurb: 'The standard art on a polished gold card.', spArt: false,
            cardClass: ' is-holographic is-gold-finish', overlay: GOLD_CARD_OVERLAY },
        { id: 'CARAT', label: 'CARAT', blurb: 'The standard art with the whole card cast in gold leaf, notches included.', spArt: false,
            cardClass: ' is-holographic is-holo-gold-finish', overlay: GOLD_CAST_OVERLAY },
        { id: 'GSP', label: 'GSP', blurb: 'Special art on a polished gold card.', spArt: true,
            cardClass: ' is-holographic is-gold-finish', overlay: GOLD_CARD_OVERLAY },
        { id: 'GSPX', label: 'GSPx', blurb: 'Special art with the whole card cast in gold leaf, notches included — a link still flares gold.', spArt: true,
            cardClass: ' is-holographic is-holo-gold-finish', overlay: GOLD_CAST_OVERLAY }
    ];

    // "GSPx" prints its x small and lower-case. Takes escaped HTML.
    function smallFinishX(html) {
        return String(html).replace(/\bGSPx\b/g, '<span class="finish-gspx">GS<span class="finish-p">P</span><small class="finish-x">x</small></span>');
    }

    // The finish wraps renderBinderFace's markup: its class goes on the card
    // face and its overlay is the face's last child, as game.js draws it.
    function renderFinishedFace(card, finish) {
        const html = renderBinderFace(card, { thumbWidth: 320, spArt: finish.spArt });
        if (!finish.cardClass && !finish.overlay) return html;
        const marker = 'class="hand-card ';
        const at = html.indexOf(marker);
        const withClass = `${html.slice(0, at + marker.length)}${finish.cardClass.trim()} ${html.slice(at + marker.length)}`;
        const end = withClass.lastIndexOf('</div>', withClass.lastIndexOf('</div>') - 1);
        return `${withClass.slice(0, end)}${finish.overlay}${withClass.slice(end)}`;
    }

    async function renderRarityRow() {
        const host = document.getElementById('rarityRow');
        const picker = document.getElementById('finishPicker');
        const blurb = document.getElementById('finishBlurb');
        if (!host || !picker) return;
        let cards = [];
        try {
            const payload = await loadGameOptions();
            const catalog = Array.isArray(payload?.cardCatalog) ? payload.cardCatalog : [];
            cards = RARITY_SHOWCASE_IDS
                .map((id) => catalog.find((card) => String(card?.id || '').toLowerCase() === id))
                .filter((card) => card && String(card.cardArtUrl || '').trim() && hasCardFrame(card))
                .map((card) => ({ ...card, description: rosterDescription(card) }));
        } catch (_ignored) {
            // No catalog, no cards to dress: the section stays out of the way below.
        }
        const section = host.closest('section');
        if (!cards.length) {
            if (section) section.hidden = true;
            return;
        }

        let current = CARD_FINISHES[0];
        const paint = () => {
            host.innerHTML = cards.map((card) => {
                const tier = RARITY_INFO[String(card.rarity || '').toUpperCase()] || RARITY_INFO.COMMON;
                return `
                <article class="rarity-card rarity-${String(card.rarity || 'common').toLowerCase()}" aria-label="${escapeAttr(`${card.name}, ${tier.label}, ${current.label} finish`)}">
                    ${renderFinishedFace(card, current)}
                    <h3>${escapeHtml(tier.label)}</h3>
                    <p>Bounty ${tier.bounty}</p>
                </article>`;
            }).join('');
            if (blurb) blurb.innerHTML = smallFinishX(escapeHtml(`${current.label}: ${current.blurb}`));
            picker.querySelectorAll('.finish-chip').forEach((chip) => {
                const on = chip.dataset.finish === current.id;
                chip.classList.toggle('is-active', on);
                chip.setAttribute('aria-checked', on ? 'true' : 'false');
                chip.tabIndex = on ? 0 : -1;
            });
            scheduleDescriptionFit(host);
        };
        picker.innerHTML = CARD_FINISHES.map((finish) =>
            `<button type="button" class="finish-chip finish-${finish.id.toLowerCase()}" role="radio" data-finish="${finish.id}">${smallFinishX(escapeHtml(finish.label))}</button>`
        ).join('');
        const select = (id, focus) => {
            const next = CARD_FINISHES.find((finish) => finish.id === id);
            if (!next || next === current) return;
            current = next;
            paint();
            if (focus) picker.querySelector(`[data-finish="${id}"]`)?.focus();
        };
        picker.addEventListener('click', (event) => {
            const chip = event.target.closest('.finish-chip');
            if (chip) select(chip.dataset.finish, false);
        });
        // Radio-group arrows: move the selection along the chips.
        picker.addEventListener('keydown', (event) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const index = CARD_FINISHES.indexOf(current);
            select(CARD_FINISHES[(index + step + CARD_FINISHES.length) % CARD_FINISHES.length].id, true);
        });
        paint();
    }

    // ── Hero art stage ────────────────────────────────────────────────────
    // The first decoded slide fades in with the wallpaper behind the stage.
    // Subsequent slides cross-fade on the two stage layers.
    function bindHeroArtStage() {
        const stage = document.getElementById('heroArtStage');
        if (!stage || !HERO_ART.length) return;
        const caption = document.getElementById('heroArtCaption');
        const root = document.documentElement;
        const portrait = window.matchMedia('(max-aspect-ratio: 9/10)');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const cssArtFade = typeof window.CSS?.registerProperty === 'function';

        const layers = [document.createElement('div'), document.createElement('div')];
        layers.forEach((layer) => {
            layer.className = 'hero-art-layer';
            stage.appendChild(layer);
        });
        let front = 0;
        let index = -1;
        let pendingImage;
        let rotation;

        function show(next) {
            window.clearTimeout(rotation);
            index = (next + HERO_ART.length) % HERO_ART.length;
            const art = HERO_ART[index];
            const back = layers[1 - front];
            const url = pieceUrl(art, portrait.matches ? 'portrait' : 'landscape');
            const image = new Image();
            pendingImage = image;
            function scheduleRotation() {
                if (!reducedMotion && HERO_ART.length > 1) {
                    rotation = window.setTimeout(() => show(index + 1), 7200);
                }
            }
            image.onload = async () => {
                try {
                    await image.decode?.();
                } catch {
                    if (pendingImage === image) scheduleRotation();
                    return;
                }
                if (pendingImage !== image) return;
                const initial = !root.classList.contains('has-landing-art');
                back.style.backgroundImage = `url('${url}')`;
                back.classList.toggle('is-initial-art', initial);
                back.classList.add('is-visible');
                layers[front].classList.remove('is-visible');
                front = 1 - front;
                const tint = `var(--element-${art.element}, var(--siegelings-blue))`;
                stage.style.setProperty('--hero-art-color', tint);
                document.body.style.setProperty('--hero-art-color', tint);
                root.style.setProperty('--landing-art',
                    `linear-gradient(180deg, rgba(7,13,34,.28) 0%, rgba(7,13,34,.08) 42%, rgba(7,13,34,.16) 100%), url('${url}')`);
                root.classList.add('has-landing-art');
                if (cssArtFade) root.classList.add('is-css-art-fading');
                if (initial && !cssArtFade) {
                    // Older browsers animate unregistered custom properties in discrete steps.
                    const duration = reducedMotion ? 200 : 1500;
                    let start;
                    function fade(now) {
                        start ??= now;
                        const opacity = Math.min(1, (now - start) / duration);
                        root.style.setProperty('--landing-art-opacity', opacity);
                        if (opacity < 1) requestAnimationFrame(fade);
                    }
                    requestAnimationFrame(fade);
                }
                if (caption) caption.textContent = art.title;
                scheduleRotation();
            };
            image.onerror = () => {
                if (pendingImage === image) scheduleRotation();
            };
            image.src = url;
        }

        show(0);
        // An orientation flip mid-rotation would otherwise keep serving the crop
        // built for the other aspect until the next tick.
        const onOrientation = () => show(index);
        if (portrait.addEventListener) portrait.addEventListener('change', onOrientation);
        else if (portrait.addListener) portrait.addListener(onOrientation);
    }

    // ── Element affinity rail ─────────────────────────────────────────────
    // The tiles are buttons, not list items: hovering or tapping one brings one
    // of the element's Siegelings up into the tile, because a name plus a blurb
    // does not explain what an element IS. Seeing one of its Siegelings does.
    function renderElementRail() {
        const rail = document.getElementById('elementRail');
        if (!rail) return;
        rail.innerHTML = ELEMENT_LANDS.map((entry) => {
            const key = entry.key.toLowerCase();
            return `
                <li class="element-rail-item">
                  <button class="element-tile" type="button" data-element="${escapeAttr(entry.key)}"
                          aria-label="${escapeAttr(entry.label)}: ${escapeAttr(entry.blurb)}"
                          style="--tile-color: var(--element-${key}, var(--element-neutral, #9fb3d9))">
                    <span class="element-tile-art" aria-hidden="true" data-tile-art="/img/lands/thumbs/${entry.land}.webp"></span>
                    <span class="element-tile-face" aria-hidden="true" data-tile-face></span>
                    <span class="element-tile-sigil" aria-hidden="true">${getElementSvg(entry.key)}</span>
                    <span class="element-tile-name">${escapeHtml(entry.label)}</span>
                    <span class="element-tile-sub">
                      <span class="element-tile-blurb">${escapeHtml(entry.blurb)}</span>
                      <span class="element-tile-face-name" data-tile-face-name aria-hidden="true"></span>
                    </span>
                  </button>
                </li>`;
        }).join('');
        lazyTileArt(rail);
        bindElementFaces(rail);
    }

    // The rail sits well below the fold. Twelve full-size lands (1024x1536,
    // ~2.4 MB) used to download with the page; tiles now take a 640px cut, and
    // only once they come near the viewport.
    function lazyTileArt(rail) {
        const tiles = Array.from(rail.querySelectorAll('[data-tile-art]'));
        const paint = (tile) => {
            tile.style.backgroundImage = `url('${tile.getAttribute('data-tile-art')}')`;
            tile.removeAttribute('data-tile-art');
        };
        if (!('IntersectionObserver' in window)) {
            tiles.forEach(paint);
            return;
        }
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                observer.unobserve(entry.target);
                paint(entry.target);
            });
        }, { rootMargin: '400px 0px' });
        tiles.forEach((tile) => observer.observe(tile));
    }

    // ── Element faces ─────────────────────────────────────────────────────
    // One Siegeling per element, chosen once and kept, so a tile always shows
    // the same face instead of reshuffling. Art is required - a reveal whose
    // whole point is the art has nothing to say without it.
    const __elementFaces = new Map();
    async function elementFace(element) {
        const key = String(element).toUpperCase();
        if (__elementFaces.has(key)) return __elementFaces.get(key);
        let face = null;
        try {
            const payload = await loadGameOptions();
            const cards = Array.isArray(payload?.cardCatalog) ? payload.cardCatalog : [];
            const pool = cards.filter((card) => String(card?.type || 'SIEGLING').toUpperCase() === 'SIEGLING'
                && String(card?.element || '').toUpperCase() === key
                && String(card?.cardArtUrl || '').trim());
            // Overlay-art cards are painted as a cutout on transparency, which is
            // what reads over the tile's land; a full-card scan would drag its own
            // printed frame in with it. Prefer one, settle for any.
            const overlay = pool.filter((card) => String(card.cardArtMode || '').toUpperCase() === 'OVERLAY');
            const pick = (overlay.length ? overlay : pool)
                .slice()
                .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))[0];
            if (pick) face = { name: String(pick.name || ''), art: String(pick.cardArtUrl) };
        } catch (_ignored) {
            // Static preview or API away: the tile keeps its land and sigil.
        }
        if (!face) {
            // Offline fallback: the curated legend's shipped painting of itself.
            const fallback = FEATURED_SIEGELINGS.find((s) => String(s.element).toUpperCase() === key);
            if (fallback) face = { name: fallback.name, art: fallback.cardArtUrl };
        }
        __elementFaces.set(key, face);
        return face;
    }

    /* Each element's Siegeling rises into its own tile - on hover with a mouse,
       on keyboard focus, or by tapping/clicking the tile, which toggles it (the
       only way on a touch screen). No popup: the tile is the card. The art loads
       as the rail nears the screen, so the reveal never waits on a request. */
    function bindElementFaces(rail) {
        const tiles = Array.from(rail.querySelectorAll('[data-element]'));
        const fill = (tile) => {
            const entry = ELEMENT_LANDS.find((e) => e.key === tile.getAttribute('data-element'));
            if (!entry) return;
            elementFace(entry.key).then((face) => {
                const slot = tile.querySelector('[data-tile-face]');
                const name = tile.querySelector('[data-tile-face-name]');
                if (!face || !face.art) {
                    tile.classList.add('no-face');
                    if (name) name.textContent = 'Siegelings arriving soon';
                    return;
                }
                if (slot) {
                    slot.innerHTML = `<img class="element-tile-siegeling" ${thumbAttrs(face.art, 320)} alt="" decoding="async">`;
                }
                if (name) name.textContent = face.name;
                tile.classList.add('has-face');
                tile.setAttribute('aria-label', `${entry.label}: ${entry.blurb} Siegeling: ${face.name}.`);
            });
        };
        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                tiles.forEach(fill);
            }, { rootMargin: '400px 0px' });
            observer.observe(rail);
        } else {
            tiles.forEach(fill);
        }
        tiles.forEach((tile) => tile.setAttribute('aria-pressed', 'false'));
        rail.addEventListener('click', (event) => {
            const tile = event.target.closest('[data-element]');
            if (!tile || !rail.contains(tile)) return;
            const show = !tile.classList.contains('is-showing');
            tiles.forEach((other) => {
                const on = other === tile && show;
                other.classList.toggle('is-showing', on);
                other.setAttribute('aria-pressed', String(on));
            });
        });
    }

    // ── SiegeKnight rail ──────────────────────────────────────────────────
    // Mirrors how the game's loadout draws a SiegeKnight: the uploaded art in
    // the shared template's window (OVERLAY) or the whole painted card
    // (FULL_CARD), with the name, tier/rarity and the passive + active text laid
    // into the template's description box. That box is blank in the painted art
    // itself, so without this body the card says nothing about what it does.
    function knightArtTransformStyle(trainer) {
        const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
        const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
        const xPct = num(trainer.cardArtOffsetXPct);
        const yPct = num(trainer.cardArtOffsetYPct);
        const usePct = xPct !== null || yPct !== null;
        // Percentage offsets are card-relative, so a dashboard crop holds the same
        // spot at any card size; the legacy pixel offsets are the older fallback.
        const tx = usePct ? `${clamp(xPct || 0, -200, 200)}%` : `${num(trainer.cardArtOffsetX) || 0}px`;
        const ty = usePct ? `${clamp(yPct || 0, -200, 200)}%` : `${num(trainer.cardArtOffsetY) || 0}px`;
        const scale = clamp(num(trainer.cardArtScale) ?? 1, 0.25, 3);
        const rotation = clamp(num(trainer.cardArtRotation) ?? 0, -180, 180);
        if (parseFloat(tx) === 0 && parseFloat(ty) === 0 && scale === 1 && !rotation) return '';
        return ` style="transform:translate(${tx},${ty}) scale(${scale}) rotate(${rotation}deg);transform-origin:center center;"`;
    }

    function knightAbilityText(ability) {
        if (!ability) return 'None';
        if (typeof ability === 'string') return ability;
        return ability.description || ability.name || 'None';
    }

    function knightCardMarkup(trainer) {
        const element = String(trainer.element || 'NEUTRAL').toUpperCase();
        const key = element.toLowerCase();
        const rarity = String(trainer.rarity || 'COMMON').toUpperCase();
        const tier = trainer.tier || 'SiegeKnight';
        const art = String(trainer.cardArtUrl || '').trim();
        const overlay = String(trainer.cardArtMode || '').trim().toUpperCase() === 'OVERLAY';
        const cornerCrest = overlay && String(trainer.cardTemplate || '').trim().toUpperCase() === 'CORNER_CREST';
        const activeLabel = trainer.oncePerGame ? 'Ultimate' : 'Active';
        const artStyle = knightArtTransformStyle(trainer);
        const body = `
            <div class="knight-card-body">
                <span class="knight-card-name">${escapeHtml(trainer.name || 'SiegeKnight')}</span>
                <span class="knight-card-meta"><span class="knight-element">${escapeHtml(element)}</span> <span class="knight-tier">${escapeHtml(tier)}</span> <span class="knight-rarity rarity-${escapeAttr(rarity.toLowerCase())}">${escapeHtml(rarity)}</span></span>
                <span class="knight-card-ability"><span>Passive</span>${escapeHtml(knightAbilityText(trainer.passive))}</span>
                <span class="knight-card-ability"><span>${escapeHtml(activeLabel)}</span>${escapeHtml(knightAbilityText(trainer.active))}</span>
            </div>`;
        const artLayer = overlay
            ? `<div class="knight-overlay-art-window"><img class="knight-overlay-art-img" ${thumbAttrs(art, 480)} alt="" loading="lazy" decoding="async"${artStyle}></div>
               <div class="knight-card-template" aria-hidden="true"></div>`
            : `<img class="knight-full-art" ${thumbAttrs(art, 480)} alt="${escapeAttr(trainer.name || 'SiegeKnight card')}" loading="lazy" decoding="async"${artStyle}>`;
        return `
            <article class="knight-card${overlay ? ' is-overlay-art' : ''}${cornerCrest ? ' knight-tpl-corner-crest' : ''}" style="--knight-color: var(--element-${key}, var(--siegelings-gold)); --knight-glow: var(--element-${key}-glow, rgba(245,166,35,.45))">
                <div class="knight-card-art">${artLayer}${body}</div>
            </article>`;
    }

    async function renderKnightRail() {
        const rail = document.getElementById('knightRail');
        if (!rail) return;
        let trainers = SIEGE_KNIGHTS;
        try {
            const payload = await loadGameOptions();
            const live = Array.isArray(payload?.trainers)
                ? payload.trainers.filter((trainer) => trainer && String(trainer.cardArtUrl || '').trim())
                : [];
            if (live.length) trainers = live;
        } catch (_ignored) {
            // A static preview or an unavailable API still shows the shipped cards.
        }
        fillMarquee(rail, trainers, (trainer, _i, clone) => {
            const card = knightCardMarkup(trainer);
            return clone ? card.replace('<article class="knight-card', '<article aria-hidden="true" class="knight-card') : card;
        });
        bindAutoScroll(rail, { speed: 22 });
    }

    // ── World art marquee ─────────────────────────────────────────────────
    // Drifts like the card rows: rendered twice for the seamless wrap, no
    // scrollbar, paused while the player hovers, touches or swipes it.
    function fillWorldTiles(host) {
        fillMarquee(host, WORLD_ART, (art, _i, clone) => `
            <figure class="world-tile" style="--world-color: var(--element-${art.element}, var(--siegelings-blue))"${clone ? ' aria-hidden="true"' : ''}>
                <img src="${escapeAttr(pieceUrl(art, 'landscape'))}" alt="${clone ? '' : escapeAttr(art.title)}" loading="lazy" decoding="async">
                <figcaption>${escapeHtml(art.title)}</figcaption>
            </figure>`);
        loadWorldArtAhead(host);
    }

    function renderWorldMarquee() {
        const host = document.getElementById('worldMarquee');
        if (!host) return;
        fillWorldTiles(host);
        bindAutoScroll(host, { speed: 26 });
    }

    // Live art arrived after first paint: redraw the tiles only (the drift keeps running on the same row).
    function refreshWorldMarquee() {
        const host = document.getElementById('worldMarquee');
        if (host) fillWorldTiles(host);
    }

    // Lazy art in a drifting row is only fetched once it is on screen, so a tile
    // would slide in empty. A tile within 600px (~20s of drift) loads now.
    function loadWorldArtAhead(row) {
        if (!('IntersectionObserver' in window)) return;
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                observer.unobserve(entry.target);
                const img = entry.target.querySelector('img[loading="lazy"]');
                if (img) img.setAttribute('loading', 'eager');
            });
        }, { root: row, rootMargin: '0px 600px' });
        row.querySelectorAll('.world-tile').forEach((tile) => observer.observe(tile));
    }

    // The landing dock reuses the app's shield FAB, but the hub shield's
    // destinations (decks, shop, profile…) mean little before sign-in, so the
    // FAB here opens a landing menu instead: two wings (Log In / Explore)
    // and a shelf of the page's chapters above it.
    let landingDockMenu = null;
    let playTray = null;

    function bindLandingDock() {
        const dock = document.getElementById('landingDock');
        const shelf = document.getElementById('landingShelf');
        const scrim = document.getElementById('landingMenuScrim');
        if (!dock || !shelf) return;
        const wings = [...dock.querySelectorAll('.landing-wing')];
        const sides = [...dock.querySelectorAll('.landing-dock-side')];
        let fab = null;
        let isOpen = false;

        function setOpen(next) {
            if (next === isOpen) return;
            isOpen = next;
            document.body.classList.toggle('landing-menu-open', isOpen);
            shelf.inert = !isOpen;
            wings.forEach((wing) => { wing.inert = !isOpen; });
            // The music player and scroll cue sit under the wings while open.
            sides.forEach((side) => { side.inert = isOpen; });
            if (fab) {
                fab.setAttribute('aria-expanded', String(isOpen));
                fab.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
            }
        }

        landingDockMenu = { open: () => setOpen(true), close: () => setOpen(false) };
        const shieldNav = window.SiegelingsShieldNavigation;
        if (shieldNav) {
            const nav = shieldNav.mountLinks();
            fab = nav.fab;
            fab.setAttribute('aria-haspopup', 'true');
            fab.setAttribute('aria-controls', 'landingShelf');
            fab.setAttribute('aria-label', 'Open menu');
            nav.setPrimaryClickHandler(() => {
                // With the login tray up, the FAB folds it away like any FAB tray.
                if (loginTray && loginTray.isOpen()) { loginTray.close(); return true; }
                if (playTray && playTray.isOpen()) { playTray.close(); return true; }
                setOpen(!isOpen);
                return true;
            });
        }

        scrim?.addEventListener('click', () => setOpen(false));
        shelf.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setOpen(false)));
        document.getElementById('landingWingLogin')?.addEventListener('click', () => {
            setOpen(false);
            document.getElementById('ctaLogin')?.click();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && isOpen) { setOpen(false); fab?.focus({ preventScroll: true }); }
        });

        // hub-music.js now starts the player on arrival (autoinit "landing"),
        // so this only covers a page where that script did not init it: the
        // tap wakes the player at the button, before the click bubbles to the
        // document listener init() adds, which then opens the panel.
        const music = dock.querySelector('[data-music-open]');
        music?.addEventListener('click', () => {
            const root = document.documentElement;
            if (root.classList.contains('hm-continuing') || !window.SiegelingsHubMusic) return;
            window.SiegelingsHubMusic.init();
            root.classList.add('hm-continuing');
        });

        // The cue steps one chapter down; on the last chapter it turns into a
        // way back to the top.
        const cue = document.getElementById('landingScrollCue');
        const scroller = document.getElementById('landingScroll');
        if (!cue || !scroller) return;
        const cueText = cue.querySelector('.landing-scroll-cue-text');
        const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
        let atEnd = false;
        let framePending = false;
        function syncCue() {
            framePending = false;
            const end = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8;
            if (end === atEnd) return;
            atEnd = end;
            cue.classList.toggle('is-end', atEnd);
            if (cueText) cueText.textContent = atEnd ? 'Top' : 'Scroll';
            const cueSub = cue.querySelector('.landing-scroll-wing-sub');
            if (cueSub) cueSub.textContent = atEnd ? 'Back to start' : 'Next chapter';
            cue.setAttribute('aria-label', atEnd ? 'Back to the top' : 'Scroll to the next chapter');
        }
        scroller.addEventListener('scroll', () => {
            if (framePending) return;
            framePending = true;
            requestAnimationFrame(syncCue);
        }, { passive: true });
        cue.addEventListener('click', () => {
            if (atEnd) scroller.scrollTo({ top: 0, behavior: smooth() });
            else scroller.scrollBy({ top: scroller.clientHeight, behavior: smooth() });
        });
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function escapeAttr(value) {
        return escapeHtml(value);
    }

    // ── Hero parallax ─────────────────────────────────────────────────────
    function bindParallax() {
        const hero = document.getElementById('hero');
        if (!hero) return;
        const layers = hero.querySelectorAll('[data-parallax]');
        if (!layers.length) return;
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReducedMotion) return;

        let pending = false;
        let lastX = 0, lastY = 0;
        function apply() {
            pending = false;
            // Skip while the slime rubber-band owns the wallpaper transform.
            if (document.body.classList.contains('is-slime-top') ||
                document.body.classList.contains('is-slime-bottom')) return;
            const w = window.innerWidth || 1;
            const h = window.innerHeight || 1;
            const cx = (lastX / w - 0.5) * 2;  // -1 .. 1
            const cy = (lastY / h - 0.5) * 2;
            layers.forEach((layer) => {
                const depth = parseFloat(layer.dataset.parallax || '0');
                const tx = -cx * depth * 40;
                const ty = -cy * depth * 30;
                layer.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
            });
        }
        hero.addEventListener('pointermove', (e) => {
            lastX = e.clientX; lastY = e.clientY;
            if (!pending) {
                pending = true;
                requestAnimationFrame(apply);
            }
        });
        hero.addEventListener('pointerleave', () => {
            layers.forEach((layer) => { layer.style.transform = ''; });
        });
    }

    // ── Slime overscroll (pull where there is nowhere to scroll) ───────────
    // Rubber-bands a liquid bulge tinted with the wallpaper / hero art colour
    // when the player pulls down at the top, pulls up at the bottom, or drags
    // on the hero chapter (which itself does not scroll).
    function bindSlimeOverscroll() {
        const body = document.body;
        const scroller = document.getElementById('landingScroll') || body;
        const slime = document.getElementById('landingSlime');
        if (!slime || !body.classList.contains('landing-body')) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        let startY = null;
        let active = false;
        let edge = null; // 'top' | 'bottom'
        let amount = 0;
        let pointerId = null;

        function damp(px) {
            // Soft asymptotic stretch — feels gooey past ~80px.
            const sign = px < 0 ? -1 : 1;
            const mag = Math.abs(px);
            return sign * (mag * 0.55) / (1 + mag / 220);
        }

        function clearSlime() {
            amount = 0;
            edge = null;
            body.classList.remove('is-slime-top', 'is-slime-bottom');
            body.style.removeProperty('--slime-stretch');
            body.style.removeProperty('--slime-shift');
            slime.style.removeProperty('--slime');
            slime.style.removeProperty('--slime-bulge');
            slime.style.removeProperty('--slime-scale');
        }

        function paint(px) {
            const d = damp(px);
            const mag = Math.abs(d);
            amount = d;
            // Stronger vertical morph so the revealed band is clearly stretched art.
            body.style.setProperty('--slime-stretch', (mag / 260).toFixed(4));
            body.style.setProperty('--slime-shift', (edge === 'top' ? mag * 0.92 : 0).toFixed(1) + 'px');
            slime.style.setProperty('--slime', Math.max(0, mag * 1.05).toFixed(1) + 'px');
            slime.style.setProperty('--slime-bulge', Math.min(78, 32 + mag * 0.55).toFixed(1) + '%');
            slime.style.setProperty('--slime-scale', (mag / 700).toFixed(4));
            body.classList.toggle('is-slime-top', edge === 'top' && mag > 0.5);
            body.classList.toggle('is-slime-bottom', edge === 'bottom' && mag > 0.5);
        }

        function release() {
            // Always drop the pointer bookkeeping, even for a tap that never
            // became a drag — a stale pointerId/startY would let a plain mouse
            // move with no button held read as a pull on desktop.
            const wasPulling = active || edge;
            active = false;
            pointerId = null;
            startY = null;
            if (!wasPulling) return;
            // Spring back.
            const from = amount;
            const t0 = performance.now();
            function tick(now) {
                const t = Math.min(1, (now - t0) / 320);
                const ease = 1 - Math.pow(1 - t, 3);
                paint(from * (1 - ease));
                if (t < 1) requestAnimationFrame(tick);
                else clearSlime();
            }
            requestAnimationFrame(tick);
        }

        function atTop() {
            return scroller.scrollTop <= 1;
        }
        function atBottom() {
            return scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
        }
        function onHeroLockedSurface(target) {
            const hero = document.getElementById('hero');
            if (!hero || !hero.contains(target)) return false;
            // Hero chapter itself does not scroll — any vertical drag is "no destination".
            return true;
        }

        scroller.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (e.target.closest('a, button, input, textarea, select, [role="dialog"]')) return;
            startY = e.clientY;
            active = false;
            edge = null;
            pointerId = e.pointerId;
        }, { passive: true });

        scroller.addEventListener('pointermove', (e) => {
            if (pointerId == null || e.pointerId !== pointerId) return;
            if (startY == null) return;
            const dy = e.clientY - startY;
            const heroLock = onHeroLockedSurface(e.target);
            if (!active) {
                if (Math.abs(dy) < 10) return;
                if (dy > 0 && (atTop() || heroLock)) {
                    active = true;
                    edge = 'top';
                } else if (dy < 0 && (atBottom() || (heroLock && atTop()))) {
                    // On the hero at the page top, upward drag snaps to the next chapter —
                    // only rubber-band upward when already at the document bottom.
                    if (atBottom()) {
                        active = true;
                        edge = 'bottom';
                    } else {
                        return;
                    }
                } else {
                    return;
                }
                try { scroller.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            }
            if (!active) return;
            e.preventDefault();
            paint(edge === 'top' ? Math.max(0, dy) : Math.min(0, dy));
        }, { passive: false });

        scroller.addEventListener('pointerup', release, { passive: true });
        scroller.addEventListener('pointercancel', release, { passive: true });
        scroller.addEventListener('lostpointercapture', release, { passive: true });
    }

    // ── Trailer modal ─────────────────────────────────────────────────────
    function bindTrailerModal() {
        const modal = document.getElementById('trailerModal');
        const trigger = document.getElementById('ctaTrailer');
        if (!modal || !trigger) return;

        const scroller = document.getElementById('landingScroll');
        function open() {
            modal.classList.remove('hidden');
            if (scroller) scroller.style.overflow = 'hidden';
            else document.body.style.overflow = 'hidden';
        }
        function close() {
            modal.classList.add('hidden');
            if (scroller) scroller.style.overflow = '';
            else document.body.style.overflow = '';
        }
        trigger.addEventListener('click', open);
        modal.querySelectorAll('[data-close-trailer]').forEach((el) => {
            el.addEventListener('click', close);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
        });
    }

    // ── Login modal (mirrors the in-game auth UI) ─────────────────────────
    // Surfaces the same Sign in / Register flow the game uses, so players can
    // authenticate before the home/cards hub ever loads. The token is stashed
    // under the key home.js + game.js read, so the session carries straight in.
    const AUTH_TOKEN_KEY = 'sieglingsAuthToken';
    // Stored under AUTH_TOKEN_KEY when auth has moved to the httpOnly session cookie
    // (no secret in localStorage); home.js/game.js treat it as "signed in".
    const COOKIE_SESSION_VALUE = 'cookie';
    // Written by home.js/game.js once /api/auth/me reports the server actually
    // received the session cookie. Until then the real token must be kept, or the
    // very next page load asks the player to sign in all over again.
    const COOKIE_AUTH_CONFIRMED_KEY = 'sieglingsCookieAuthConfirmed';
    const POST_LOGIN_DESTINATION = '/home';

    function cookieAuthConfirmed() {
        try {
            return localStorage.getItem(COOKIE_AUTH_CONFIRMED_KEY) === '1';
        } catch (e) {
            return false;
        }
    }

    // Standalone Web Apps (iOS "Add to Home Screen") don't reliably send the session
    // cookie across full-page navigations, so keep the real token there for Bearer auth.
    function isStandalonePWA() {
        try {
            return window.navigator.standalone === true
                || Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        } catch (e) {
            return false;
        }
    }

    // Set by bindLoginModal so the FAB (bindLandingDock) can close the tray.
    let loginTray = null;

    function bindLoginModal() {
        const tray = document.getElementById('loginModal');
        const trigger = document.getElementById('ctaLogin');
        const body = document.getElementById('loginCardBody');
        const cancelFlank = document.getElementById('loginTrayCancel');
        const submitFlank = document.getElementById('loginTraySubmit');
        const submitLabel = document.getElementById('loginTraySubmitLabel');
        const submitSub = document.getElementById('loginTraySubmitSub');
        const scrim = document.getElementById('landingMenuScrim');
        const title = document.getElementById('loginModalTitle');
        if (!tray || !trigger || !body || !cancelFlank || !submitFlank) return;

        let step = 'credentials';            // 'credentials' | 'display-name'
        let draft = { email: '', password: '' };
        let busy = false;
        let isOpen = false;
        let hideTimer = 0;
        let restoreFocus = null;

        const scroller = document.getElementById('landingScroll');
        const sides = [...document.querySelectorAll('#landingDock .landing-dock-side')];
        const flanks = [cancelFlank, submitFlank];

        // iOS keeps fixed elements on the layout viewport, so the keyboard would
        // cover the dock and the tray's lower fields. Lift both by the part of
        // the layout viewport the keyboard hides.
        const vv = window.visualViewport;
        function syncKeyboard() {
            let lift = 0;
            if (isOpen && vv) {
                const hidden = window.innerHeight - vv.height - vv.offsetTop;
                if (hidden > 80) lift = Math.round(hidden);
            }
            document.documentElement.style.setProperty('--login-kb', lift + 'px');
            document.body.classList.toggle('landing-login-kb', lift > 0);
        }
        if (vv) {
            vv.addEventListener('resize', syncKeyboard);
            vv.addEventListener('scroll', syncKeyboard);
        }

        function open() {
            if (isOpen) return;
            if (playTray && playTray.isOpen()) playTray.close();
            landingDockMenu?.close();
            isOpen = true;
            restoreFocus = document.activeElement;
            step = 'credentials';
            draft = { email: '', password: '' };
            render();
            window.clearTimeout(hideTimer);
            tray.hidden = false;
            void tray.offsetHeight;          // commit the closed pose so the tray animates open
            document.body.classList.add('landing-login-open');
            flanks.forEach((flank) => { flank.inert = false; });
            sides.forEach((side) => { side.inert = true; });
            if (scroller) { scroller.style.overflow = 'hidden'; scroller.inert = true; }
            else document.body.style.overflow = 'hidden';
            syncKeyboard();
            window.setTimeout(() => body.querySelector('input')?.focus({ preventScroll: true }), 60);
        }
        function close() {
            if (!isOpen) return;
            isOpen = false;
            document.body.classList.remove('landing-login-open');
            flanks.forEach((flank) => { flank.inert = true; });
            sides.forEach((side) => { side.inert = false; });
            if (scroller) { scroller.style.overflow = ''; scroller.inert = false; }
            else document.body.style.overflow = '';
            if (document.activeElement && tray.contains(document.activeElement)) document.activeElement.blur();
            syncKeyboard();
            // Stay in the DOM until the tray has folded back into the FAB.
            hideTimer = window.setTimeout(() => { tray.hidden = true; }, 320);
            if (restoreFocus && restoreFocus.isConnected && restoreFocus !== document.body) {
                restoreFocus.focus({ preventScroll: true });
            }
        }
        loginTray = { close, isOpen: () => isOpen };

        function render() {
            body.innerHTML = step === 'display-name' ? displayNameMarkup() : credentialsMarkup();
            // The flanks carry the step's two actions; the tray keeps the rest.
            const naming = step === 'display-name';
            if (title) title.textContent = naming ? 'Choose your display name' : 'Sign in to save progression';
            cancelFlank.textContent = naming ? 'Back' : 'Close';
            if (submitLabel) submitLabel.textContent = naming ? 'Create' : 'Log In';
            if (submitSub) submitSub.textContent = naming ? 'New account' : 'Welcome back';
            bindCard();
        }

        function credentialsMarkup() {
            return `
                <p class="login-copy">Starter packs, Siegecoins, Remnants, owned cards, and custom decks require an account. New players start with 100 Siegecoins.</p>
                <input class="login-input" id="loginEmail" type="email" autocomplete="email" autocapitalize="off" enterkeyhint="next" placeholder="Email" value="${escapeAttr(draft.email)}">
                <input class="login-input" id="loginPassword" type="password" autocomplete="current-password" enterkeyhint="go" placeholder="Password" value="${escapeAttr(draft.password)}">
                <p class="login-error" id="loginError" role="alert"></p>
                <button class="login-link" id="loginRegisterBtn" type="button">New here? <b>Create an account</b></button>`;
        }

        function displayNameMarkup() {
            return `
                <p class="login-copy">This is how other duelists will see you (${escapeHtml(draft.email)}).</p>
                <input class="login-input" id="loginName" maxlength="20" enterkeyhint="done" aria-label="Display name" placeholder="Display name">
                ${StarterKnightPicker.markup()}
                <p class="login-error" id="loginError" role="alert"></p>`;
        }

        function showError(message) {
            const el = body.querySelector('#loginError');
            if (el) el.textContent = message || '';
        }

        function readCredentials() {
            return {
                email: (body.querySelector('#loginEmail')?.value || '').trim(),
                password: body.querySelector('#loginPassword')?.value || ''
            };
        }

        function beginRegister() {
            const { email, password } = readCredentials();
            if (!email.includes('@') || email.startsWith('@') || email.endsWith('@')) {
                return showError('Enter a valid email address.');
            }
            if (!password || password.length < 6) {
                return showError('Passwords must be at least 6 characters.');
            }
            draft = { email, password };
            step = 'display-name';
            render();
            window.setTimeout(() => body.querySelector('#loginName')?.focus(), 30);
        }

        async function submit(mode) {
            if (busy) return;
            const payload = mode === 'register'
                ? { email: draft.email, password: draft.password, displayName: (body.querySelector('#loginName')?.value || '').trim(),
                    starterKnightId: StarterKnightPicker.selected(body) }
                : readCredentials();
            if (mode === 'login' && (!payload.email || !payload.password)) {
                return showError('Enter your email and password.');
            }
            if (mode === 'register' && !payload.displayName) {
                body.querySelector('#loginName')?.focus();
                return showError('Choose a display name.');
            }
            if (mode === 'register' && !payload.starterKnightId) {
                StarterKnightPicker.focus(body);
                return showError('Choose one starter SiegeKnight.');
            }
            busy = true;
            const originalLabel = submitLabel ? submitLabel.textContent : '';
            submitFlank.disabled = true;
            if (submitLabel) submitLabel.textContent = 'Please wait…';
            try {
                const resp = await fetch(`/api/auth/${mode}`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                let data = null;
                try { data = await resp.json(); } catch (_ignored) { /* non-JSON */ }
                if (!resp.ok || !data || data.error || !data.token) {
                    showError((data && data.error) || 'Something went wrong. Please try again.');
                    if (mode === 'register') StarterKnightPicker.refreshAfterError(body, data && data.error);
                    return;
                }
                // Keep the real token for Bearer-header auth unless the server has
                // already confirmed a session cookie reaches it, so the session
                // survives the full-page navigation into Home / Play / Keep / Siege.
                localStorage.setItem(
                    AUTH_TOKEN_KEY,
                    (cookieAuthConfirmed() && !isStandalonePWA()) ? COOKIE_SESSION_VALUE : data.token
                );
                window.location.assign(POST_LOGIN_DESTINATION);
            } catch (_networkError) {
                showError('Network error. Check your connection and try again.');
            } finally {
                busy = false;
                submitFlank.disabled = false;
                if (submitLabel) submitLabel.textContent = originalLabel;
            }
        }

        function bindCard() {
            body.querySelector('#loginRegisterBtn')?.addEventListener('click', beginRegister);
            body.querySelector('#loginEmail')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); body.querySelector('#loginPassword')?.focus(); }
            });
            body.querySelector('#loginPassword')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') submit('login');
            });
            body.querySelector('#loginName')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') submit('register');
            });
        }

        submitFlank.addEventListener('click', () => submit(step === 'display-name' ? 'register' : 'login'));
        cancelFlank.addEventListener('click', () => {
            if (step === 'display-name') {
                step = 'credentials';
                render();
                body.querySelector('#loginEmail')?.focus({ preventScroll: true });
            } else {
                close();
            }
        });
        trigger.addEventListener('click', open);
        scrim?.addEventListener('click', close);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && isOpen) close();
        });
    }

    // ── Footer year ───────────────────────────────────────────────────────
    function setFooterYear() {
        const el = document.getElementById('footerYear');
        if (el) el.textContent = new Date().getFullYear();
    }

    function bindSiegelingsColorWave() {
        const wordmark = document.querySelector('.siegelings-wordmark');
        const tagline = document.querySelector('.hero-tagline');
        if (!wordmark || !tagline) return;

        const palette = [
            'var(--element-fire)',
            'var(--element-ice)',
            'var(--element-wind)',
            'var(--element-earth)'
        ];
        const originalText = tagline.textContent || '';
        tagline.innerHTML = Array.from(originalText).map((char, index) => {
            const safeChar = char === ' ' ? '&nbsp;' : escapeHtml(char);
            const cls = char === ' ' ? 'tagline-char tagline-space' : 'tagline-char';
            return `<span class="${cls}" style="--wave-index:${index}">${safeChar}</span>`;
        }).join('');
        fitHeroTagline();

        let active = false;
        let clearTimer = null;

        function pickHighlight(clientX) {
            const rect = wordmark.getBoundingClientRect();
            const pct = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
            const index = Math.max(0, Math.min(palette.length - 1, Math.floor(pct * palette.length)));
            return { color: palette[index], index };
        }

        function applyColor(color, index) {
            window.clearTimeout(clearTimer);
            wordmark.style.setProperty('--siegelings-hover-color', color);
            tagline.style.setProperty('--siegelings-hover-color', color);
            wordmark.classList.add('is-element-flow');
            tagline.classList.add('is-element-wave');
            if (typeof index === 'number' && window.LandingParticles) {
                window.LandingParticles.setHighlight(index);
            } else if (window.LandingParticles) {
                window.LandingParticles.setHighlight(color);
            }
        }

        wordmark.addEventListener('pointerenter', (event) => {
            active = true;
            const hit = pickHighlight(event.clientX);
            applyColor(hit.color, hit.index);
        });
        wordmark.addEventListener('pointermove', (event) => {
            if (!active) return;
            const hit = pickHighlight(event.clientX);
            applyColor(hit.color, hit.index);
        });
        wordmark.addEventListener('pointerleave', () => {
            active = false;
            wordmark.classList.remove('is-element-flow');
            tagline.classList.remove('is-element-wave');
            if (window.LandingParticles) {
                window.LandingParticles.clearHighlight(650);
            }
            clearTimer = window.setTimeout(() => {
                wordmark.style.removeProperty('--siegelings-hover-color');
                tagline.style.removeProperty('--siegelings-hover-color');
            }, 650);
        });
    }

    // ── Optional real asset wiring ────────────────────────────────────────
    function fitHeroTagline() {
        const tagline = document.querySelector('.hero-tagline');
        const heroContent = document.querySelector('.hero-content');
        if (!tagline || !heroContent) return;

        tagline.style.removeProperty('--tagline-fit-size');
        tagline.style.removeProperty('--tagline-fit-tracking');
        const baseStyle = getComputedStyle(tagline);
        const maxFont = parseFloat(baseStyle.getPropertyValue('--tagline-fit-size')) || 22;
        const minFont = 8.5;
        const maxTracking = Number.parseFloat(baseStyle.getPropertyValue('--tagline-fit-tracking')) || 0.32;
        const minTracking = 0.02;
        const available = Math.max(120, Math.min(heroContent.clientWidth, window.innerWidth - 28));

        tagline.style.setProperty('--tagline-fit-size', `${maxFont}px`);
        tagline.style.setProperty('--tagline-fit-tracking', `${maxTracking}em`);

        for (let pass = 0; pass < 4; pass += 1) {
            const width = tagline.scrollWidth || tagline.getBoundingClientRect().width;
            if (width <= available) break;
            const ratio = available / width;
            const currentFont = parseFloat(getComputedStyle(tagline).fontSize) || maxFont;
            const currentTracking = Number.parseFloat(tagline.style.getPropertyValue('--tagline-fit-tracking')) || maxTracking;
            const nextFont = Math.max(minFont, currentFont * ratio);
            const nextTracking = Math.max(minTracking, currentTracking * Math.max(0.58, ratio));
            tagline.style.setProperty('--tagline-fit-size', `${nextFont.toFixed(2)}px`);
            tagline.style.setProperty('--tagline-fit-tracking', `${nextTracking.toFixed(3)}em`);
        }
    }

    // ── Play Now → mode picker ────────────────────────────────────────────
    // Ask which mode first, exactly as the hub's primary Play button does.
    // This used to jump straight into Arena's loadout, which left Siege and the
    // Keep unreachable from the one control on the landing page that says
    // "play" — the same problem the hub button already solved.
    //
    // Arena writes the hub handoff (so the play page skips its welcome overlay
    // and drops players, guests included, onto premade decks and the common
    // SiegeKnight roster) and starts on the match-setup step, because saying
    // "Arena" is not yet choosing a deck. Siege and the Keep navigate
    // themselves, from the hrefs the picker carries.
    const PENDING_LOADOUT_KEY = 'sieglingsPendingLoadout';

    function queueArenaLoadout(tutorial = false) {
        try {
            localStorage.setItem(PENDING_LOADOUT_KEY, JSON.stringify({
                createdAt: Date.now(),
                mode: tutorial ? 'tutorial' : 'solo',
                tutorial: tutorial,
                directLoadout: true,
                startStep: 'setup'
            }));
        } catch (e) {
            /* If storage is unavailable the navigation still proceeds and the
               play page simply shows its welcome overlay as before. */
        }
    }

    function bindPlayNow() {
        const trigger = document.getElementById('ctaPlay');
        const tray = document.getElementById('landingPlayTray');
        if (!trigger || !tray) return;
        const back = document.getElementById('landingPlayBack');
        const closeButton = document.getElementById('landingPlayClose');
        const list = document.getElementById('landingPlayList');
        const guide = document.getElementById('landingAdventureGuide');
        const title = document.getElementById('landingPlayTitle');
        const eyebrow = tray.querySelector('.login-eyebrow');
        const scrim = document.getElementById('landingMenuScrim');
        const scroller = document.getElementById('landingScroll');
        const sides = [...document.querySelectorAll('#landingDock .landing-dock-side')];
        const flanks = [back, closeButton];
        const fab = document.querySelector('.sn-fab');
        let isOpen = false;
        let isGuide = false;
        let hideTimer = 0;
        let restoreFocus = null;

        function showGuide(next, focus = true) {
            isGuide = next;
            list.hidden = next;
            guide.hidden = !next;
            eyebrow.textContent = next ? 'First steps' : 'Choose your path';
            title.textContent = next ? 'Adventure: how to begin' : 'Play';
            back.textContent = next ? 'Back' : 'Menu';
            tray.scrollTop = 0;
            if (focus) (next ? guide : list).querySelector('a, button')?.focus({ preventScroll: true });
        }
        function open() {
            if (isOpen) return;
            if (loginTray && loginTray.isOpen()) loginTray.close();
            landingDockMenu?.close();
            restoreFocus = document.activeElement;
            isOpen = true;
            window.clearTimeout(hideTimer);
            showGuide(false, false);
            tray.hidden = false;
            void tray.offsetHeight;
            document.body.classList.add('landing-play-open');
            trigger.setAttribute('aria-expanded', 'true');
            fab?.setAttribute('aria-controls','landingPlayTray');
            fab?.setAttribute('aria-expanded','true');
            fab?.setAttribute('aria-label','Close Play');
            flanks.forEach(flank => { flank.inert = false; });
            sides.forEach(side => { side.inert = true; });
            if (scroller) { scroller.style.overflow = 'hidden'; scroller.inert = true; }
            list.querySelector('a')?.focus({ preventScroll: true });
        }
        function close(restore = true) {
            if (!isOpen) return;
            isOpen = false;
            document.body.classList.remove('landing-play-open');
            trigger.setAttribute('aria-expanded', 'false');
            fab?.setAttribute('aria-controls','landingShelf');
            fab?.setAttribute('aria-expanded','false');
            fab?.setAttribute('aria-label','Open menu');
            flanks.forEach(flank => { flank.inert = true; });
            sides.forEach(side => { side.inert = false; });
            if (scroller) { scroller.style.overflow = ''; scroller.inert = false; }
            hideTimer = window.setTimeout(() => { if (!isOpen) tray.hidden = true; }, 320);
            if (restore && restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
        }
        playTray = { open, close, isOpen: () => isOpen };
        trigger.addEventListener('click', event => { event.preventDefault(); open(); });
        closeButton.addEventListener('click', () => close());
        back.addEventListener('click', () => {
            if (isGuide) showGuide(false);
            else { close(false); landingDockMenu?.open(); document.getElementById('landingWingLogin')?.focus({preventScroll:true}); }
        });
        scrim?.addEventListener('click', () => close());
        document.getElementById('landingAdventureTutorial').addEventListener('click', () => showGuide(true));
        document.getElementById('landingArenaPlay').addEventListener('click', () => queueArenaLoadout(false));
        document.getElementById('landingArenaTutorial').addEventListener('click', () => queueArenaLoadout(true));
        document.addEventListener('keydown', event => {
            if (!isOpen) return;
            if (event.key === 'Escape') { event.preventDefault(); isGuide ? showGuide(false) : close(); }
            if (event.key !== 'Tab') return;
            const controls = [...tray.querySelectorAll('a[href], button'), ...flanks].filter(el => !el.closest('[hidden]') && !el.inert);
            if (controls.length && ((!event.shiftKey && document.activeElement === controls.at(-1)) ||
                (event.shiftKey && document.activeElement === controls[0]))) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0]).focus();
            }
        });
    }

    function bindLandingCards() {
        const scroller = document.getElementById('landingScroll') || document.body;
        const cards = [...scroller.querySelectorAll(':scope > section, :scope > .landing-footer')];
        if (!cards.length || !('IntersectionObserver' in window)) return;

        const pieceSelectors = [
            '.hero-content', '.landing-section-heading',
            '.roster-marquee', '.roster-collection-link', '.finish-picker',
            '.finish-blurb', '.rarity-row', '.creatures-header',
            '.legendary-row', '.knight-rail', '.modes-head',
            '.modes-pane > .placement-section', '.mode-extra-links',
            '.element-rail', '.world-marquee', '.arena-visual',
            '.arena-copy', '.about-inner', '.footer-inner'
        ].join(', ');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let currentIndex = 0;

        cards.forEach((card, index) => {
            card.classList.add('landing-card');
            card.dataset.cardIndex = String(index);
            card.querySelectorAll(pieceSelectors).forEach(piece => {
                if (!piece.parentElement?.closest(pieceSelectors)) piece.classList.add('card-piece');
            });
        });

        function enterCard(card) {
            const index = Number(card.dataset.cardIndex);
            const direction = index >= currentIndex ? 1 : -1;
            currentIndex = index;
            card.classList.add('is-active');
            if (reducedMotion.matches || (index === 0 && !card.dataset.cardSeen)) {
                card.dataset.cardSeen = 'true';
                return;
            }
            card.querySelectorAll('.card-piece').forEach((piece, order) => {
                piece.getAnimations().forEach(animation => animation.cancel());
                const lateral = (order % 2 ? -1 : 1) * Math.min(70, 26 + order * 9);
                piece.animate([
                    { opacity: 0, transform: `translate3d(${lateral}px, ${direction * 58}px, 0) scale(.94) rotate(${lateral > 0 ? 2 : -2}deg)`, filter: 'blur(8px)' },
                    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1) rotate(0)', filter: 'blur(0)' }
                ], {
                    duration: 680,
                    delay: Math.min(order, 7) * 85,
                    easing: 'cubic-bezier(.2,.75,.2,1)',
                    fill: 'both'
                }).onfinish = event => event.target.cancel();
            });
            card.dataset.cardSeen = 'true';
        }

        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) enterCard(entry.target);
                else if (entry.target.dataset.cardIndex !== '0') entry.target.classList.remove('is-active');
            });
        }, { root: scroller, threshold: .2 });
        cards.forEach(card => observer.observe(card));
        cards[0].classList.add('is-active');
        document.body.classList.add('card-motion-ready');
    }

    // The card dashboard announces publishes (art, cards, loading art) through catalog-sync; an open landing page
    // reloads so its art matches. A hidden tab waits until it is looked at again.
    function bindDashboardSync() {
        const sync = window.SieglingsCatalogSync;
        if (!sync || typeof sync.onCatalogPublished !== 'function') return;
        let stale = false;
        const refresh = () => {
            if (document.hidden) { stale = true; return; }
            window.setTimeout(() => window.location.reload(), 600);
        };
        sync.onCatalogPublished(refresh);
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && stale) refresh();
        });
        // Back/forward cache restores a page with art from before the dashboard edit.
        window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });
    }

    function init() {
        bindDashboardSync();
        // Nothing waits on the art catalog: the hero and marquee paint from the shipped lists straight away, and when the
        // catalog arrives (usually under a second) the lists are swapped in place and only the marquee tiles redraw.
        const artRequest = loadArtCatalog();
        bindHeroArtStage();
        renderWorldMarquee();
        artRequest.then((payload) => {
            const before = JSON.stringify(WORLD_ART);
            if (applyArtCatalog(payload) && JSON.stringify(WORLD_ART) !== before) refreshWorldMarquee();
        });
        renderElementRail();
        renderKnightRail();
        bindRosterMarquee();
        renderLegendaryRow();
        renderRarityRow();
        bindPlacementDemo();
        bindLandingDock();
        bindLandingCards();
        bindParallax();
        bindSlimeOverscroll();
        bindTrailerModal();
        bindLoginModal();
        bindPlayNow();
        setFooterYear();
        bindSiegelingsColorWave();
        window.addEventListener('resize', fitHeroTagline);
        window.addEventListener('orientationchange', () => window.setTimeout(fitHeroTagline, 120));
        const heroContent = document.querySelector('.hero-content');
        if (window.ResizeObserver && heroContent) {
            new ResizeObserver(fitHeroTagline).observe(heroContent);
        }
        document.fonts?.ready?.then(fitHeroTagline);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
