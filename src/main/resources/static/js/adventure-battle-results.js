/* Adventure's post-battle dialog, shared by the Arena and Siege battle pages. */
(function () {
  'use strict';

  const elements = new Set([
    'fire', 'ice', 'wind', 'earth', 'water', 'electric', 'metal',
    'shadow', 'undead', 'psychic', 'poison', 'light'
  ]);
  const biomes = new Set([...elements, 'obsidian', 'aurora', 'relic', 'badlands']);

  const questions = {
    arena: {
      prompt: 'The next opponent looks tough. How should we open?',
      options: [
        ['Take the initiative.', '“Then let’s make the first move together.”'],
        ['Read their formation first.', '“I’ll watch their flank while you find an opening.”'],
        ['Stay close and cover each other.', '“Right beside you. That’s where I fight best.”']
      ]
    },
    siege: {
      prompt: 'We’ve got a quiet night on the trail. How do you spend it?',
      options: [
        ['Share a meal by the fire.', '“Save me a spot by the coals.”'],
        ['Take first watch.', '“I’ll keep you company till the stars go out.”'],
        ['Tell stories under the stars.', '“Tell me the one about our first scrape.”']
      ]
    }
  };

  let dialog;

  function paintPortrait(host, companion) {
    const sprites = window.SiegeSprites;
    const sheet = sprites?.forCard(companion.id);
    if (sheet) {
      const frame = document.createElement('span');
      frame.className = 'abr-sprite';
      frame.style.backgroundImage = 'url(' + sheet.dir + 'idle.webp)';
      frame.style.backgroundSize = (sheet.frames.idle * 100) + '% 100%';
      frame.style.aspectRatio = sheet.w + ' / ' + sheet.h;
      frame.style.height = Math.round(70 / sheet.fit) + '%';
      frame.style.bottom = (-sheet.base * 100) + '%';
      host.replaceChildren(frame);
    } else if (companion.artUrl) {
      const art = document.createElement('img');
      art.alt = '';
      art.src = sprites?.cutoutSrc(companion.artUrl, 160) || companion.artUrl;
      art.addEventListener('load', () => host.replaceChildren(art), { once: true });
    }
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
            <div class="abr-portrait" aria-hidden="true">✦</div>
            <div>
              <h2 id="abr-bond-title"></h2>
              <p class="abr-prompt"></p>
            </div>
          </div>
          <div class="abr-answers" role="group" aria-label="Choose a response"></div>
          <p class="abr-reply" role="status"></p>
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

    const companion = results.companion;
    if (companion?.name) {
      const question = questions[results.mode];
      find('.abr-bond').hidden = false;
      find('#abr-bond-title').textContent = 'Bond with ' + companion.name;
      find('.abr-prompt').textContent = question.prompt;
      paintPortrait(find('.abr-portrait'), companion);
      const answers = find('.abr-answers');
      const reply = find('.abr-reply');
      question.options.forEach(([label, response], index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        const letter = document.createElement('span');
        letter.setAttribute('aria-hidden', 'true');
        letter.textContent = String.fromCharCode(65 + index);
        button.append(letter, label);
        button.addEventListener('click', () => {
          answers.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          reply.textContent = response;
        });
        answers.append(button);
      });
    }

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
      answer: dialog.querySelector('.abr-answers [aria-pressed="true"]')?.textContent.slice(1) || null,
      reply: dialog.querySelector('.abr-reply').textContent
    };
  }

  window.AdventureBattleResults = { show, close, snapshot };
})();
