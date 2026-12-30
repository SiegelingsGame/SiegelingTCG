/* Dialogue box for the campaign map: name plate, typewriter text, numbered choice buttons (presentation only). */
(function () {
  'use strict';
  var D = window.CampaignDialogue;
  // Match the line's actual speaker, not the NPC who opened the conversation. Shared trees
  // (e.g. New Knight) and individual story lines can change speakers without changing tree.
  var PORTRAITS = new Map([
    ['squire bob', 'squire-bob'], ['ser bob', 'squire-bob'], ['bob', 'squire-bob'],
    ['tessa', 'tessa'], ['kellan', 'kellan'], ['milo', 'milo'], ['nia', 'nia'],
    ['lady pyla', 'pyla'], ['ser airek', 'ser-airek'], ['glacia', 'glacia'],
    ['tweeg', 'tweeg/portrait.webp'], ['raider', 'raider/portrait.webp']
  ]);
  var CHALLENGER_PORTRAITS = new Set([
    'orchard keeper', 'road courier', 'forge squire', 'gale squire', 'veteran duelist', 'hill shepherd',
    'ferry captain', 'retired ferryman', 'trail scout', 'lantern squire'
  ]);
  var NON_SPEAKER = /^(?:narration|narrator|scene|townsfolk|unknown|new knight|\?+)$/i;

  function portraitFor(speaker) {
    var key = speaker.toLowerCase();
    if (CHALLENGER_PORTRAITS.has(key)) return '/img/sprites/challengers/' + key.replace(/ /g, '-') + '/dialogue.webp';
    var id = PORTRAITS.get(key);
    if (!id) return '';
    return '/img/sprites/' + (id.indexOf('/') < 0 ? id + '/dialogue.webp' : id);
  }

  function Box(host, onAct) {
    this.onAct = onAct;
    this.el = document.createElement('div');
    this.el.className = 'cm-talk';
    this.el.hidden = true;
    this.el.innerHTML = '<div class="cm-talk-card" role="dialog" aria-live="polite">' +
      '<div class="cm-talk-plate"><b></b><small></small></div>' +
      '<button type="button" class="cm-talk-leave" aria-label="Walk away">✕</button>' +
      '<div class="cm-talk-line"><span class="cm-talk-portrait" aria-hidden="true" hidden>' +
      '<span class="cm-talk-portrait-glyph">❧</span><img alt="" decoding="async" hidden></span>' +
      '<p class="cm-talk-text"></p></div>' +
      '<div class="cm-talk-choices"></div><span class="cm-talk-more" aria-hidden="true">▼</span></div>';
    host.appendChild(this.el);
    this.nameEl = this.el.querySelector('b');
    this.roleEl = this.el.querySelector('small');
    this.textEl = this.el.querySelector('.cm-talk-text');
    this.plateEl = this.el.querySelector('.cm-talk-plate');
    this.portraitEl = this.el.querySelector('.cm-talk-portrait');
    this.portraitImg = this.portraitEl.querySelector('img');
    this.choicesEl = this.el.querySelector('.cm-talk-choices');
    var self = this;
    this.portraitImg.addEventListener('load', function () {
      if (self.portraitImg.getAttribute('src') && self.portraitImg.naturalWidth) self.portraitImg.hidden = false;
    });
    this.leaveEl = this.el.querySelector('.cm-talk-leave');
    // Walking away ends a talk: a push on the open map beside the card, or a direction key, like the stick itself.
    var from = null;
    this.el.addEventListener('pointerdown', function (ev) { from = ev.target === self.el ? [ev.clientX, ev.clientY] : null; });
    this.el.addEventListener('pointermove', function (ev) {
      if (from && ev.buttons && Math.hypot(ev.clientX - from[0], ev.clientY - from[1]) > 26) { from = null; self.leave(); }
    });
    this.el.addEventListener('click', function (ev) {
      if (ev.target.closest('.cm-talk-leave')) { self.leave(); return; }
      var btn = ev.target.closest('[data-pick]');
      if (btn) { self.pick(Number(btn.getAttribute('data-pick'))); return; }
      self.skip();
    });
    window.addEventListener('keydown', function (ev) {
      if (!self.session) return;
      if (/^[1-9]$/.test(ev.key)) { var v = D.view(self.session).choices[Number(ev.key) - 1]; if (v && self.done) self.pick(v.i); ev.preventDefault(); ev.stopPropagation(); }
      else if (ev.key === 'e' || ev.key === 'Enter' || ev.key === ' ') { self.skip(); ev.preventDefault(); ev.stopPropagation(); }
      else if (ev.key === 'Escape') { self.leave(); ev.stopPropagation(); }
      // Not a repeat: a key still held from walking up must not end the talk it began. The map hears the key too, and walks.
      else if (!ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey && /^(Arrow(Up|Down|Left|Right)|[wasd])$/i.test(ev.key)) self.leave();
    }, true);
  }

  /** `book`: what everybody remembers (campaign-dialogue.js). ctx.must marks a talk that cannot be walked out of. */
  Box.prototype.open = function (treeId, ctx, book) {
    this.session = D.start(treeId, ctx, book);
    this.leaveEl.hidden = !!this.session.ctx.must;
    this.el.hidden = false;
    this.show();
  };

  Box.prototype.showSpeaker = function (v) {
    var speaker = (v.speaker || '').trim();
    this.plateEl.hidden = !speaker;
    this.nameEl.textContent = speaker;
    this.roleEl.textContent = v.role || '';
    this.portraitEl.hidden = !speaker || NON_SPEAKER.test(speaker);
    var sprite = this.session.ctx.portraitSprite;
    var src = this.portraitEl.hidden ? '' : portraitFor(sprite ? sprite.replace(/-/g, ' ') : speaker);
    if (src === this.portraitImg.getAttribute('src')) return;
    // Clear the old face immediately while a new one loads. The neutral glyph remains on an error.
    this.portraitImg.hidden = true;
    if (src) {
      this.portraitImg.setAttribute('src', src);
      if (this.portraitImg.complete && this.portraitImg.naturalWidth) this.portraitImg.hidden = false;
    } else this.portraitImg.removeAttribute('src');
  };

  Box.prototype.show = function () {
    var v = D.view(this.session), self = this;
    this.view = v;
    this.showSpeaker(v);
    this.choicesEl.innerHTML = '';
    this.el.classList.remove('is-ready');
    this.done = false;
    this.textEl.textContent = '';
    this.full = v.text;
    this.pos = 0;
    clearInterval(this.timer);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { this.finish(); return; }
    this.timer = setInterval(function () {
      self.pos += 2;
      self.textEl.textContent = self.full.slice(0, self.pos);
      if (self.pos >= self.full.length) self.finish();
    }, 22);
  };

  Box.prototype.finish = function () {
    clearInterval(this.timer);
    this.textEl.textContent = this.full;
    this.done = true;
    this.el.classList.add('is-ready');
    this.choicesEl.innerHTML = this.view.choices.map(function (c, n) {
      return '<button type="button" data-pick="' + c.i + '"><i>' + (n + 1) + '</i>' + c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</button>';
    }).join('');
  };

  Box.prototype.skip = function () {
    if (!this.done) { this.finish(); return; }
    if (this.view.choices.length === 1) this.pick(this.view.choices[0].i);
  };

  Box.prototype.pick = function (i) {
    var res = D.choose(this.session, i);
    if (res && res.act) this.close(res.act);
    else this.show();
  };

  /** Bob goes: the talk stops where it is. True unless they will not let him. */
  Box.prototype.leave = function () {
    if (!this.session) return true;
    if (this.session.ctx.must) return false;
    if (!this.done) D.cutOff(this.session);
    this.close('leave');
    return true;
  };
  /** The place itself is gone: put the talk away without a word to anyone. */
  Box.prototype.drop = function () {
    clearInterval(this.timer);
    this.el.hidden = true;
    this.session = null;
  };

  Box.prototype.close = function (act) {
    clearInterval(this.timer);
    this.el.hidden = true;
    var s = this.session;
    this.session = null;
    this.onAct(act, s);
  };

  window.CampaignDialogueBox = Box;
})();
