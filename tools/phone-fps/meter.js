// Added to the page by serve.mjs only; the game does not contain it.
(() => {
  // The game may draw less often than the screen refreshes, so its own drawing is what counts.
  let drawn = false;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced']) { const draw = WebGL2RenderingContext.prototype[name]; WebGL2RenderingContext.prototype[name] = function (...a) { if (this.canvas.id === 'game') drawn = true; return draw.apply(this, a); }; }
  const SECONDS = 30, button = document.createElement('button'), box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;top:env(safe-area-inset-top,0);transform:translateX(-50%);z-index:99999;font:600 13px system-ui;text-align:center;color:#fff;touch-action:manipulation';
  button.style.cssText = 'margin-top:4px;padding:10px 16px;min-height:44px;border:0;border-radius:22px;background:#d8ff3e;color:#06122a;font:inherit';
  button.textContent = 'Đo FPS 30 giây'; box.append(button); document.body.append(box);
  const view = () => document.querySelector('[data-view]')?.dataset.view, playing = () => view() === 'play';
  const say = text => { button.textContent = text; };
  button.addEventListener('click', () => {
    if (!playing()) { say('Vào trận trước, rồi bấm lại'); setTimeout(() => say('Đo FPS 30 giây'), 2500); return; }
    button.disabled = true; drawn = false; const frames = []; let was = 0, sum = 0, left = SECONDS + 1;
    const tick = now => {
      // Time in the background or in a menu is no play; such a run counts for nothing.
      if (document.hidden || !playing()) { say('Bị ngắt, bấm đo lại'); button.disabled = false; return; }
      if (!drawn) return requestAnimationFrame(tick); drawn = false;
      if (was) { const ms = now - was; sum += ms; if (sum > 1000) frames.push(ms); } was = now;
      const rest = Math.ceil(SECONDS + 1 - sum / 1000); if (rest !== left) { left = rest; say(`Đang đo… còn ${rest} giây`); }
      if (sum < (SECONDS + 1) * 1000) return requestAnimationFrame(tick);
      const order = [...frames].sort((a, b) => a - b), at = share => +order[Math.floor((order.length - 1) * share)].toFixed(1), total = frames.reduce((a, b) => a + b, 0);
      const result = { seconds: +(total / 1000).toFixed(1), frames: frames.length, fps: +(frames.length * 1000 / total).toFixed(1), p50: at(.5), p95: at(.95), longest: at(1), over34: frames.filter(x => x > 34).length, screen: [innerWidth, innerHeight, devicePixelRatio], touch: navigator.maxTouchPoints, platform: navigator.platform, compressed: performance.getEntriesByType('resource').filter(e => e.name.endsWith('.ktx2')).length, version: document.querySelector('meta[name=app-version]')?.content };
      say(`${result.fps} FPS · p95 ${result.p95} ms · bấm để đo lại`); button.disabled = false;
      fetch('phone-fps', { method: 'POST', body: JSON.stringify(result) }).catch(() => say(`${result.fps} FPS · p95 ${result.p95} ms (chưa gửi được về máy tính)`));
    };
    requestAnimationFrame(tick);
  });
})();
