/* Dialogue box for the campaign map: name plate, typewriter text, numbered choice buttons (presentation only). */
(function () {
  'use strict';
  var D = window.CampaignDialogue;

  function Box(host, onAct) {
    this.onAct = onAct;
    this.el = document.createElement('div');
    this.el.className = 'cm-talk';
    this.el.hidden = true;
    this.el.innerHTML = '<div class="cm-talk-card" role="dialog" aria-live="polite">' +
      '<div class="cm-talk-plate"><b></b><small></small></div><p class="cm-talk-text"></p>' +
      '<div class="cm-talk-choices"></div><span class="cm-talk-more" aria-hidden="true">▼</span></div>';
    host.appendChild(this.el);
    this.nameEl = this.el.querySelector('b');
    this.roleEl = this.el.querySelector('small');
    this.textEl = this.el.querySelector('.cm-talk-text');
    this.choicesEl = this.el.querySelector('.cm-talk-choices');
    var self = this;
    this.el.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-pick]');
      if (btn) { self.pick(Number(btn.getAttribute('data-pick'))); return; }
      self.skip();
    });
    window.addEventListener('keydown', function (ev) {
      if (!self.session) return;
      if (/^[1-9]$/.test(ev.key)) { var v = D.view(self.session).choices[Number(ev.key) - 1]; if (v && self.done) self.pick(v.i); ev.preventDefault(); ev.stopPropagation(); }
      else if (ev.key === 'e' || ev.key === 'Enter' || ev.key === ' ') { self.skip(); ev.preventDefault(); ev.stopPropagation(); }
      else if (ev.key === 'Escape') { self.close('end'); ev.stopPropagation(); }
    }, true);
  }

  Box.prototype.open = function (treeId, ctx) {
    this.session = D.start(treeId, ctx);
    this.el.hidden = false;
    this.show();
  };

  Box.prototype.show = function () {
    var v = D.view(this.session), self = this;
    this.view = v;
    this.nameEl.textContent = v.speaker;
    this.roleEl.textContent = v.role || '';
    this.choicesEl.innerHTML = '';
    this.el.classList.remove('is-ready');
    this.done = false;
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

  Box.prototype.close = function (act) {
    clearInterval(this.timer);
    this.el.hidden = true;
    var s = this.session;
    this.session = null;
    this.onAct(act, s);
  };

  window.CampaignDialogueBox = Box;
})();
