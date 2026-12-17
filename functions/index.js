'use strict';

const crypto = require('crypto');
const admin = require('firebase-admin');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');
const bcrypt = require('bcryptjs');
const express = require('express');
const compression = require('compression');
const Busboy = require('busboy');
const { onRequest } = require('firebase-functions/v2/https');
const { buildMetadata } = require('./editorMetadata');
const { missingStarterTrainers } = require('./dashboardStarters');
const { eligibleKnights, validateRoster, rosterIds } = require('./signupRoster');
const artThumbs = require('./artThumbs');

// The default Storage bucket resolves to the legacy `<project>.appspot.com`
// name, which does not exist for this project — its bucket is the newer
// `<project>.firebasestorage.app`. Without this, every card/SiegeKnight art
// upload fails server-side. An env override keeps other environments flexible.
admin.initializeApp({
  storageBucket: process.env.STORAGE_BUCKET || 'siegelingstcgtesting.firebasestorage.app'
});

const CARD_ART_MAX_BYTES = 4 * 1024 * 1024;
const CARD_ART_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']);
const CARD_ART_CONTENT_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
  ['image/svg+xml', 'svg']
]);

const FIRESTORE_DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'siegedb';
const db = getFirestore(FIRESTORE_DATABASE_ID);
const app = express();
const EDITOR_METADATA = buildMetadata([]);
const SUPPORTED_EFFECT_TYPES = new Set(EDITOR_METADATA.effectTypes.map((effect) => effect.key));
const TARGET_RULES = EDITOR_METADATA.targetRules;
const DECK_RULES = EDITOR_METADATA.deckRules;
const CARD_TYPES = new Set(EDITOR_METADATA.cardTypes);
const ELEMENTS = new Set(EDITOR_METADATA.elements);
const RARITIES = new Set(EDITOR_METADATA.rarities);
const ROWS = new Set(EDITOR_METADATA.rows);

// Hosting relays function responses as-is: the editor catalog GET is ~200 KB
// of JSON that compresses ~85%. The default filter leaves art-mirror images
// alone because image types are not compressible.
app.use(compression());
app.use(express.json({ limit: '4mb' }));

const DOCS = {
  cards: { collection: 'appConfig', document: 'cardOverrides', field: 'cards' },
  decks: { collection: 'appConfig', document: 'presetDecks', field: 'decks' },
  trainers: { collection: 'appConfig', document: 'trainerCards', field: 'trainers' },
  liveElements: { collection: 'appConfig', document: 'liveElements', field: 'elements' },
  publishSignal: { collection: 'appConfig', document: 'livePublishState' },
  signupRoster: { collection: 'appConfig', document: 'signupKnightRoster' }
};

const AUTH = {
  adminsCollection: 'cardEditorAdmins',
  sessionsCollection: 'cardEditorSessions',
  sessionTtlDays: 30
};

// Squire Bob ships as a built-in neutral SiegeSquire, but the stored
// `appConfig/trainerCards` document predates him, so he is absent from
// Firestore. The Java backend injects him as a fallback when missing
// (CardDefinitionService#loadTrainerDefinitions); mirror that here so the
// dashboard editor surfaces the card too.
const DEFAULT_SQUIRE_BOB_TRAINER = {
  id: 'squire-bob',
  name: 'Squire Bob',
  element: 'NEUTRAL',
  rarity: 'UNCOMMON',
  tier: 'SiegeSquire',
  active: true,
  oncePerGame: false,
  passiveAbility: {
    name: 'Shield Practice',
    description: 'Front Row allies gain +1 max Health',
    targetType: 'ROW_ALLIES',
    targetRow: 'FRONT',
    targetCount: 0,
    effectType: 'health_boost',
    effectValue: 1,
    passive: true
  },
  activeAbility: {
    name: 'Pep Talk',
    description: 'Heal 1 ally for 2',
    targetType: 'SINGLE_ALLY',
    targetRow: null,
    targetCount: 1,
    effectType: 'heal',
    effectValue: 2,
    passive: false
  },
  cardArtUrl: '/img/knights/squire-bob-full-card.png',
  cardArtMode: 'FULL_CARD',
  holographic: true
};

function withSquireBobFallback(trainers) {
  const list = safeArray(trainers);
  const hasSquireBob = list.some((trainer) => normalizeLower(trainer?.id) === 'squire-bob');
  return hasSquireBob ? list : [...list, DEFAULT_SQUIRE_BOB_TRAINER];
}

app.get('/api/cards/editor', async (req, res) => {
  try {
    const [cardsSnapshot, decksSnapshot, trainersSnapshot, liveSnapshot, signupSnapshot] = await Promise.all([
      loadCardsSnapshot(),
      loadSimpleSnapshot(DOCS.decks),
      loadSimpleSnapshot(DOCS.trainers),
      loadSimpleSnapshot(DOCS.liveElements),
      docRef(DOCS.signupRoster).get()
    ]);
    const auth = await describeAuth(readEditorToken(req));
    const updatedMeta = latestUpdateMeta([cardsSnapshot, decksSnapshot, trainersSnapshot, liveSnapshot]);
    const trainers = withSquireBobFallback(trainersSnapshot.data.trainers);
    res.json({
      data: {
        cards: safeArray(cardsSnapshot.data.cards),
        moves: safeArray(cardsSnapshot.data.moves),
        decks: safeArray(decksSnapshot.data.decks),
        trainers,
        liveElements: {
          elements: safeArray(liveSnapshot.data.elements)
        }
      },
      filePath: buildFilePath(),
      canSaveToProjectFile: false,
      source: 'FIRESTORE',
      liveEditingEnabled: true,
      updatedBy: updatedMeta.updatedBy,
      updatedAt: updatedMeta.updatedAt,
      firestoreAvailable: true,
      firestoreError: '',
      auth,
      metadata: signupMetadata(trainers, signupSnapshot, liveSnapshot.data.elements)
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Unable to load editor state.' });
  }
});

function signupMetadata(trainers, signupSnapshot, liveElements) {
  const metadata = buildMetadata(trainers);
  const ids = rosterIds(signupSnapshot);
  return {
    ...metadata,
    starterKnightIds: Array.isArray(ids) ? ids : [],
    signupEligibleKnights: eligibleKnights(trainers, liveElements)
  };
}

app.post('/api/cards/editor/signup-roster', async (req, res) => {
  if (!passesGate(req, res)) return;
  try {
    const identity = await requireEditor(readEditorToken(req));
    const ids = await db.runTransaction(async transaction => {
      const [trainerSnapshot, signupSnapshot, elementSnapshot] = await Promise.all([
        transaction.get(docRef(DOCS.trainers)),
        transaction.get(docRef(DOCS.signupRoster)),
        transaction.get(docRef(DOCS.liveElements))
      ]);
      const trainerRows = trainerSnapshot.data()?.trainers;
      const currentIds = rosterIds(signupSnapshot);
      if (JSON.stringify(req.body?.expectedIds) !== JSON.stringify(Array.isArray(currentIds) ? currentIds : [])) {
        const conflict = new Error('Signup choices changed while you were editing. Reload the dashboard and try again.');
        conflict.statusCode = 409;
        throw conflict;
      }
      let chosenIds;
      try {
        chosenIds = validateRoster(req.body?.ids, trainerRows, elementSnapshot.data()?.elements);
      } catch (error) {
        throw badRequest(error.message);
      }
      transaction.set(docRef(DOCS.signupRoster), {
        ids: chosenIds,
        updatedBy: normalizeUpdatedBy(identity.email),
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: false });
      return chosenIds;
    });
    res.set('Cache-Control', 'no-store').json({ ids });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Unable to publish signup choices.' });
  }
});

app.post('/api/cards/editor', async (req, res) => {
  if (!passesGate(req, res)) {
    return;
  }
  try {
    const identity = await requireEditor(readEditorToken(req));
    const currentCards = await loadCardsSnapshot();
    const currentDecks = await loadSimpleSnapshot(DOCS.decks);
    const currentTrainers = await loadSimpleSnapshot(DOCS.trainers);
    const currentLive = await loadSimpleSnapshot(DOCS.liveElements);

    const nextCards = resolveCardsPayload(req.body, currentCards.data);
    const nextDecks = resolveSimplePayload(req.body?.decks, currentDecks.data.decks, 'decks');
    const nextTrainers = resolveSimplePayload(req.body?.trainers, currentTrainers.data.trainers, 'trainers');
    const nextLiveElements = resolveLiveElementsPayload(req.body?.liveElements, currentLive.data.elements);

    validateEditorBundle({
      cards: nextCards.cards,
      moves: nextCards.moves,
      decks: nextDecks,
      trainers: [...nextTrainers, ...missingStarterTrainers(nextTrainers)],
      liveElements: nextLiveElements
    });

    await saveEditorBundle({
      cards: {
        cards: nextCards.cards,
        moves: nextCards.moves,
      },
      decks: {
        decks: nextDecks,
      },
      trainers: {
        trainers: nextTrainers,
      },
      liveElements: {
        elements: nextLiveElements,
      }
    }, identity.email);

    const updatedAt = new Date().toISOString();
    res.json({
      data: {
        cards: nextCards.cards,
        moves: nextCards.moves,
        decks: nextDecks,
        trainers: nextTrainers,
        liveElements: {
          elements: nextLiveElements
        }
      },
      filePath: buildFilePath(),
      canSaveToProjectFile: false,
      source: 'FIRESTORE',
      liveEditingEnabled: true,
      updatedBy: identity.email,
      updatedAt,
      firestoreAvailable: true,
      firestoreError: '',
      auth: await describeAuth(readEditorToken(req)),
      metadata: signupMetadata(nextTrainers, await docRef(DOCS.signupRoster).get(), nextLiveElements)
    });
  } catch (error) {
    const status = error.statusCode || (String(error.message || '').includes('Sign in') ? 400 : 500);
    res.status(status).json({ error: error.message || 'Unable to save editor state.' });
  }
});

/* ---------- card art mirror ----------
   The hub measures each cutout's alpha bounds so it can size the CREATURE to its
   tile rather than the file's padding. Reading pixels needs a CORS-clean image,
   and Firebase Storage serves card art with no Access-Control-Allow-Origin at
   all - verified against the live bucket - so the measurement silently failed
   everywhere and every tile fell back to a blanket scale that overflowed.

   This streams the same bytes back from our own origin with the header, so the
   canvas is readable. It is a mirror, not a general proxy: the URL must be a
   download URL for THIS project's bucket, which is what keeps it from being
   turned into an open relay for arbitrary fetches. Read-only, GET-only, and the
   response is cached hard because card art is immutable once uploaded. */
const ART_MIRROR_BUCKET = process.env.STORAGE_BUCKET || 'siegelingstcgtesting.firebasestorage.app';
const ART_MIRROR_PREFIX = `https://firebasestorage.googleapis.com/v0/b/${ART_MIRROR_BUCKET}/o/`;

/* Only a download URL for this project's own bucket may be mirrored. The host is
   compared after parsing rather than by string prefix alone, so a lookalike like
   `firebasestorage.googleapis.com.evil.test` cannot satisfy it. */
function isMirrorableArtUrl(target) {
  const raw = String(target || '');
  if (!raw.startsWith(ART_MIRROR_PREFIX)) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (error) {
    return false;
  }
  return parsed.protocol === 'https:'
    && parsed.hostname === 'firebasestorage.googleapis.com'
    && parsed.pathname.startsWith(`/v0/b/${ART_MIRROR_BUCKET}/o/`);
}

/* Thumbnail widths snap to fixed buckets (artThumbs.THUMB_WIDTHS) so the CDN
   and the bucket hold one copy per width instead of one per arbitrary `w`. */
const { parseThumbWidth, resizeArt, createLimiter } = artThumbs;
// Indirection so tests can stand in a bucket (firebase-admin's is getter-only).
const artThumbStore = { bucket: () => admin.storage().bucket() };

const RESIZE_SLOTS = 2;
const withResizeSlot = createLimiter(RESIZE_SLOTS);

app.get('/api/cards/art-mirror', async (req, res) => {
  const target = String(req.query.url || '');
  if (!isMirrorableArtUrl(target)) {
    // Anything not addressed to this project's own bucket is refused outright,
    // so this cannot be used to fetch a URL of the caller's choosing.
    return res.status(400).json({ error: 'Only this project\'s card art can be mirrored.' });
  }
  const sendArt = (body, contentType) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Content-Type', contentType);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(body);
  };
  try {
    const width = parseThumbWidth(req.query.w);
    // The ready-made thumbnail, when this art has one (see artThumbs.js).
    const token = artThumbs.artToken(target);
    // Only a cut of the original art may be stored: one made from another
    // thumbnail (the hub's art-fit probe asks for those) could store a small
    // image under a larger width.
    const fromOriginal = !decodeURIComponent(new URL(target).pathname).includes('/o/art-thumbs/');
    if (width && token) {
      const ready = await artThumbs.readThumb(artThumbStore.bucket(), token, width);
      if (ready) {
        return sendArt(ready, 'image/webp');
      }
    }
    const upstream = await fetch(target);
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: 'Card art could not be read.' });
    }
    const type = upstream.headers.get('content-type') || '';
    if (!type.startsWith('image/')) {
      return res.status(415).json({ error: 'That is not an image.' });
    }
    let body = Buffer.from(await upstream.arrayBuffer());
    let contentType = type;
    if (width) {
      // Card art ships at 1024x1536. Surfaces that show dozens of cards at once
      // (the landing page's drifting rows) decode every one, and on iOS Safari
      // that much bitmap memory gets the tab killed and reloaded. A thumbnail is
      // decoded at a fraction of the size; on any resize failure the original
      // bytes still go out so the card is never blank.
      try {
        body = await withResizeSlot(() => resizeArt(body, width));
        contentType = 'image/webp';
        if (token && fromOriginal) {
          // Built on demand only because it was missing; from now on pages load
          // it directly.
          await artThumbs.saveThumb(artThumbStore.bucket(), token, width, body)
            .catch((error) => console.warn('art thumbnail save failed', error?.message || error));
        }
      } catch (error) {
        console.warn('art-mirror resize failed; serving the original', error);
      }
    }
    return sendArt(body, contentType);
  } catch (error) {
    return res.status(502).json({ error: 'Card art could not be read.' });
  }
});

app.get('/api/cards/editor/auth/gate', (req, res) => {
  res.json({
    required: gateConfigured(),
    unlocked: isValidGateToken(readGateToken(req)),
    ttlHours: GATE.ttlHours
  });
});

app.post('/api/cards/editor/auth/gate', async (req, res) => {
  const passphrase = req.body && typeof req.body.passphrase === 'string' ? req.body.passphrase : '';
  if (!gateConfigured()) {
    return res.json({ token: issueGateToken(), ttlHours: GATE.ttlHours });
  }
  let ok = false;
  try {
    ok = Boolean(passphrase) && await bcrypt.compare(passphrase, GATE.hash.trim());
  } catch (error) {
    ok = false;
  }
  if (!ok) {
    // One message for every failure, so the response cannot be used to tell
    // "no passphrase set" apart from "wrong passphrase".
    return res.status(401).json({ error: 'That passphrase does not open the dashboard.' });
  }
  return res.json({ token: issueGateToken(), ttlHours: GATE.ttlHours });
});

app.post('/api/cards/editor/auth/bootstrap', async (req, res) => {
  try {
    const response = await bootstrapEditor(req.body?.email, req.body?.password, req.body?.displayName);
    res.json({
      token: response.token,
      auth: response.auth,
      firestoreAvailable: true,
      firestoreError: ''
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Unable to create the dashboard admin account.' });
  }
});

app.post('/api/cards/editor/auth/login', async (req, res) => {
  try {
    const response = await loginEditor(req.body?.email, req.body?.password);
    res.json({
      token: response.token,
      auth: response.auth,
      firestoreAvailable: true,
      firestoreError: ''
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Unable to log in to the dashboard.' });
  }
});

app.post('/api/cards/editor/art', async (req, res) => {
  if (!passesGate(req, res)) {
    return;
  }
  try {
    await requireEditor(readEditorToken(req));
    // Firebase Functions (gen2) buffer the request body into `req.rawBody`
    // before Express runs, so streaming parsers like multer never receive the
    // multipart data and the upload 500s. Parse the buffered body with busboy
    // directly instead. See parseCardArtUpload.
    const { fields, file } = await parseCardArtUpload(req);
    const cardId = normalizeCardArtId(fields.cardId);
    if (!file || !file.buffer?.length) {
      throw badRequest('Choose an image file to upload.');
    }
    const extension = resolveCardArtExtension(file);
    const artVariant = normalizeCardArtVariant(fields.artVariant);
    const objectPath = buildCardArtObjectPath(cardId, extension, artVariant);
    const bucket = admin.storage().bucket();
    const objectRef = bucket.file(objectPath);
    const downloadToken = crypto.randomUUID();
    await objectRef.save(file.buffer, {
      resumable: false,
      metadata: {
        contentType: file.mimetype || `image/${extension === 'jpg' ? 'jpeg' : extension}`,
        cacheControl: 'public,max-age=31536000,immutable',
        metadata: {
          firebaseStorageDownloadTokens: downloadToken
        }
      }
    });
    await objectRef.makePublic().catch(() => {});
    // Pages load card art as ready-made thumbnails keyed by this token; build
    // them now so the very first visitor never waits on a resize. A failure
    // here only costs speed - the art mirror builds any missing cut on demand.
    try {
      await withResizeSlot(() => artThumbs.buildThumbs(bucket, downloadToken, file.buffer));
    } catch (error) {
      console.warn('card art thumbnails were not built at upload', error?.message || error);
    }
    const publicUrl = buildCardArtPublicUrl(bucket.name, objectPath, downloadToken);
    res.json({ ok: true, url: publicUrl, artVariant });
  } catch (error) {
    const status = error.statusCode || (String(error.message || '').includes('Sign in') ? 400 : 500);
    res.status(status).json({ error: error.message || 'Unable to upload card art.' });
  }
});

app.post('/api/cards/editor/auth/logout', async (req, res) => {
  try {
    const token = readEditorToken(req);
    if (token) {
      await sessionRef(token).delete();
    }
    res.json({
      ok: true,
      auth: {
        available: true,
        bootstrappable: !(await hasAnyAdmin()),
        authenticated: false,
        canEdit: false,
        email: null,
        displayName: null
      }
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Unable to end that dashboard session.' });
  }
});

// 1 GiB: the default 256 MiB ran out during a burst of art-mirror resizes
// (each original decodes to ~6 MB of bitmap before libvips' own buffers).
const api = onRequest({ region: 'us-central1', memory: '1GiB' }, app);
exports.api = api;
exports.app = app;

async function loadCardsSnapshot() {
  const snapshot = await docRef(DOCS.cards).get();
  const data = snapshot.data() || {};
  return {
    data: {
      cards: safeArray(data.cards),
      moves: safeArray(data.moves)
    },
    updatedBy: stringOrEmpty(data.updatedBy),
    updatedAt: timestampToIso(data.updatedAt, snapshot)
  };
}

async function loadSimpleSnapshot(config) {
  const snapshot = await docRef(config).get();
  const data = snapshot.data() || {};
  return {
    data: {
      [config.field]: safeArray(data[config.field])
    },
    updatedBy: stringOrEmpty(data.updatedBy),
    updatedAt: timestampToIso(data.updatedAt, snapshot)
  };
}

function resolveCardsPayload(body, currentData) {
  const submittedCards = body && Object.prototype.hasOwnProperty.call(body, 'cards') ? body.cards : undefined;
  const currentCards = safeArray(currentData.cards);
  let cards = Array.isArray(submittedCards) ? submittedCards : currentCards;
  if (Array.isArray(submittedCards) && submittedCards.length === 0 && currentCards.length > 0) {
    cards = currentCards;
  }
  if (!Array.isArray(cards)) {
    throw badRequest("The JSON must contain a top-level 'cards' array.");
  }
  const submittedMoves = body && Object.prototype.hasOwnProperty.call(body, 'moves') ? body.moves : undefined;
  const currentMoves = safeArray(currentData.moves);
  let moves = Array.isArray(submittedMoves) ? submittedMoves : currentMoves;
  if (Array.isArray(submittedMoves) && submittedMoves.length === 0 && currentMoves.length > 0) {
    moves = currentMoves;
  }
  return { cards, moves: safeArray(moves) };
}

function resolveSimplePayload(submitted, fallback, fieldName) {
  const fallbackArray = safeArray(fallback);
  let value = Array.isArray(submitted) ? submitted : fallbackArray;
  if (Array.isArray(submitted) && submitted.length === 0 && fallbackArray.length > 0) {
    value = fallbackArray;
  }
  if (!Array.isArray(value)) {
    throw badRequest(`The JSON must contain a top-level '${fieldName}' array.`);
  }
  return value;
}

function resolveLiveElementsPayload(submittedLiveElements, fallbackElements) {
  if (submittedLiveElements && Array.isArray(submittedLiveElements.elements)) {
    if (submittedLiveElements.elements.length === 0 && safeArray(fallbackElements).length > 0) {
      return safeArray(fallbackElements);
    }
    return submittedLiveElements.elements;
  }
  return safeArray(fallbackElements);
}

function validateEditorBundle(bundle) {
  const cards = requireArray(bundle.cards, 'cards');
  const moves = requireArray(bundle.moves, 'moves');
  const decks = requireArray(bundle.decks, 'decks');
  const trainers = requireArray(bundle.trainers, 'trainers');
  const liveElements = requireArray(bundle.liveElements, 'liveElements.elements');

  const cardIds = validateCards(cards, moves);
  const trainerState = validateTrainers(trainers);
  const activeLiveElements = validateLiveElements(liveElements);
  validateDecks(decks, cardIds, trainerState, activeLiveElements);
}

function validateCards(cards, moves) {
  const cardIds = new Set();
  const moveIds = new Set();
  for (const move of moves) {
    const moveId = normalizeLower(move?.id);
    if (!moveId) {
      throw badRequest('Every shared move needs a non-blank id.');
    }
    if (moveIds.has(moveId)) {
      throw badRequest(`Duplicate shared move id '${moveId}'.`);
    }
    moveIds.add(moveId);
    validateAbility(`Move '${moveId}'`, move, null);
  }

  for (const card of cards) {
    const cardId = normalizeLower(card?.id);
    if (!cardId) {
      throw badRequest('Every card needs a non-blank id.');
    }
    if (cardIds.has(cardId)) {
      throw badRequest(`Duplicate card id '${cardId}'.`);
    }
    cardIds.add(cardId);
    if (!normalizeText(card?.name)) {
      throw badRequest(`Card '${cardId}' needs a name.`);
    }
    validateEnum(card?.element, ELEMENTS, `Card '${cardId}' needs a valid element.`);
    validateEnum(card?.rarity, RARITIES, `Card '${cardId}' needs a valid rarity.`);

    const cardType = normalizeCardType(card?.type || card?.cardType || inferCardType(card));
    if (cardType === 'SIEGLING') {
      validateEnum(card?.preferredRow, ROWS, `Siegeling '${cardId}' needs a valid preferred row.`);
      const ids = Array.isArray(card?.moveIds) ? card.moveIds.map(normalizeLower).filter(Boolean) : [];
      for (const moveId of ids) {
        if (!moveIds.has(moveId)) {
          throw badRequest(`Siegeling '${cardId}' references unknown move id '${moveId}'.`);
        }
      }
    } else {
      validateAbility(`Card '${cardId}' ability`, card?.ability, null);
    }
    validateCardArtFields(cardId, card);
  }
  return cardIds;
}

function validateCardArtFields(cardId, card) {
  validateCardArtUrl(cardId, 'cardArtUrl', card?.cardArtUrl);
  validateCardArtUrl(cardId, 'holographicCardArtUrl', card?.holographicCardArtUrl);
  if (card?.holographicCardArtScale != null && card?.holographicCardArtScale !== '') {
    const scale = Number(card.holographicCardArtScale);
    if (!Number.isFinite(scale) || scale < 0.25 || scale > 3) {
      throw badRequest(`Card '${cardId}' holographicCardArtScale must be between 0.25 and 3.`);
    }
  }
  const mode = normalizeUpper(card?.cardArtMode);
  if (mode && mode !== 'REPLACE' && mode !== 'OVERLAY') {
    throw badRequest(`Card '${cardId}' has an invalid cardArtMode '${card?.cardArtMode}'.`);
  }
}

function validateCardArtUrl(cardId, fieldName, rawUrl) {
  const cardArtUrl = normalizeText(rawUrl);
  if (!cardArtUrl) return;
  if (cardArtUrl.toLowerCase().startsWith('data:')) {
    throw badRequest(`Card '${cardId}' ${fieldName} uses an embedded image upload (data URL). Upload the image again.`);
  }
  if (cardArtUrl.length > 2048) {
    throw badRequest(`Card '${cardId}' ${fieldName} is too long for Firestore (${cardArtUrl.length} characters).`);
  }
  if (cardArtUrl.startsWith('/assets/cards/')) {
    throw badRequest(`Card '${cardId}' uses ${cardArtUrl}, which is not hosted for the live game. Use Upload Image in the dashboard so art is stored in cloud storage.`);
  }
}

function normalizeCardArtVariant(value) {
  return normalizeUpper(value) === 'HOLOGRAPHIC' ? 'HOLOGRAPHIC' : 'STANDARD';
}

function buildCardArtObjectPath(cardId, extension, artVariant) {
  const suffix = normalizeCardArtVariant(artVariant) === 'HOLOGRAPHIC' ? '-holographic' : '';
  return `cards/${cardId}${suffix}.${extension}`;
}

function validateTrainers(trainers) {
  const trainerIds = new Set();
  const activeTrainerIds = new Set();
  for (const trainer of trainers) {
    const trainerId = normalizeLower(trainer?.id);
    if (!trainerId) {
      throw badRequest('Every SiegeKnight needs a non-blank id.');
    }
    if (trainerIds.has(trainerId)) {
      throw badRequest(`Duplicate SiegeKnight id '${trainerId}'.`);
    }
    trainerIds.add(trainerId);
    if (!normalizeText(trainer?.name)) {
      throw badRequest(`SiegeKnight '${trainerId}' needs a name.`);
    }
    validateEnum(trainer?.element, ELEMENTS, `SiegeKnight '${trainerId}' needs a valid element.`);
    validateEnum(trainer?.rarity, RARITIES, `SiegeKnight '${trainerId}' needs a valid rarity.`);
    if (!normalizeText(trainer?.tier)) {
      throw badRequest(`SiegeKnight '${trainerId}' needs a tier.`);
    }
    if (trainer?.active !== false) {
      activeTrainerIds.add(trainerId);
    }
    validateAbility(`SiegeKnight '${trainerId}' passive ability`, trainer?.passiveAbility, true);
    validateAbility(`SiegeKnight '${trainerId}' active ability`, trainer?.activeAbility, false);
  }
  if (activeTrainerIds.size === 0) {
    throw badRequest('Keep at least one SiegeKnight active in the live game.');
  }
  return { trainerIds, activeTrainerIds };
}

function validateLiveElements(liveElements) {
  const active = new Set();
  for (const row of liveElements) {
    const element = normalizeUpper(row?.element ?? row);
    if (!element || !ELEMENTS.has(element)) {
      throw badRequest('Live element rows must use valid element names.');
    }
    if (row?.active !== false) {
      active.add(element);
    }
  }
  if (active.size === 0) {
    throw badRequest('Keep at least one live element active for gameplay.');
  }
  return active;
}

function validateDecks(decks, cardIds, trainerState, activeLiveElements) {
  const deckIds = new Set();
  let hasActiveDeck = false;
  for (const deck of decks) {
    const deckId = normalizeLower(deck?.id);
    if (!deckId) {
      throw badRequest('Every preset deck needs a non-blank id.');
    }
    if (deckIds.has(deckId)) {
      throw badRequest(`Duplicate preset deck id '${deckId}'.`);
    }
    deckIds.add(deckId);
    if (!normalizeText(deck?.name)) {
      throw badRequest(`Preset deck '${deckId}' needs a name.`);
    }
    const trainerId = normalizeLower(deck?.recommendedTrainerId);
    if (!trainerId || !trainerState.trainerIds.has(trainerId)) {
      throw badRequest(`Preset deck '${deckId}' must use a valid recommended trainer id.`);
    }

    const active = deck?.active !== false;
    if (active) {
      if (!trainerState.activeTrainerIds.has(trainerId)) {
        throw badRequest(`Active preset deck '${deckId}' must use an active recommended trainer.`);
      }
      hasActiveDeck = true;
    }

    const elements = Array.isArray(deck?.elements) ? deck.elements.map(normalizeUpper).filter(Boolean) : [];
    if (active) {
      for (const element of elements) {
        if (element !== 'NEUTRAL' && !activeLiveElements.has(element)) {
          throw badRequest(`Active preset deck '${deckId}' references inactive live element '${element}'.`);
        }
      }
    }

    const deckCardIds = Array.isArray(deck?.cardIds) ? deck.cardIds.map(normalizeLower).filter(Boolean) : [];
    if (deckCardIds.length > 0) {
      const counts = new Map();
      for (const cardId of deckCardIds) {
        if (!cardIds.has(cardId)) {
          throw badRequest(`Preset deck '${deckId}' contains unknown card id '${cardId}'.`);
        }
        counts.set(cardId, (counts.get(cardId) || 0) + 1);
      }
      for (const [cardId, count] of counts.entries()) {
        if (count > DECK_RULES.maxCopies) {
          throw badRequest(`Preset deck '${deckId}' uses more than ${DECK_RULES.maxCopies} copies of '${cardId}'.`);
        }
      }
      if (active && deckCardIds.length < DECK_RULES.minDeckSize) {
        throw badRequest(`Active preset deck '${deckId}' must contain at least ${DECK_RULES.minDeckSize} cards.`);
      }
    } else if (active && elements.length === 0) {
      throw badRequest(`Active preset deck '${deckId}' needs cards or at least one seed element.`);
    }
  }
  if (!hasActiveDeck) {
    throw badRequest('Keep at least one preset deck active in the game.');
  }
}

function validateAbility(label, ability, shouldBePassive) {
  if (!ability || typeof ability !== 'object') {
    throw badRequest(`${label} is missing.`);
  }
  if (!normalizeText(ability.name)) {
    throw badRequest(`${label} needs a name.`);
  }
  const targetType = normalizeUpper(ability.targetType);
  const targetRule = targetType ? TARGET_RULES[targetType] : null;
  if (!targetRule) {
    throw badRequest(`${label} needs a valid target type.`);
  }
  if (targetRule.requiresRow && !normalizeUpper(ability.targetRow)) {
    throw badRequest(`${label} needs a target row.`);
  }
  const effectType = normalizeLower(ability.effectType);
  if (!effectType || !SUPPORTED_EFFECT_TYPES.has(effectType)) {
    throw badRequest(`${label} uses an unsupported effect type.`);
  }
  if (ability.requiredEnergy != null && Number(ability.requiredEnergy) < 0) {
    throw badRequest(`${label} cannot require negative energy.`);
  }
  if (shouldBePassive != null && Boolean(ability.passive) !== shouldBePassive) {
    throw badRequest(`${label} has the wrong passive flag.`);
  }
}

function latestUpdateMeta(snapshots) {
  const sorted = snapshots
    .map((snapshot) => ({
      updatedBy: snapshot.updatedBy || '',
      updatedAt: snapshot.updatedAt || ''
    }))
    .sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)));
  return sorted[0] || { updatedBy: '', updatedAt: '' };
}

function buildFilePath() {
  return 'Cards: appConfig/cardOverrides | Decks: appConfig/presetDecks | SiegeKnights: appConfig/trainerCards | Live elements: appConfig/liveElements';
}

function docRef(config) {
  return db.collection(config.collection).doc(config.document);
}

function saveDocument(config, payload) {
  return docRef(config).set(payload, { merge: false });
}

async function saveEditorBundle(nextState, updatedByEmail) {
  const now = FieldValue.serverTimestamp();
  const updatedBy = normalizeUpdatedBy(updatedByEmail);

  await db.runTransaction(async transaction => {
    const signup = await transaction.get(docRef(DOCS.signupRoster));
    if (signup.exists) {
      try {
        validateRoster(rosterIds(signup), nextState.trainers?.trainers, nextState.liveElements?.elements);
      } catch (error) {
        throw badRequest('Keep published signup choices playable. Update Signup choices before removing a selected SiegeKnight or switching off their element.');
      }
    }
    transaction.set(docRef(DOCS.cards), {
      cards: safeArray(nextState.cards?.cards),
      moves: safeArray(nextState.cards?.moves),
      updatedBy,
      updatedAt: now
    }, { merge: false });

    transaction.set(docRef(DOCS.decks), {
      decks: safeArray(nextState.decks?.decks),
      updatedBy,
      updatedAt: now
    }, { merge: false });

    transaction.set(docRef(DOCS.trainers), {
      trainers: safeArray(nextState.trainers?.trainers),
      updatedBy,
      updatedAt: now
    }, { merge: false });

    transaction.set(docRef(DOCS.liveElements), {
      elements: safeArray(nextState.liveElements?.elements),
      updatedBy,
      updatedAt: now
    }, { merge: false });

    transaction.set(docRef(DOCS.publishSignal), {
      version: FieldValue.increment(1),
      updatedBy,
      updatedAt: now
    }, { merge: true });
  });
}

function readEditorToken(req) {
  return String(req.get('X-Card-Editor-Token') || '').trim();
}

/* ---------- dashboard passphrase gate ----------
   Mirrors CardEditorGateService on the Java side, token format included, because
   BOTH backends are reachable: Hosting rewrites /api/cards/editor** to this
   function, while the Cloud Run service answers the same paths on its own
   run.app URL. A gate on only one of them is a gate on neither.

   It is a front door, not a permission boundary: this page is a public static
   file, so anyone can skip its UI and post here directly. That is exactly why
   the check is server-side on the writes, and why requireEditor still runs. */
const GATE = {
  // A bcrypt hash, never the passphrase. Override CARD_DASHBOARD_GATE_HASH in
  // the function's environment to rotate without a code change; empty stands the
  // gate open, which is what local emulator work wants.
  hash: process.env.CARD_DASHBOARD_GATE_HASH
    || '$2a$10$2vKVPUeTju2jvj7skTgznubDZ661aEze/3JqlUVRulaV85W5jpiOC',
  ttlHours: Number(process.env.CARD_DASHBOARD_GATE_TTL_HOURS || 336),
  // Empty derives from the hash, which is already a per-environment secret; set
  // it to invalidate every outstanding unlock at once.
  secret: process.env.CARD_DASHBOARD_GATE_SECRET || ''
};
const GATE_CLOCK_SKEW_SECONDS = 120;

function gateConfigured() {
  return Boolean(GATE.hash && GATE.hash.trim());
}

function gateSigningKey() {
  return GATE.secret.trim() || ('gate:' + GATE.hash.trim());
}

function signGatePayload(payload) {
  return crypto.createHmac('sha256', gateSigningKey())
    .update(payload)
    .digest('base64url');
}

function issueGateToken() {
  const ttl = GATE.ttlHours > 0 ? GATE.ttlHours : 336;
  const expiry = String(Math.floor(Date.now() / 1000) + Math.round(ttl * 3600));
  return expiry + '.' + signGatePayload(expiry);
}

function isValidGateToken(token) {
  if (!gateConfigured()) {
    return true;
  }
  const raw = String(token || '').trim();
  if (!raw) {
    return false;
  }
  const dot = raw.lastIndexOf('.');
  if (dot <= 0 || dot === raw.length - 1) {
    return false;
  }
  const expiryPart = raw.slice(0, dot);
  const signaturePart = raw.slice(dot + 1);
  if (!/^\d+$/.test(expiryPart)) {
    return false;
  }
  if (Math.floor(Date.now() / 1000) - GATE_CLOCK_SKEW_SECONDS > Number(expiryPart)) {
    return false;
  }
  const expected = Buffer.from(signGatePayload(expiryPart));
  const given = Buffer.from(signaturePart);
  // timingSafeEqual throws on a length mismatch, which is itself the answer.
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

function readGateToken(req) {
  return String(req.get('X-Card-Editor-Gate') || '').trim();
}

/** Returns true when the request may proceed; otherwise answers 401 itself. */
function passesGate(req, res) {
  if (isValidGateToken(readGateToken(req))) {
    return true;
  }
  res.status(401).json({ error: 'The dashboard is locked. Enter the dashboard passphrase and try again.' });
  return false;
}

async function describeAuth(token) {
  const bootstrappable = !(await hasAnyAdmin());
  const identity = await resolveIdentity(token);
  return {
    available: true,
    bootstrappable,
    authenticated: Boolean(identity),
    canEdit: Boolean(identity),
    email: identity ? identity.email : null,
    displayName: identity ? identity.displayName : null
  };
}

async function bootstrapEditor(email, password, displayName) {
  const normalizedEmail = normalizeEmail(email);
  validatePassword(password);
  const normalizedDisplayName = normalizeDisplayName(displayName, normalizedEmail);

  await db.runTransaction(async (transaction) => {
    const adminProbe = await transaction.get(db.collection(AUTH.adminsCollection).limit(1));
    if (!adminProbe.empty) {
      throw badRequest('The dashboard already has an admin account. Use login instead.');
    }
    const existing = await transaction.get(adminRef(normalizedEmail));
    if (existing.exists) {
      throw badRequest('That editor account already exists.');
    }
    transaction.create(adminRef(normalizedEmail), {
      email: normalizedEmail,
      displayName: normalizedDisplayName,
      passwordHash: await bcrypt.hash(password, 10),
      createdAt: new Date().toISOString()
    });
  });

  return createSession(normalizedEmail, normalizedDisplayName);
}

async function loginEditor(email, password) {
  const normalizedEmail = normalizeEmail(email);
  const snapshot = await adminRef(normalizedEmail).get();
  if (!snapshot.exists) {
    throw badRequest('That dashboard admin account was not found.');
  }
  const data = snapshot.data() || {};
  const matches = await bcrypt.compare(String(password || ''), String(data.passwordHash || ''));
  if (!matches) {
    throw badRequest('Email or password is incorrect.');
  }
  return createSession(normalizedEmail, stringOrEmpty(data.displayName) || normalizedEmail);
}

async function createSession(email, displayName) {
  const token = db.collection('_').doc().id.replace(/-/g, '');
  const expiresAt = new Date(Date.now() + AUTH.sessionTtlDays * 24 * 60 * 60 * 1000);
  await sessionRef(token).set({
    email,
    displayName,
    createdAt: new Date().toISOString(),
    expiresAt: expiresAt.toISOString()
  });
  return {
    token,
    auth: {
      available: true,
      bootstrappable: !(await hasAnyAdmin()),
      authenticated: true,
      canEdit: true,
      email,
      displayName
    }
  };
}

async function requireEditor(token) {
  const identity = await resolveIdentity(token);
  if (!identity) {
    throw badRequest('Sign in to publish live card data.');
  }
  return identity;
}

async function resolveIdentity(token) {
  if (!token) {
    return null;
  }
  const snapshot = await sessionRef(token).get();
  if (!snapshot.exists) {
    return null;
  }
  const data = snapshot.data() || {};
  const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
  if (!expiresAt || Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < Date.now()) {
    await sessionRef(token).delete().catch(() => {});
    return null;
  }
  const email = stringOrEmpty(data.email);
  if (!email) {
    return null;
  }
  return {
    email,
    displayName: stringOrEmpty(data.displayName) || email
  };
}

async function hasAnyAdmin() {
  const snapshot = await db.collection(AUTH.adminsCollection).limit(1).get();
  return !snapshot.empty;
}

function adminRef(email) {
  return db.collection(AUTH.adminsCollection).doc(email);
}

function sessionRef(token) {
  return db.collection(AUTH.sessionsCollection).doc(token);
}

function normalizeEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized.includes('@') || normalized.startsWith('@') || normalized.endsWith('@')) {
    throw badRequest('Enter a valid email address.');
  }
  if (normalized.length > 190) {
    throw badRequest('That email is too long.');
  }
  return normalized;
}

function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 8) {
    throw badRequest('Editor passwords must be at least 8 characters.');
  }
  if (value.length > 72) {
    throw badRequest('Editor passwords must be 72 characters or fewer.');
  }
}

function normalizeDisplayName(displayName, email) {
  let candidate = String(displayName || '').trim();
  if (!candidate) {
    candidate = email.slice(0, email.indexOf('@'));
  }
  if (candidate.length > 30) {
    candidate = candidate.slice(0, 30);
  }
  return candidate;
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function requireArray(value, fieldName) {
  if (!Array.isArray(value)) {
    throw badRequest(`The JSON must contain a top-level '${fieldName}' array.`);
  }
  return value;
}

function stringOrEmpty(value) {
  return typeof value === 'string' ? value : '';
}

function normalizeText(value) {
  const normalized = String(value || '').trim();
  return normalized || '';
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase();
}

function normalizeUpper(value) {
  return normalizeText(value).toUpperCase();
}

function validateEnum(value, allowedValues, message) {
  if (!allowedValues.has(normalizeUpper(value))) {
    throw badRequest(message);
  }
}

function normalizeCardType(value) {
  const normalized = normalizeUpper(value || 'SIEGLING');
  return CARD_TYPES.has(normalized) ? normalized : 'SIEGLING';
}

function inferCardType(card) {
  if (card?.trapBucketElement != null || card?.trapBucketAmount != null) {
    return 'TRAP';
  }
  if (card?.requiredComboSize != null || card?.requiredComboSignature != null || card?.requiredReaction != null) {
    return 'SPELL';
  }
  if (card?.ability != null && !looksLikeSiegling(card)) {
    return 'SPELL';
  }
  return 'SIEGLING';
}

function looksLikeSiegling(card) {
  return card?.health != null
    || card?.speed != null
    || card?.preferredRow != null
    || card?.evolvesFromId != null
    || Array.isArray(card?.notches)
    || Array.isArray(card?.moveIds);
}

function normalizeUpdatedBy(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized || 'unknown';
}

function timestampToIso(value, snapshot) {
  if (value && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (snapshot?.updateTime && typeof snapshot.updateTime.toDate === 'function') {
    return snapshot.updateTime.toDate().toISOString();
  }
  return '';
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function normalizeCardArtId(cardId) {
  const normalized = String(cardId || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '');
  if (!normalized) {
    throw badRequest('Card art upload requires a valid card id.');
  }
  return normalized;
}

function resolveCardArtExtension(file) {
  const originalName = String(file?.originalname || '');
  const dotIndex = originalName.lastIndexOf('.');
  if (dotIndex >= 0 && dotIndex < originalName.length - 1) {
    const extension = originalName.slice(dotIndex + 1).trim().toLowerCase();
    if (CARD_ART_EXTENSIONS.has(extension)) {
      return extension === 'jpeg' ? 'jpg' : extension;
    }
  }
  const fromContentType = CARD_ART_CONTENT_TYPES.get(String(file?.mimetype || '').toLowerCase());
  if (fromContentType) {
    return fromContentType;
  }
  throw badRequest('Unsupported image type. Use PNG, JPEG, WebP, GIF, or SVG.');
}

// Parse a multipart/form-data card-art upload. Cloud Functions (gen2) consume
// the request stream before Express middleware runs and expose the body as
// `req.rawBody`, so we feed that buffer to busboy rather than piping the
// request. Returns the parsed text fields plus a multer-compatible file object
// ({ buffer, originalname, mimetype }) so the rest of the handler and the
// resolveCardArtExtension helper stay unchanged.
function parseCardArtUpload(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers?.['content-type'] || '');
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      reject(badRequest('Card art upload must be sent as multipart/form-data.'));
      return;
    }

    let busboy;
    try {
      busboy = Busboy({
        headers: req.headers,
        limits: { fileSize: CARD_ART_MAX_BYTES, files: 1, fields: 16 }
      });
    } catch (error) {
      reject(badRequest('Could not read the uploaded form data.'));
      return;
    }

    const fields = {};
    const chunks = [];
    let fileInfo = null;
    let fileTooLarge = false;
    let settled = false;

    const fail = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error);
    };

    busboy.on('field', (name, value) => {
      fields[name] = value;
    });

    busboy.on('file', (name, stream, info) => {
      // Only the first "file" field is meaningful; drain any extras.
      if (name !== 'file' || fileInfo) {
        stream.resume();
        return;
      }
      fileInfo = info;
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('limit', () => {
        fileTooLarge = true;
        stream.resume();
      });
      stream.on('error', fail);
    });

    busboy.on('error', fail);
    busboy.on('close', () => {
      if (settled) {
        return;
      }
      if (fileTooLarge) {
        fail(badRequest('That image is too large. Use an image under 4 MB.'));
        return;
      }
      settled = true;
      resolve({
        fields,
        file: fileInfo
          ? {
              buffer: Buffer.concat(chunks),
              originalname: fileInfo.filename || '',
              mimetype: fileInfo.mimeType || fileInfo.mimetype || ''
            }
          : null
      });
    });

    if (req.rawBody) {
      busboy.end(req.rawBody);
    } else {
      req.pipe(busboy);
    }
  });
}

function buildCardArtPublicUrl(bucketName, objectPath, downloadToken) {
  if (downloadToken) {
    const encodedPath = encodeURIComponent(objectPath);
    return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodedPath}?alt=media&token=${downloadToken}`;
  }
  return `https://storage.googleapis.com/${bucketName}/${objectPath}`;
}

exports._private = {
  isMirrorableArtUrl,
  parseThumbWidth,
  resizeArt,
  artThumbStore,
  createLimiter,
  ART_MIRROR_BUCKET,
  // Gate internals, exported for the tests: the real passphrase is never in
  // them - they configure a gate with a hash of their own.
  isValidGateToken,
  issueGateToken,
  gateConfigured,
  GATE,
  inferCardType,
  resolveCardsPayload,
  resolveSimplePayload,
  resolveLiveElementsPayload,
  validateEditorBundle,
  validateCardArtFields,
  normalizeCardArtId,
  normalizeCardArtVariant,
  buildCardArtObjectPath,
  resolveCardArtExtension,
  parseCardArtUpload,
  buildCardArtPublicUrl,
  withSquireBobFallback,
  DEFAULT_SQUIRE_BOB_TRAINER
};
