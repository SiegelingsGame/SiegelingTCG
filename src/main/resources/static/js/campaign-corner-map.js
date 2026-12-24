/**
 * The corner map: a piece of Bob's local map (campaign-local-map-art.js) round where he stands, in both views and in caves.
 *
 * It asks the same model the same questions as the full page, so it can never show more than that page does. The place is
 * printed once, a piece a frame; walking then only copies a window of the print and sets Bob, whoever is close and the goal
 * on it. It draws when one of those has moved by a pixel, and at rest not at all (`paints` counts, for the browser check).
 *
 * A tap opens the page itself (campaign.js onMap). Rooms and hamlets are one screen and have no map.
 *
 * Godot: a TextureButton with an AtlasTexture region over the baked page, and three Sprite2D children.
 */
(function () {
  'use strict';
  var Art = window.CampaignLocalMapArt, Walked = window.CampaignWalked, Book = window.CampaignPaperMapArt;
  if (!Art || !Walked) return;
  var SIZE = 100, SCALE = { town: .13, city: .12, wild: .1, cave: .15 }, SEEN = 9 * Walked.TILE, LOOK_MS = 240;
  var WAY = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

  /** @param map the adventure map, 3D or flat: area, run, player, actorPosition(), standingNear() */
  function Corner(map) {
    var self = this;
    this.map = map; this.jobs = []; this.frame = 0; this.key = ''; this.near = []; this.looked = 0;
    this.el = document.createElement('button');
    this.el.type = 'button'; this.el.className = 'cm-hud-mini'; this.el.hidden = true;
    this.canvas = this.el.appendChild(document.createElement('canvas'));
    this.canvas.setAttribute('aria-hidden', 'true');
    this.g = this.canvas.getContext('2d');
    this.el.addEventListener('click', function (ev) { if (map.onMap) map.onMap(Object.assign(self.spot(), { byKey: ev.detail === 0 })); });
    map.root.appendChild(this.el);
  }
  Corner.prototype = {
    /** Called with every frame of the walk. Nearly always it finds nothing to do. */
    update: function () {
      var map = this.map, area = map.area, on = !!(map.run && Walked.mapped(area));
      if (this.el.hidden === on) { this.el.hidden = !on; map.root.classList.toggle('has-corner', on); }
      if (!on || document.documentElement.classList.contains('cm-no-minimap')) return;
      if (map.run !== this.run || area.id !== this.id || !map.hd !== this.flat) this.enter(area);
      if (this.jobs.length) { this.ask(); return; }
      if (!this.print) return;
      var p = map.player, x = p.x + this.M.pad.l, y = p.y + this.M.pad.t, now = performance.now(), s = this.print.V.s;
      if (this.stamp !== Walked.stamp()) { this.stamp = Walked.stamp(); this.M.spots = this.M.look(); this.print.lay(x - SEEN, y - SEEN, x + SEEN, y + SEEN); this.key = ''; }
      if (now - this.looked > LOOK_MS) { this.looked = now; this.near = map.standingNear(); }
      var key = [Math.round(x * s), Math.round(y * s), p.facing].concat(this.near.map(function (n) { return n.kind + Math.round(n.x * s / 2) + ',' + Math.round(n.y * s / 2); })).join('|');
      if (key !== this.key) { this.key = key; this.draw(x, y, p.facing); }
    },
    /** Another place, or a run that has changed: read it again. The print is kept if it would come out the same. */
    enter: function (area) {
      var map = this.map, M = Art.model(map.run, area.id, { flat: !map.hd, goal: map.goalIn && map.goalIn(area.id) }), sig;
      this.run = map.run; this.id = area.id; this.flat = !map.hd;
      if (!M) { this.jobs = []; this.print = null; return; }
      M.name = M.name || area.name;
      sig = [map.run.token, M.id, M.W, M.H, M.flat, M.owned, M.won, M.look(true).map(function (p) { return p.key + p.name + (p.state || '') + !!p.opened; })].join('|');
      this.key = ''; this.looked = 0;
      if (sig === this.sig && (this.print || this.jobs.length)) { this.M.goal = M.goal; return; }
      this.M = M; this.way = '';
      this.sig = sig;
      var old = this.next || null, self = this, next = this.next = Art.pocket(M, SCALE[M.kind], Math.min(window.devicePixelRatio || 1, 2));
      if (old && old !== this.print) old.free();
      if (this.print && this.of !== M.id) { this.print.free(); this.print = null; }
      this.of = M.id;
      this.jobs = next.jobs.concat(function () {
        self.stamp = Walked.stamp(); M.spots = M.look();
        next.lay(M.crop.x, M.crop.y, M.crop.x + M.crop.w, M.crop.y + M.crop.h);
        if (self.print && self.print !== next) self.print.free();
        self.print = next; self.key = '';
      });
      this.say();
    },
    ask: function () { var self = this; if (!this.frame) this.frame = requestAnimationFrame(function () { self.frame = 0; var f = self.jobs.shift(); if (f) f(); if (self.jobs.length) self.ask(); else self.update(); }); },
    draw: function (x, y, facing) {
      var g = this.g, V = this.print.V, d = V.dpr, M = this.M, px = Math.round(SIZE * d), bx = x * V.s + V.ox, by = y * V.s + V.oy, ox = slide(bx, V.w), oy = slide(by, V.h), self = this, at;
      if (this.canvas.width !== px) this.canvas.width = this.canvas.height = px;
      ox = Math.round(ox * d) / d; oy = Math.round(oy * d) / d;
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (V.w < SIZE || V.h < SIZE) { g.fillStyle = g.createPattern(this.print.stock, 'repeat'); g.fillRect(0, 0, px, px); }
      g.drawImage(this.print.page, Math.round(-ox * d), Math.round(-oy * d));
      g.setTransform(d, 0, 0, d, 0, 0);
      this.near.forEach(function (n) { Art.put(g, self.print.figure(n.kind), { x: (n.x + M.pad.l) * V.s + V.ox - ox, y: (n.y + M.pad.t) * V.s + V.oy - oy }, d, 1, 1, 0); });
      at = { bob: { x: x, y: y, facing: facing } };
      this.at = [bx - ox, by - oy];
      this.point(M.goal && [M.goal.x * V.s + V.ox - ox, M.goal.y * V.s + V.oy - oy], d);
      Art.bob(g, at, { s: V.s, ox: V.ox - ox, oy: V.oy - oy, dpr: d }, null, 0, 7.5);
      api.paints++;
    },
    /** The goal: its flag where it stands, or the same flag on a disc at the edge of the paper on its side. */
    point: function (q, d) {
      var g = this.g, way = '', a, k, b = this.at, m = 11;
      if (q) {
        a = Math.atan2(q[1] - b[1], q[0] - b[0]);
        if (Math.hypot(q[0] - b[0], q[1] - b[1]) > 9) way = WAY[Math.round(a / Math.PI * 4 + 8) % 8]; else way = 'here';
        this.edge = !(q[0] > 4 && q[0] < SIZE - 8 && q[1] > 20 && q[1] < SIZE - 3);
        if (!this.edge) Art.pennant(g, q[0] + (Math.hypot(q[0] - b[0], q[1] - b[1]) < 13 ? 13 : 0), q[1], .92, d);
        else {
          k = Math.min(Math.abs(((Math.cos(a) > 0 ? SIZE - m : m) - b[0]) / (Math.cos(a) || 1e-6)), Math.abs(((Math.sin(a) > 0 ? SIZE - m : m) - b[1]) / (Math.sin(a) || 1e-6)));
          var x = b[0] + Math.cos(a) * k, y = b[1] + Math.sin(a) * k;
          // The gold flag itself, on a dark disc: a blade is the way Bob faces, and nothing else is one.
          [[10, Book.CARD], [8.6, Book.INK]].forEach(function (q) { g.beginPath(); g.arc(x, y, q[0], 0, Math.PI * 2); g.fillStyle = q[1]; g.fill(); });
          g.beginPath(); g.moveTo(x - 3, y + 5.4); g.lineTo(x - 3, y - 5.6); g.strokeStyle = Book.CARD; g.lineWidth = 1.8; g.lineCap = 'round'; g.stroke();
          g.beginPath(); g.moveTo(x - 2.6, y - 5.8); g.lineTo(x + 6, y - 2.6); g.lineTo(x - 2.6, y + .8); g.closePath(); g.fillStyle = '#ffcf3e'; g.fill();
        }
      }
      if (way !== this.way) { this.way = way; this.say(); }
    },
    say: function () { this.el.setAttribute('aria-label', 'Map of ' + (this.M.name || 'this place') + '. Open the local map.' + (!this.way ? '' : this.way === 'here' ? ' The gold flag is here.' : ' Your next goal lies to the ' + this.way + '.')); },
    /** For the page that grows out of it: where Bob stands on it in client px, and its scale. */
    spot: function () { var r = this.canvas.getBoundingClientRect(), a = this.at || [SIZE / 2, SIZE / 2]; return { x: r.left + a[0], y: r.top + a[1], art: { canvas: this.canvas, w: this.canvas.width, h: this.canvas.height, ax: a[0] * this.canvas.width / SIZE, ay: a[1] * this.canvas.height / SIZE }, dpr: this.canvas.width / SIZE, s: this.print ? this.print.V.s : SCALE.town }; }
  };
  /** Bob in the middle, until the paper would end inside the window. */
  function slide(at, whole) { return whole < SIZE ? (whole - SIZE) / 2 : Math.max(0, Math.min(whole - SIZE, at - SIZE / 2)); }

  var api = window.CampaignCornerMap = { mount: function (map) { return new Corner(map); }, paints: 0 };
})();
