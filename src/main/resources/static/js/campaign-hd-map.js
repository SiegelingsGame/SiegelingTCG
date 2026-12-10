/**
 * HD-2D campaign map: CampaignAdventureMap drawn by the AnimeVs+-style three.js world (campaign-world3d.js).
 * It subclasses the 2D map, so movement input, prompts, interaction, wild ambushes and the HUD keep working
 * unchanged; only collision and painting move into the 3D scene. The area data (describeArea) is shared, in map
 * pixels, and one tile is TILE pixels. Rooms are built by loadInterior; devices without WebGL keep the 2D map, and
 * ?hd=0 or localStorage sgHd=0 turns the 3D view off.
 */
(function () {
  'use strict';
  var Base = window.CampaignAdventureMap, W3 = window.CampaignWorld3D;
  if (!Base || !W3 || !W3.supported || !W3.supported()) return;
  try { if (/[?&]hd=0/.test(location.search) || localStorage.getItem('sgHd') === '0') return; } catch (e) { /* storage blocked: stay on */ }

  var TILE = 40;

  class HdMap extends Base {
    constructor(onInteract, onPrompt) {
      super(onInteract, onPrompt);
      this.speed = 150; // px/s: 3.75 tiles/s reads right under the 3D camera (the flat map walks 215)
      this.hd = false;
      this.glHost = document.createElement('div');
      this.glHost.className = 'cm-ow-gl cm-hd-gl';
      this.root.insertBefore(this.glHost, this.root.firstChild); // under the labels, HUD and stick
      this.world3d = null;
      this.signature = '';
    }

    /** Outskirts padding (map px) the 3D world adds around this area; the player may walk out into it. */
    padFor(area) {
      if (!area || area.indoor || !W3.exploreFor) return { l: 0, t: 0, r: 0, b: 0 };
      this.padCache = this.padCache || {};
      return this.padCache[area.id] || (this.padCache[area.id] = W3.exploreFor(area).pad);
    }

    walkBounds(area) {
      if (!this.hd && this.world3d) return super.walkBounds(area);
      var pad = this.padFor(area);
      return { x0: 26 - pad.l, y0: 26 - pad.t, x1: area.width + pad.r - 26, y1: area.height + pad.b - 26 };
    }

    ensureWorld() {
      if (!this.world3d) this.world3d = new W3({ host: this.glHost });
      return !!this.world3d.ready;
    }

    setMode(hd) {
      this.hd = hd;
      this.glHost.style.display = hd ? '' : 'none';
      this.canvas.style.display = hd ? 'none' : '';
      this.labelLayer.style.display = hd ? 'none' : '';
      this.root.classList.toggle('is-hd', hd);
    }

    load(host, run, follower, arrival) {
      var prev = this.area, prevToken = this.token;
      this.skipTerrain = this.ensureWorld();
      super.load(host, run, follower, arrival);
      var hd = this.skipTerrain;
      this.setMode(hd);
      if (!hd) return;
      // Rebuild the scene when the area, the run or what stands in it changed (rivals cleared, quests, wilds).
      var sig = this.area.id + '|' + run.token + '|' + this.area.actors.map(function (a) { return [a.act, a.x, a.y, a.label].join(','); }).join(';');
      if (sig !== this.signature) {
        this.signature = sig;
        var cfg = { followerId: follower && follower.id, follower: follower, fromIndoors: !!(prev && prev.indoor && !this.area.indoor) };
        if (this.area.cave) this.world3d.loadCave(this.area, cfg); else if (this.area.indoor) this.world3d.loadInterior(this.area, cfg); else this.world3d.loadArea(this.area, cfg);
        if (this.world3d.inkScene) this.world3d.inkScene();   // papercraft fold lines on every prop
        if (this.world3d.optimizeScene) this.world3d.optimizeScene();   // cullable scatter chunks, merged static outlines
        this.followerId = follower && follower.id;
        if (!prev || prev.id !== this.area.id || prevToken !== run.token || arrival) this.cameraReset = true;
      }
    }

    blocked(x, y) {
      if (!this.hd) return super.blocked(x, y);
      var pad = this.padFor(this.area);
      return this.world3d.isBlocked((x + pad.l) / TILE, (y + pad.t) / TILE);
    }

    /** A trainer pops out of the dark ahead of the player (cave ambush): a red-tinted Bob with an alert bubble. */
    showAmbusher() {
      if (!this.hd || !this.world3d || !this.world3d.ambusher) return;
      var pad = this.padFor(this.area);
      this.world3d.ambusher((this.player.x + pad.l) / TILE, (this.player.y + pad.t) / TILE - 1.9);
    }

    /** The ambushing raider leaves again (the talk ended without a fight, or the fight could not start). */
    hideAmbusher() {
      if (this.world3d && this.world3d.clearAmbusher) this.world3d.clearAmbusher();
    }

    /** The 3D door (or city gate) standing in for a doorway actor, so the prompt and walk-in sit at the door itself. */
    doorFor(actor) {
      if (!this.hd || !this.world3d) return null;
      // The 3D scene pads the map with outskirts, so its door ids carry the padded coordinates.
      var pad = this.padFor(this.area), id = 'a-' + actor.act + '-' + Math.round(actor.x + pad.l) + '-' + Math.round(actor.y + pad.t);
      return (this.world3d.buildings || []).filter(function (b) { return b.walkIn && (b.id === id || b.id === actor.id); })[0] || null;
    }

    /** Doors are walked through rather than pressed. One arms only after Bob has stepped clear of it, so arriving at
     *  (or coming back out of) a door never bounces him straight back in. */
    walkThroughDoors() {
      if (!this.active || !this.moving) { if (this.active) this.armDoors(); return; }
      var pad = this.padFor(this.area), px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE;
      var actors = this.area.actors || [];
      for (var i = 0; i < actors.length; i++) {
        var b = this.doorFor(actors[i]);
        if (!b) continue;
        var d = Math.hypot(px - b.approachX, pz - b.approachZ);
        if (d > 1.0) b.armed = true;
        else if (d < 0.45 && b.armed && !b.disabled) { b.armed = false; this.onInteract(actors[i].act, actors[i]); return; }
      }
    }

    armDoors() {
      var pad = this.padFor(this.area), px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE;
      (this.world3d.buildings || []).forEach(function (b) { if (b.walkIn && Math.hypot(px - b.approachX, pz - b.approachZ) > 1.0) b.armed = true; });
    }

    actorPosition(actor) {
      var door = this.doorFor(actor);
      if (door) { var dp = this.padFor(this.area); return { x: door.approachX * TILE - dp.l, y: door.approachZ * TILE - dp.t }; }
      if (this.hd && (actor.act === 'villager' || actor.act === 'challenger') && this.world3d) {
        var vn = (this.world3d.npcs || []).filter(function (n) { return n.knightId === actor.person; })[0];
        if (vn) { var vp = this.padFor(this.area); return { x: vn.x * TILE - vp.l, y: vn.z * TILE - vp.t }; }
      }
      if (this.hd && actor.roam && this.world3d) {
        var hot = (this.world3d.npcHotspots || []).filter(function (n) { return n.cardId === actor.cardId; })[0];
        var pad = this.padFor(this.area);
        if (hot) return { x: hot.x * TILE - pad.l, y: hot.z * TILE - pad.t };
      }
      return super.actorPosition(actor);
    }

    markerId(actor) {
      if (actor.act === 'wild-foe' || actor.act === 'wild-ambush') {
        var hot = (this.world3d.npcHotspots || []).filter(function (n) { return n.cardId === actor.cardId; })[0];
        return hot && hot.id;
      }
      if (actor.act === 'challenger') return 'npc-' + actor.person;
      if (actor.act === 'room-keeper' || actor.act === 'leave-room') return 'a-' + actor.act + '-' + Math.round(actor.x) + '-' + Math.round(actor.y);
      if ((actor.act === 'knight' || actor.act === 'talk' || actor.act === 'city-knight' || actor.act === 'road-rival' ||
        actor.act === 'spar-rival' || actor.act === 'knighted') && actor.person && actor.person !== 'squire-bob') return actor.person;
      return 'a-' + actor.act + '-' + Math.round(actor.x) + '-' + Math.round(actor.y);
    }

    /** Corner minimap: terrain and buildings from the 3D tile grid, fog of war that clears as you walk, landmarks once found. */
    ensureMini() {
      if (this.mini) return;
      this.mini = document.createElement('canvas');
      this.mini.className = 'cm-hud-mini';
      this.mini.setAttribute('aria-label', 'Minimap (tap to enlarge)');
      this.mini.addEventListener('click', () => this.mini.classList.toggle('is-big'));
      this.root.appendChild(this.mini);
      this.seen = {};
      this.found = {};
    }

    buildMini() {
      var w = this.world3d, W = w.mapW, H = w.mapH, K = 3, self = this;
      var base = document.createElement('canvas'), lit;
      base.width = W * K; base.height = H * K;
      var g = base.getContext('2d'), col = { plaza: '#e6cf98', road: '#c99b62', sand: '#d9c08a', grass: '#7fae4b', water: '#4aa6d0' };
      for (var z = 0; z < H; z++) for (var x = 0; x < W; x++) {
        g.fillStyle = w.solid[z * W + x] && w.kinds[z * W + x] !== 'water' ? '#7a6a5a' : col[w.kinds[z * W + x]] || '#7fae4b';
        g.fillRect(x * K, z * K, K, K);
      }
      (w.buildings || []).forEach(function (b) { g.fillStyle = '#6b4a3a'; g.fillRect(b.x0 * K, b.z0 * K, (b.x1 - b.x0) * K, (b.z1 - b.z0) * K); });
      var id = this.area.id;
      this.miniBase = base;
      if (!this.seen[id] || this.seen[id].width !== base.width) { var r = document.createElement('canvas'); r.width = base.width; r.height = base.height; this.seen[id] = r; }
      this.mini.width = base.width; this.mini.height = base.height;
      this.miniKey = null;
    }

    paintMini() {
      var w = this.world3d, K = 3, pad = this.padFor(this.area), id = this.area.id;
      if (!this.miniBase) return;
      var px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE;
      var seen = this.seen[id], sg = seen.getContext('2d');
      var key = Math.floor(px) + ',' + Math.floor(pz) + ',' + (this.near ? 1 : 0);
      if (key === this.miniKey) return;
      this.miniKey = key;
      sg.fillStyle = '#fff';
      sg.beginPath(); sg.arc(px * K, pz * K, 7 * K, 0, 6.3); sg.fill();
      var g = this.mini.getContext('2d'), W = this.mini.width, H = this.mini.height;
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#1b2a2d'; g.fillRect(0, 0, W, H);
      var tmp = this.miniTmp || (this.miniTmp = document.createElement('canvas'));
      tmp.width = W; tmp.height = H;
      var t = tmp.getContext('2d');
      t.drawImage(this.miniBase, 0, 0);
      t.globalCompositeOperation = 'destination-in';
      t.drawImage(seen, 0, 0);
      g.drawImage(tmp, 0, 0);
      // landmarks once found, actors you have seen
      var found = this.found[id] || {};
      (w.pois || []).forEach(function (o) { if (found[o.name]) { g.fillStyle = '#fff'; g.strokeStyle = '#1b2a2d'; g.lineWidth = 1; g.beginPath(); g.moveTo(o.x * K, o.z * K - 4); g.lineTo(o.x * K + 3.5, o.z * K); g.lineTo(o.x * K, o.z * K + 4); g.lineTo(o.x * K - 3.5, o.z * K); g.closePath(); g.fill(); g.stroke(); } });
      (this.area.actors || []).forEach((a) => {
        if (a.act === 'wild-foe' || a.act === 'wild-ambush') return;
        var ax = (a.x + pad.l) / TILE, az = (a.y + pad.t) / TILE;
        if (Math.hypot(ax - px, az - pz) > 7) return;
        g.fillStyle = a.portal || a.doorway ? '#ffd56a' : '#ff6a6a';
        g.beginPath(); g.arc(ax * K, az * K, 2.2, 0, 6.3); g.fill();
      });
      g.fillStyle = '#fff3ae'; g.strokeStyle = '#1b2a2d'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(px * K, pz * K, 3.4, 0, 6.3); g.fill(); g.stroke();
    }

    discover() {
      var w = this.world3d, pad = this.padFor(this.area), id = this.area.id;
      var px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE;
      var found = this.found[id] || (this.found[id] = {});
      (w.pois || []).forEach((o) => {
        if (!found[o.name] && Math.hypot(o.x - px, o.z - pz) < 4.2) { found[o.name] = true; this.setBanner('Discovered: ' + o.name); this.miniKey = null; }
      });
    }

    tick(now) {
      super.tick(now);
      if (this.hd && this.active && !document.hidden) this.invalidate(); // lights, motes, roamers and NPCs animate
    }

    paint() {
      if (!this.hd) return super.paint();
      var w = this.world3d, p = this.player;
      w.resize();
      if (this.follower && (this.follower.id || null) !== (this.followerId || null)) {
        this.followerId = this.follower.id;
        w.setFollower(this.follower.id, this.follower);
      }
      var pad = this.padFor(this.area);
      if (!this.area.indoor) { this.ensureMini(); if (this.miniSig !== this.signature) { this.miniSig = this.signature; this.buildMini(); } this.mini.hidden = false; this.discover(); this.paintMini(); }
      else if (this.mini) this.mini.hidden = true;
      this.walkThroughDoors();
      w.frame({
        x: (p.x + pad.l) / TILE, z: (p.y + pad.t) / TILE, dir: p.facing, walking: !!this.moving, frame: Math.floor(this.elapsed * 8) & 3,
        nearId: this.near ? this.markerId(this.near) : null
      });
    }

    snapshot() {
      var s = super.snapshot();
      s.projection = this.hd ? 'HD-2D three.js' : s.projection;
      return s;
    }
  }

  window.CampaignAdventureMap2D = Base;
  window.CampaignAdventureMap = HdMap;
})();
