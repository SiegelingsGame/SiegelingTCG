// Run against the repository's static root, e.g.:
// python -m http.server 8777 -d src/main/resources/static
// CAMPAIGN_TEST_URL=http://127.0.0.1:8777 node tests/campaign-building-cutaway-check.cjs
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8777';

async function check(browser, device, areaId) {
  const page = await browser.newPage({ ...devices[device], reducedMotion: 'reduce' });
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /shader|THREE/i.test(message.text())) errors.push(message.text());
    });
    // The fixture still runs its first frame. Subsequent frames are controlled so
    // the cutaway and reference draws use the exact same camera, lighting and pose.
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    await page.goto(origin + '/campaign-area-fixture.html?area=' + areaId);
    await page.waitForFunction(() => window.w3?.ready && w3.bobTex['down-idle'].image?.width, null, { polling: 100 });
    if (areaId === 'sanctuary') {
      await page.evaluate(() => w3.setFollower('cacty'));
      await page.waitForFunction(() => {
        const strips = w3.actors.follower?.strips;
        return Boolean(strips?.idle.tex.image?.width && strips?.walk.tex.image?.width);
      }, null, { polling: 100 });
    }
    const result = await page.evaluate((areaId) => {
      const world = window.w3;
      const house = world._popOnly.find(entry => entry.id === 'sanctuary-home0');
      const gate = world.buildings.find(entry => entry.id.includes('sanctuary-gate'));
      const structure = areaId === 'sanctuary' ? house : gate;
      if (!structure) throw new Error('Missing real campaign occluder for ' + areaId);

      const render = () => {
        // Render the same production scene with and without the aperture uniforms.
        world.renderer.setRenderTarget(world.rt);
        world.renderer.render(world.scene, world.camera);
        const pixels = new Uint8Array(world.rt.width * world.rt.height * 4);
        world.renderer.readRenderTargetPixels(world.rt, 0, 0, world.rt.width, world.rt.height, pixels);
        world.renderer.setRenderTarget(null);
        return pixels;
      };
      function compare(x, z, testFollower) {
        world.camPos = null;
        world.trail = [{ x: x - 1.2, z }, { x, z }];
        world.frame({ x, z, dir: 'down' });
        const cut = world._cutaway;
        const lens = cut.cutPlayer.value.clone(), followLens = cut.cutFollower.value.clone();
        const image = render();
        cut.cutPlayer.value.set(0, 0, 0, 0);
        cut.cutFollower.value.set(0, 0, 0, 0);
        const solids = render();
        cut.cutPlayer.value.copy(lens);
        cut.cutFollower.value.copy(followLens);
        world.actors.player.mesh.visible = false;
        const withoutBob = render();
        world.actors.player.mesh.visible = true;
        const f = world.actors.follower;
        if (testFollower && !f?.mesh.visible) return { loading: true };
        if (f) f.mesh.visible = false;
        const withoutFollower = f ? render() : image;
        if (f) f.mesh.visible = true;

        const width = world.rt.width, height = world.rt.height;
        function within(l, u, v) {
          const dx = Math.abs((u - l.x) * l.z), dy = Math.abs((v - l.y) * l.w);
          return l.z && dx * dx * dx * dx + dy * dy * dy * dy <= 1.03;
        }
        function diff(a, b, p) { return Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) > 22; }
        let changed = 0, spilled = 0, revealedBob = 0, revealedFollower = 0;
        for (let py = 0; py < height; py++) {
          for (let px = 0; px < width; px++) {
            const p = (py * width + px) * 4;
            if (!diff(image, solids, p)) continue;
            changed++;
            const u = (px + 0.5) / width, v = (py + 0.5) / height;
            if (!within(lens, u, v) && !within(followLens, u, v)) spilled++;
            if (diff(image, withoutBob, p)) revealedBob++;
            if (testFollower && diff(image, withoutFollower, p)) revealedFollower++;
          }
        }
        return { changed, spilled, revealedBob, revealedFollower, walkable: !world.isBlocked(x, z) };
      }
      const behind = compare(structure.cx, structure.z0 - 0.55, areaId === 'sanctuary');
      const inFront = compare(structure.cx, structure.z1 + 1.4, false);
      return { behind, inFront, house: structure.id, hasCollision: !house || world.isBlocked(house.cx, house.cz) };
    }, areaId);
    assert.deepEqual(errors, [], `${device} / ${areaId}: no page or shader errors`);
    assert.ok(result.hasCollision, 'the house still blocks walking');
    assert.ok(result.behind.walkable, 'Bob is standing on open ground behind the structure');
    assert.ok(result.behind.revealedBob > 30, 'real foreground geometry previously covered visible sprite pixels: ' + JSON.stringify(result));
    if (areaId === 'sanctuary') {
      assert.ok(result.behind.revealedFollower > 30, 'the follower gets its own reveal behind the roof: ' + JSON.stringify(result));
    }
    assert.equal(result.behind.spilled, 0, 'all changes stay inside the party aperture');
    assert.equal(result.inFront.revealedBob, 0, 'leaving the occlusion restores the solid building without losing Bob');
    if (areaId === 'wildlands') assert.equal(result.inFront.changed, 0, 'the gate remains fully solid when it is behind Bob');
    console.log(device, areaId, result);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
  });
  try {
    await check(browser, 'iPhone 13', 'sanctuary');
    await check(browser, 'iPhone SE', 'wildlands');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
