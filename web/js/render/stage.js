// The stage: the animated scene behind the table and the opponents sitting
// around it (2D view), plus an optional foreground layer. In 3D the table3d
// renderer draws the scene and characters itself and the stage only keeps
// running the animation clock for the HUD.

export function createStage(backCanvas, frontCanvas, deps) {
  const { scenes } = deps;
  let scene = null;
  let sceneId = null;
  let chars = []; // [{seat, character}]
  let seats = [];
  let toScreen = (x, y) => ({ x, y, s: 1 });
  let running = false;
  let showChars = true;
  let showScene = true;
  let t0 = performance.now();
  let last = t0;
  let cam = { x: 0, y: 0, zoom: 1 };
  let camTarget = { x: 0, y: 0 };
  let quality = 1;
  let slowFrames = 0;
  const ctxB = backCanvas.getContext('2d');
  const ctxF = frontCanvas?.getContext('2d');

  function size() {
    const MAX_PIXELS = 2560 * 1440; // 4K screens get an upscaled backdrop
    for (const c of [backCanvas, frontCanvas]) {
      if (!c) continue;
      const area = Math.max(1, c.clientWidth * c.clientHeight);
      const dpr = Math.min(Math.min(2, window.devicePixelRatio || 1), Math.sqrt(MAX_PIXELS / area)) * quality;
      const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    }
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // adaptive quality: lower the backing resolution on slow devices
    if (dt > 0.034) { if (++slowFrames > 90 && quality > 0.6) { quality -= 0.15; slowFrames = 0; } } else slowFrames = Math.max(0, slowFrames - 1);
    const t = (now - t0) / 1000;
    size();
    cam.x += (camTarget.x - cam.x) * Math.min(1, dt * 1.5);
    cam.y += (camTarget.y - cam.y) * Math.min(1, dt * 1.5);
    const W = backCanvas.width, H = backCanvas.height;
    const sx = W / Math.max(1, backCanvas.clientWidth);
    ctxB.setTransform(1, 0, 0, 1, 0, 0);
    if (showScene && scene) {
      try { scene.update(dt); scene.draw(ctxB, W, H, t, cam); } catch (e) { fallback(ctxB, W, H); console.error(e); showScene = false; }
    } else {
      ctxB.clearRect(0, 0, W, H);
      if (showScene) fallback(ctxB, W, H);
    }
    if (showChars) {
      // back to front: top seat first
      const list = chars.map((c) => ({ ...c, pos: seats.find((s) => s.seat === c.seat) })).filter((c) => c.pos && !c.pos.viewer)
        .sort((a, b) => a.pos.y - b.pos.y);
      for (const c of list) {
        const p = toScreen(c.pos.x, c.pos.y + 6);
        const h = 250 * p.s * sx;
        try {
          c.character.update(dt);
          ctxB.save();
          if (c.pos.out) ctxB.globalAlpha = 0.55;
          c.character.draw(ctxB, p.x * sx, p.y * sx, h, { pose: 'seated', t, highlight: c.pos.active, facing: c.pos.x < 700 ? 1 : c.pos.x > 900 ? -1 : 0 });
          ctxB.restore();
        } catch (e) { console.error(e); }
      }
    }
    if (ctxF) {
      ctxF.setTransform(1, 0, 0, 1, 0, 0);
      ctxF.clearRect(0, 0, frontCanvas.width, frontCanvas.height);
      if (showScene && scene?.drawFront) {
        try { scene.drawFront(ctxF, frontCanvas.width, frontCanvas.height, t, cam); } catch { /* optional layer */ }
      }
    }
  }

  function fallback(ctx, W, H) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b1d33');
    g.addColorStop(1, '#0d0a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  return {
    async setScene(id, opts = {}) {
      sceneId = id;
      if (!scenes?.createScene) { scene = null; return null; }
      try { scene = scenes.createScene(id, opts); } catch (e) { console.error(e); scene = null; }
      return scene;
    },
    get scene() { return scene; },
    get sceneId() { return sceneId; },
    setCharacters(list) { chars = list.filter((c) => c.character); },
    setSeats(s, mapper) { seats = s; if (mapper) toScreen = mapper; },
    setVisible({ scene: sc = true, characters = true } = {}) { showScene = sc; showChars = characters; },
    pan(x, y = 0) { camTarget = { x, y }; },
    start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); },
    stop() { running = false; },
  };
}
