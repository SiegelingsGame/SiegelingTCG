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
  // These pay once and are announced with the reward (CampaignSpots.sights), not here.
  var NAMED = {};
  window.CampaignSpots.SIGHTS.forEach(function (s) { NAMED[s[3]] = true; });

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

    load(host, run, follower, arrival, options) {
      var prev = this.area, prevToken = this.token;
      this.skipTerrain = this.ensureWorld();
      super.load(host, run, follower, arrival, options);
      var hd = this.skipTerrain;
      this.setMode(hd);
      if (!hd) return;
      // Rebuild the scene when the area, the run or what stands in it changed (rivals cleared, quests, wilds).
      var sig = this.area.id + '|' + run.token + '|' + this.area.actors.map(function (a) { return [a.act, a.x, a.y, a.label, a.awake ? 1 : 0].join(','); }).join(';');
      if (sig !== this.signature) {
        this.signature = sig;
        var cfg = { followerId: follower && follower.id, follower: follower, fromIndoors: !!(prev && prev.indoor && !this.area.indoor) };
        if (this.area.cave) this.world3d.loadCave(this.area, cfg); else if (this.area.indoor) this.world3d.loadInterior(this.area, cfg); else this.world3d.loadArea(this.area, cfg);
        if (this.world3d.inkScene) this.world3d.inkScene();   // papercraft fold lines on every prop
        this.followerId = follower && follower.id;
        if (!prev || prev.id !== this.area.id || prevToken !== run.token || arrival) this.cameraReset = true;
        this.world3d.through = !!(prev && prev.id !== this.area.id && !prev.indoor && !this.area.indoor);   // in by a gate: the land greets him (campaign-world-weather.js)
      }
      if (arrival) this.freeBob();
    }

    blocked(x, y) {
      if (!this.hd) return super.blocked(x, y);
      var pad = this.padFor(this.area);
      x = (x + pad.l) / TILE; y = (y + pad.t) / TILE;
      return !this.world3d.rampAt(x, y) && this.world3d.isBlocked(x, y);
    }

    /** On a temple's steps every push goes up or down them, however they are turned, so the rails never catch Bob. */
    steer(dx, dy) {
      if (!this.hd || !this.world3d) return [dx, dy];
      var pad = this.padFor(this.area), at = this.world3d.rampAt((this.player.x + pad.l) / TILE, (this.player.y + pad.t) / TILE), r = at && at.ramp;
      if (!r) return [dx, dy];
      var along = dx * r.sin + dy * r.cos, size = Math.hypot(dx, dy);
      if (at.v > r.foot + 0.05 && (at.v > r.foot + 0.6 || along > -0.5 * size)) return [dx, dy];   // at the foot, only a push toward them starts the climb
      if (Math.abs(along) < 0.3 * size) return [0, 0];
      var v = Math.sign(along) * size * 0.72, u = -at.u * 1.2 * size;   // a climb is slower than the street, and drifts to the middle
      return [u * r.cos + v * r.sin, -u * r.sin + v * r.cos];
    }

    /** The way in at a temple's door: round to the foot of the steps, up them, and through. */
    doorPath(actor, out) {
      if (!this.hd || !this.world3d || !actor.landmark) return super.doorPath(actor, out);
      var door = this.doorFor(actor), r = door && door.ramp, w = this.world3d;
      if (!r) return null;
      var pad = this.padFor(this.area), px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE, way = [];
      function put(u, v) { var q = w.rampSpot(r, u, v); way.push([q[0] * TILE - pad.l, q[1] * TILE - pad.t]); }
      var dx = px - r.x, dz = pz - r.z, u = (dx * r.cos - dz * r.sin) / r.k - r.mid, v = (dx * r.sin + dz * r.cos) / r.k, on = Math.abs(u) < r.half + 0.05;
      if (v < r.foot && !on && !out) put(Math.sign(u) * 3, r.foot + 0.45);
      if (v > r.foot + 0.5 || !on || out) put(0, r.foot + 0.45);
      put(0, r.top + 0.02);
      return way;
    }

    /** The raider leaps at Bob with an alert bubble: from their own post when he walked into one, else out of nowhere. */
    showAmbusher(actor) {
      if (!this.hd || !this.world3d || !this.world3d.ambusher) return;
      var pad = this.padFor(this.area), post = actor && actor.act === 'cave-ambush';
      this.world3d.ambusher((this.player.x + pad.l) / TILE, (this.player.y + pad.t) / TILE - 1.9,
        post ? { x: (actor.x + pad.l) / TILE, z: (actor.y + pad.t) / TILE } : null);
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
      if (this.path) return;
      if (!this.active || !this.moving) { if (this.active) this.armDoors(); return; }
      var pad = this.padFor(this.area), px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE;
      var actors = this.area.actors || [];
      for (var i = 0; i < actors.length; i++) {
        var b = this.doorFor(actors[i]);
        if (!b) continue;
        var d = Math.hypot(Math.max(0, Math.abs(px - b.approachX) - (b.halfW || 0)), pz - b.approachZ);   // a city gate is wider than a door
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

    /** Every wall of a shop, camp or temple counts, and every side of a village fire, so Bob need not circle round to the front step to be offered it. */
    sideReach(actor, p) {
      if (actor.act === 'travel' || actor.act === 'exit') return super.sideReach(actor, p);
      if (!this.hd || !this.world3d || !(actor.portal || actor.doorway || actor.landmark || actor.act === 'village-rest') || actor.act === 'woods') return Infinity;
      var b = this.world3d.placeOf('a-' + actor.act + '-' + Math.round(actor.x + this.padFor(this.area).l) + '-' + Math.round(actor.y + this.padFor(this.area).t));
      if (!b) return Infinity;
      var pad = this.padFor(this.area), x = (p.x + pad.l) / TILE, z = (p.y + pad.t) / TILE;
      var door = actor.landmark && this.doorFor(actor), foot = door && door.ramp && this.world3d.rampSpot(door.ramp, 0, door.ramp.foot + 0.3);   // and the foot of a temple's steps, not only the door above them
      var atFoot = foot ? Math.hypot(x - foot[0], z - foot[1]) * TILE : Infinity;
      var d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
      return Math.min(atFoot, d < 1.1 ? 40 + d * 26 : Infinity);   // inside the 69 px anyone answers at, and behind someone Bob stands next to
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

    /** Say so, once, when Bob comes upon a named spot of the open country. */
    discover() {
      var w = this.world3d, pad = this.padFor(this.area), id = this.area.id;
      var px = (this.player.x + pad.l) / TILE, pz = (this.player.y + pad.t) / TILE;
      var found = (this.found = this.found || {})[id] || (this.found[id] = {});
      (w.pois || []).forEach((o) => {
        if (!found[o.name] && !NAMED[o.name] && Math.hypot(o.x - px, o.z - pz) < 4.2) { found[o.name] = true; this.setBanner('Discovered: ' + o.name); }
      });
    }

    /** Walking (and the camera settling after it) is drawn at the pace this device holds; a still scene needs far less. */
    pace() {
      var w = this.world3d;
      if (!this.hd || !w || !w.ready) return super.pace();
      return this.keys.size || this.pointer != null || w._camMoved ? w.quality.pace : 48;
    }

    tick(now) {
      if (this.hd && this.active && !document.hidden && this.world3d.ready) {
        this.world3d.quality.watch(now - (this.sawFrame || now), this.moving);
        this.sawFrame = now;
      }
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
      if (!this.area.indoor) this.discover();
      if (this.corner) this.corner.update();
      this.walkThroughDoors();
      w.armed = this.ambushArmed;   // raiders stand at a post only while it can spring
      w.frame({
        x: (p.x + pad.l) / TILE, z: (p.y + pad.t) / TILE, dir: p.facing, walking: !!this.moving, frame: Math.floor(this.elapsed * 8) & 3,
        enter: this.entering(), nearId: this.near ? this.markerId(this.near) : null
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
