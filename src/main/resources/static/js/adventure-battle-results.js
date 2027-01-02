/* Adventure's post-battle dialog, shared by the Arena and Siege battle pages. */
(function () {
  'use strict';

  const elements = new Set([
    'fire', 'ice', 'wind', 'earth', 'water', 'electric', 'metal',
    'shadow', 'undead', 'psychic', 'poison', 'light'
  ]);
  const biomes = new Set([...elements, 'obsidian', 'aurora', 'relic', 'badlands']);

  // One small picture per kind of answer (CampaignBonds.Approach): the button's icon, and the prop that
  // appears on the stage between Bob and the Siegeling once it is picked.
  const PROPS = {
    COMFORT: '<path d="M8 41 40 33M8 33l32 8" stroke="#8a5630" stroke-width="5" stroke-linecap="round"/><path class="abr-flame" d="M24 6c3 8 12 12 12 21a12 12 0 0 1-24 0c0-6 4-8 5-13 3 2 4 4 4 6 3-3 4-8 3-14Z" fill="#ff8a3c"/><path class="abr-flame" d="M24 19c2 4 6 6 6 11a6 6 0 0 1-12 0c0-4 4-6 6-11Z" fill="#ffe08a"/>',
    GUARD: '<path d="M24 4 41 10v13c0 11-7 17-17 21C14 40 7 34 7 23V10Z" fill="#7f9cc4" stroke="#dfe9f7" stroke-width="2.5"/><path d="M24 4v40C14 40 7 34 7 23V10Z" fill="#5b789f"/><path d="M24 14v18M16 21h16" stroke="#ffe08a" stroke-width="3.5" stroke-linecap="round"/>',
    PLAY: '<circle cx="24" cy="25" r="17" fill="#ef6f6c"/><path d="M8 20c10 7 22 7 32 0M10 34c9-6 19-6 28 0" stroke="#fff3d6" stroke-width="4" fill="none"/><circle cx="18" cy="15" r="3" fill="#fff" opacity=".6"/>',
    SPAR: '<g stroke-linecap="round"><path d="M10 8 36 36M38 8 12 36" stroke="#dfe6ee" stroke-width="5"/><path d="m29 37 9-8M19 37l-9-8" stroke="#d9a441" stroke-width="4.5"/><path d="m37 37 4 5M11 37l-4 5" stroke="#8a5630" stroke-width="5"/></g>',
    TALK: '<path d="M6 8h36v24H24l-10 9v-9H6Z" fill="#fff3d6" stroke="#c99a55" stroke-width="2.5" stroke-linejoin="round"/><path d="M13 16h22M13 23h15" stroke="#9a7040" stroke-width="3" stroke-linecap="round"/>'
  };
  const HEART = 'M12 21C5 15.5 2 12 2 7.8 2 4.8 4.3 3 6.8 3 9 3 11 4.3 12 6.4 13 4.3 15 3 17.2 3 19.7 3 22 4.8 22 7.8 22 12 19 15.5 12 21Z';
  const svg = (size, body, cls) => `<svg viewBox="0 0 ${size} ${size}" class="${cls || ''}" aria-hidden="true">${body}</svg>`;
  const heart = (cls) => svg(24, `<path d="${HEART}"/>`, cls);
  const REACTIONS = {
    LOVED: { pose: 'cheer', floaters: 9, sound: ['win', 0.45] },
    LIKED: { pose: 'cheer', floaters: 3, sound: ['seal', 0.6] },
    UNMOVED: { pose: 'idle', bubble: '…', sound: ['flip', 0.5] },
    DISLIKED: { pose: 'hurt', bubble: '💢', sound: ['hit', 0.5] }
  };
  // How tall each rarity stands next to Bob, in the story's world: a Sundile reaches his thigh, a Raydile is his
  // height, a Solgator is a car and Iternity is a house. Battles squash this range (SiegeSprites.heightVsSquire) so
  // both sides fit on one field; here there is one Siegeling, so the camera pulls back instead.
  const TIMES_BOB = { COMMON: 0.46, UNCOMMON: 1, RARE: 1.25, EPIC: 1.5, LEGENDARY: 3.2, MYTHIC: 3.2 };
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((done) => setTimeout(done, calm() ? 0 : ms));

  let dialog;

  /** The bonding moment lives on the campaign save, so both battle pages ask the server for it directly. */
  async function bondApi(body) {
    const token = localStorage.getItem('sieglingsCampaignToken');
    if (!token) return {};
    const response = await fetch('/api/campaign/bond', {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Campaign-Token': token, 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: body && JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || 'The campaign could not be reached.');
    return data;
  }

  /** Puts the Siegeling on the stage; returns a function that changes its pose (a no-op for a still picture). */
  function paintCompanion(host, companion) {
    const sprites = window.SiegeSprites;
    const sheet = sprites?.forCard(companion.id);
    if (!sheet) {
      const art = document.createElement('img');
      art.alt = '';
      art.src = companion.artUrl ? sprites?.cutoutSrc(companion.artUrl, 320) || companion.artUrl
        : '/img/siegelings/' + companion.id + '.webp';
      art.addEventListener('error', () => art.remove());
      // Its size is the body's, not the empty margin's around it.
      if (companion.artUrl) sprites?.measureCutout(companion.artUrl, 320, (body) => {
        const tall = body.bottom - body.top || 1;
        art.style.height = 100 / tall + '%';
        art.style.bottom = (body.bottom - 1) * 100 / tall + '%';
      });
      host.replaceChildren(art);
      return () => {};
    }
    const clip = document.createElement('span');
    const strip = document.createElement('i');
    clip.className = 'abr-clip';
    clip.style.aspectRatio = sheet.w + ' / ' + sheet.h;
    clip.style.height = 100 / sheet.fit + '%';
    clip.style.bottom = -sheet.base * 100 / sheet.fit + '%';
    clip.append(strip);
    host.replaceChildren(clip);
    const ready = {};
    const load = (pose) => ready[pose] ||= new Promise((done, fail) => {
      const image = new Image();
      image.onload = done;
      image.onerror = fail;
      image.src = sheet.dir + pose + '.webp';
    });
    let wanted;
    const setPose = (pose) => {
      wanted = pose;
      // Swapping to a strip that has not arrived would blank the figure, so it holds its old pose until then.
      load(pose).then(() => {
        if (wanted !== pose) return;
        strip.style.animation = 'none';
        strip.style.setProperty('--n', sheet.frames[pose]);
        strip.style.backgroundImage = 'url(' + sheet.dir + pose + '.webp)';
        void strip.offsetWidth;
        strip.style.animation = '';
      }, () => {});
    };
    setPose('idle');
    ['cheer', 'hurt'].forEach((pose) => load(pose).catch(() => {}));
    return setPose;
  }

  function paintMeter(host, bond) {
    host.querySelectorAll('.abr-heart').forEach((slot, index) => {
      const fill = index < bond.hearts ? 1 : index === bond.hearts ? bond.progress : 0;
      slot.style.setProperty('--fill', fill * 100 + '%');
    });
    host.querySelector('.abr-meter-note').textContent = bond.toNext
      ? bond.toNext + ' to next heart' : 'Fully bonded';
  }

  function paintNature(host, nature) {
    host.textContent = nature ? nature.label : 'Nature unknown';
    host.classList.toggle('is-known', !!nature);
  }

  function setUpBond(section, offer) {
    const find = (selector) => section.querySelector(selector);
    const { companion } = offer;
    const stage = find('.abr-stage');
    const answers = find('.abr-answers');
    const reply = find('.abr-reply');
    find('#abr-bond-title').textContent = 'Bond with ' + companion.name;
    find('.abr-tell').textContent = offer.tell;
    find('.abr-prompt').textContent = offer.prompt;
    paintNature(find('.abr-nature'), offer.nature);
    paintMeter(section, offer.bond);
    const size = TIMES_BOB[String(companion.rarity).toUpperCase()] || TIMES_BOB.COMMON;
    stage.style.setProperty('--times-bob', size);
    stage.dataset.size = size < 1 ? 'small' : size > 2 ? 'house' : size > 1 ? 'big' : 'even';
    const setPose = paintCompanion(find('.abr-mon'), companion);

    function floaters(count) {
      for (let i = 0; i < count; i++) {
        const bit = document.createElement('span');
        bit.className = 'abr-float';
        bit.innerHTML = heart();
        bit.style.cssText = `--x:${Math.round(Math.random() * 110 - 55)}px;--d:${i * 90}ms;--s:${(0.7 + Math.random() * 0.7).toFixed(2)}`;
        find('.abr-mon').append(bit);
        bit.addEventListener('animationend', () => bit.remove());
      }
    }

    function reveal(result, label, quiet) {
      const reaction = REACTIONS[result.reaction];
      stage.dataset.reaction = result.reaction;
      section.dataset.reaction = result.reaction;
      setPose(reaction.pose);
      find('.abr-bubble').textContent = reaction.bubble || '';
      if (!quiet) {
        if (reaction.floaters && !calm()) floaters(reaction.floaters);
        window.SieglingsSounds?.play(...reaction.sound);
      }
      paintMeter(section, result.bond);
      paintNature(find('.abr-nature'), result.nature);
      find('.abr-ask').hidden = true;

      const line = (cls, text, tag) => {
        const node = document.createElement(tag || 'p');
        node.className = cls;
        node.textContent = text;
        return node;
      };
      const change = result.change > 0 ? '+' + result.change + ' bond' : result.change < 0 ? '−' + -result.change + ' bond' : 'No change';
      const head = line('abr-headline', result.headline, 'h3');
      head.append(line('abr-change', change, 'span'));
      const rows = [line('abr-you', 'You chose: ' + label), head, line('abr-why', result.text)];
      if (result.newHeart) {
        rows.push(line('abr-perk', 'New heart!' + (result.healthGained
          ? ' ' + companion.name + ' now has +' + result.bond.health + ' Health in Adventure battles.'
          : result.bond.nextHealthHeart ? ' Heart ' + result.bond.nextHealthHeart + ' gives it more Health.' : '')));
      }
      rows.push(line('abr-learned', (result.natureLearned ? 'You learned its nature. ' : '')
        + result.nature.label + ': ' + result.nature.summary));
      reply.replaceChildren(...rows);
      if (!quiet) reply.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    }

    offer.options.forEach((option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.choice = option.id;
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = '<span aria-hidden="true">' + svg(48, PROPS[option.id]) + '</span>';
      button.append(option.label);
      button.addEventListener('click', async () => {
        const all = answers.querySelectorAll('button');
        all.forEach((other) => { other.disabled = true; });
        button.setAttribute('aria-pressed', 'true');
        find('.abr-error').textContent = '';
        try {
          const result = await bondApi({ choice: option.id });
          // A retry after a lost reply gets the first answer's outcome, so show the choice that counted.
          const counted = offer.options.find((o) => o.id === result.choice) || option;
          find('.abr-prop').innerHTML = svg(48, PROPS[counted.id]);
          stage.dataset.prop = counted.id;
          await wait(950);
          reveal(result, counted.label);
        } catch (error) {
          all.forEach((other) => { other.disabled = false; });
          button.setAttribute('aria-pressed', 'false');
          find('.abr-error').textContent = 'That didn’t go through. Try again.';
        }
      });
      answers.append(button);
    });

    if (offer.result) {
      const counted = offer.options.find((o) => o.id === offer.result.choice);
      find('.abr-prop').innerHTML = svg(48, PROPS[counted.id]);
      stage.dataset.prop = counted.id;
      reveal(offer.result, counted.label, true);
    }
    section.hidden = false;
  }

  function show(results) {
    if (dialog?.open) return;

    const siege = results.mode === 'siege';
    const theme = String(results.theme || '').toLowerCase();
    const hasTheme = (siege ? biomes : elements).has(theme);

    dialog = document.createElement('dialog');
    dialog.className = 'adventure-battle-results';
    dialog.dataset.mode = results.mode;
    dialog.dataset.outcome = results.outcome;
    dialog.dataset.theme = hasTheme ? theme : 'neutral';
    dialog.setAttribute('aria-labelledby', 'abr-title');
    dialog.addEventListener('cancel', (event) => event.preventDefault());
    if (hasTheme) dialog.style.setProperty('--abr-scene', 'url(/img/lands/' + theme + '.webp)');

    dialog.innerHTML = `
      <div class="abr-paper">
        <header class="abr-header">
          <div class="abr-masthead"></div>
          <h1 id="abr-title" tabindex="-1" autofocus></h1>
          <div class="abr-encounter"></div>
        </header>
        <dl class="abr-stats" aria-label="Battle totals"></dl>
        <p class="abr-summary" hidden></p>
        <section class="abr-bond" aria-labelledby="abr-bond-title" hidden>
          <div class="abr-bond-header">
            <h2 id="abr-bond-title"></h2>
            <span class="abr-nature"></span>
          </div>
          <div class="abr-stage" aria-hidden="true">
            <div class="abr-mon-spot"><div class="abr-mon"></div><b class="abr-bubble"></b></div>
            <div class="abr-prop"></div>
            <img class="abr-bob" src="/img/sprites/squire-bob/left-idle.webp" alt="">
          </div>
          <div class="abr-meter">${('<span class="abr-heart">' + heart() + '<i>' + heart() + '</i></span>').repeat(5)}<span class="abr-meter-note"></span></div>
          <div class="abr-ask">
            <p class="abr-tell"></p>
            <p class="abr-prompt"></p>
            <div class="abr-answers" role="group" aria-label="Choose a response"></div>
            <p class="abr-error" role="alert"></p>
          </div>
          <div class="abr-reply" role="status"></div>
        </section>
        <footer class="abr-footer">
          <button class="abr-continue" type="button">Return to Adventure <span aria-hidden="true">→</span></button>
        </footer>
      </div>`;

    const find = (selector) => dialog.querySelector(selector);
    const region = results.location || (!siege && hasTheme ? theme[0].toUpperCase() + theme.slice(1) : '');
    find('.abr-masthead').textContent = [siege ? 'Siege Dispatch' : 'Arena Record', region].filter(Boolean).join('  /  ');
    find('#abr-title').textContent = {
      WIN: siege ? 'Trail Secured' : 'Victory',
      LOSS: siege ? 'Driven Back' : 'Defeat',
      DRAW: 'Draw'
    }[results.outcome];
    find('.abr-encounter').textContent = results.encounter || (siege ? 'Wild Encounter' : 'Adventure Duel');

    const stats = find('.abr-stats');
    results.stats.forEach(([label, value]) => {
      if (value == null) return;
      const tile = document.createElement('div');
      const term = document.createElement('dt');
      const total = document.createElement('dd');
      term.textContent = label;
      total.textContent = Math.max(0, Number(value) || 0);
      tile.append(term, total);
      stats.append(tile);
    });
    stats.hidden = !stats.childElementCount;

    if (results.summary) {
      const summary = find('.abr-summary');
      summary.textContent = results.summary;
      summary.hidden = false;
    }

    // The card is useful without the bonding moment, so it opens at once and the moment joins when it loads.
    const shown = dialog;
    bondApi().then((offer) => {
      if (dialog === shown && offer.companion) setUpBond(find('.abr-bond'), offer);
    }).catch(() => {});

    find('.abr-continue').addEventListener('click', (event) => {
      event.currentTarget.disabled = true;
      results.onContinue();
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  function close() {
    if (!dialog) return;
    dialog.close();
    dialog.remove();
    dialog = null;
  }

  function snapshot() {
    if (!dialog?.open) return null;
    return {
      mode: dialog.dataset.mode,
      theme: dialog.dataset.theme,
      outcome: dialog.dataset.outcome,
      title: dialog.querySelector('#abr-title').textContent,
      stats: Array.from(dialog.querySelectorAll('.abr-stats > div'), (tile) => ({
        label: tile.querySelector('dt').textContent,
        value: Number(tile.querySelector('dd').textContent)
      })),
      companion: dialog.querySelector('#abr-bond-title').textContent,
      answer: dialog.querySelector('.abr-answers [aria-pressed="true"]')?.textContent.trim() || null,
      reaction: dialog.querySelector('.abr-bond').dataset.reaction || null,
      reply: dialog.querySelector('.abr-reply').textContent
    };
  }

  window.AdventureBattleResults = { show, close, snapshot };
})();
