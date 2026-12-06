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
      super.load(host, run, follower, arrival);
      var hd = this.ensureWorld();
      this.setMode(hd);
      if (!hd) return;
      // Rebuild the scene when the area, the run or what stands in it changed (rivals cleared, quests, wilds).
      var sig = this.area.id + '|' + run.token + '|' + this.area.actors.map(function (a) { return [a.act, a.x, a.y, a.label].join(','); }).join(';');
      if (sig !== this.signature) {
        this.signature = sig;
        var cfg = { followerId: follower && follower.id, follower: follower };
        if (this.area.indoor) this.world3d.loadInterior(this.area, cfg); else this.world3d.loadArea(this.area, cfg);
        this.followerId = follower && follower.id;
        if (!prev || prev.id !== this.area.id || prevToken !== run.token || arrival) this.cameraReset = true;
      }
    }

    blocked(x, y) {
      if (!this.hd) return super.blocked(x, y);
      return this.world3d.isBlocked(x / TILE, y / TILE);
    }

    actorPosition(actor) {
      if (this.hd && actor.roam && this.world3d) {
        var hot = (this.world3d.npcHotspots || []).filter(function (n) { return n.cardId === actor.cardId; })[0];
        if (hot) return { x: hot.x * TILE, y: hot.z * TILE };
      }
      return super.actorPosition(actor);
    }

    markerId(actor) {
      if (actor.act === 'wild-foe' || actor.act === 'wild-ambush') {
        var hot = (this.world3d.npcHotspots || []).filter(function (n) { return n.cardId === actor.cardId; })[0];
        return hot && hot.id;
      }
      if (actor.act === 'room-keeper' || actor.act === 'leave-room') return 'a-' + actor.act + '-' + Math.round(actor.x) + '-' + Math.round(actor.y);
      if ((actor.act === 'knight' || actor.act === 'talk') && actor.person) return actor.person;
      return 'a-' + actor.act + '-' + Math.round(actor.x) + '-' + Math.round(actor.y);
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
      w.frame({
        x: p.x / TILE, z: p.y / TILE, dir: p.facing, walking: !!this.moving, frame: Math.floor(this.elapsed * 8) & 3,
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
