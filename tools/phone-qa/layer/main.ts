import './layer.css';
import { CASES, label, type CaseRule, type Facts, type Verdict } from '../judge';
import { PLAY_CASES, type PlayCase } from './cases';
import { pcSide, phoneDuel } from './duel';
import { BUILD, Kit, note, savedPair, Stopped, wait } from './kit';
import { minutesLeft, nextMeasure, steps } from './measure';

/** Cases whose numbers come from the unattended run. */
const MEASURED = ['C03-01', 'C03-02', 'G01-04'];
const DUEL: PlayCase = { id: 'D08-01', how: 'Mười trận online với máy tính. Máy tính tự chơi phần của nó.', run: phoneDuel };
const PLAYS: readonly PlayCase[] = [...PLAY_CASES, DUEL];
const rule = (id: string): CaseRule => CASES.find(c => c.id === id)!;

/** What this device says about itself. */
async function facts(kit: Kit): Promise<Facts> {
  const gl = kit.game.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), { userAgent: ua } = navigator;
  let more: any = {}; try { more = await (navigator as any).userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); } catch { /* Only Chrome on a secure address answers. */ }
  let battery = ''; try { const b = await (navigator as any).getBattery(); battery = `${Math.round(b.level * 100)}%${b.charging ? ', đang sạc' : ''}`; } catch { /* iPhone does not tell. */ }
  const brand = more.fullVersionList?.find((b: any) => /chrome|edge/i.test(b.brand)), chrome = /(Edg|Chrome|CriOS)\/([\d.]+)/.exec(ua), safari = /Version\/([\d.]+)/.exec(ua), ios = /iPhone OS ([\d_]+)/.exec(ua), android = /Android ([\d.]+)/.exec(ua);
  return { ua, platform: navigator.platform, touchPoints: navigator.maxTouchPoints, webdriver: navigator.webdriver, gpu: String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
    screen: [Math.max(screen.width, screen.height), Math.min(screen.width, screen.height)], dpr: devicePixelRatio, secure: isSecureContext, standalone: (navigator as any).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement,
    model: more.model || undefined, os: more.platformVersion ? `Android ${more.platformVersion}` : ios ? `iOS ${ios[1].replaceAll('_', '.')}` : android ? `Android ${android[1]}` : undefined,
    browser: brand ? `${brand.brand} ${brand.version}` : chrome ? `${chrome[1] === 'Edg' ? 'Edge' : 'Chrome'} ${chrome[2]}` : safari ? `Safari ${safari[1]}` : undefined, battery: battery || undefined };
}
/** The few things a page cannot read by itself. Asked once per phone. */
async function deviceForm(kit: Kit): Promise<void> {
  const f = kit.run.facts; if (f.heat && f.model && f.os && f.browser) return;
  const body = document.createElement('div'); body.className = 'pq-form';
  const field = (title: string, value = '', hint = '') => { const l = document.createElement('label'), i = document.createElement('input'); l.textContent = title; i.value = value; i.placeholder = hint; i.maxLength = 60; l.append(i); body.append(l); return i; };
  const model = field('Đời máy', f.model, 'ví dụ: iPhone 13, Galaxy A54'), os = field('Hệ điều hành', f.os, 'ví dụ: iOS 26.1'), browser = field('Trình duyệt', f.browser, 'ví dụ: Safari 26.1');
  const l = document.createElement('label'), heat = document.createElement('select'); l.textContent = 'Máy lúc này'; heat.append(...['nguội', 'hơi ấm', 'nóng'].map(t => new Option(t, t))); l.append(heat); body.append(l);
  do await kit.card({ title: 'Điện thoại này', text: 'Xem lại giúp. Phiên bản đầy đủ nằm trong Cài đặt của máy.', body, buttons: { ok: 'Lưu' } }); while (![model, os, browser].every(i => i.value.trim()));
  Object.assign(f, { model: model.value.trim(), os: os.value.trim(), browser: browser.value.trim(), heat: heat.value }); kit.save();
}

/** `skip`: another real phone has closed this one, and one is enough. */
const skip = (kit: Kit, id: string) => kit.hello.elsewhere.includes(id) && kit.verdict(id).state !== 'pass';
const words = (kit: Kit, v: Verdict) => label(v.state, kit.hello.real);
/** Forget what the hands-on part of a case recorded; what the unattended run measured stays. */
function clear(kit: Kit, id: string): void { const entry = kit.entry(id); if (id === 'C03-02') delete entry.data.presets; else entry.data = {}; delete entry.gaveUp; note.set('driver', null); kit.touch(id); }
async function runCase(kit: Kit, play: PlayCase, resumed: boolean): Promise<void> {
  const { id, how } = play, { title } = rule(id); let start = resumed;
  for (;;) {
    if (!start && await kit.card({ title, text: how, note: `Ca ${id}`, buttons: { go: 'Bắt đầu', later: 'Để sau' } }) === 'later') break;
    start = false; note.set('case', id); kit.begin(); const entry = kit.entry(id), before = kit.verdict(id); let problem = '';
    // An earlier failure stays in the report next to the new result.
    if (before.state === 'fail') { (entry.past ??= []).push(before.why.join('; ')); clear(kit, id); }
    try { await play.run(kit, entry.data); } catch (error) {
      if (error instanceof Stopped) { if (error.how === 'later') break; if (error.how === 'give-up') entry.gaveUp = 'bấm "Không làm được"'; if (error.how === 'again') { clear(kit, id); start = true; leaveCourt(kit); continue; } }
      else problem = String((error as Error)?.message ?? error);
    }
    kit.begin(); kit.touch(id); leaveCourt(kit); const v = kit.verdict(id), measured = MEASURED.includes(id) && v.state === 'open' && !problem;
    if (measured) { await kit.card({ title: 'Xong phần nhìn', text: 'Phần đo 10 phút của ca này chạy cùng lượt đo tự động.', buttons: { next: 'Tiếp' } }); break; }
    const key = await kit.card({ title: `${words(kit, v)} · ${title}`, text: problem ? [`Lỗi: ${problem}`, ...v.why] : v.why, tone: v.state, note: `Ca ${id}`, buttons: (v.state === 'pass' ? { next: 'Ca tiếp theo' } : { again: 'Làm lại', next: 'Bỏ qua' }) as Record<string, string> });
    if (key === 'next') break;
    if (v.state !== 'fail') { (entry.past ??= []).push(problem || v.why.join('; ')); clear(kit, id); }
    start = true;
  }
  note.set('case', null); kit.begin(); leaveCourt(kit);
}
function leaveCourt(kit: Kit): void { kit.game.autopilot = false; if (kit.game.online.match) return; kit.lobby(); }

/** The checklist: every case with its state, the next one first. */
async function checklist(kit: Kit): Promise<never> {
  for (;;) {
    const open = PLAYS.filter(p => !(p.id === 'D08-01' && !kit.hello.online) && !skip(kit, p.id) && kit.verdict(p.id).state !== 'pass' && !(p.id === 'C03-02' && Object.keys(kit.entry('C03-02').data.presets ?? {}).length === 3)), measure = steps(kit).length > 0;
    const next = open.find(p => p.id !== 'D08-01') ?? (measure ? 'measure' : open[0]), list = document.createElement('ol'); list.className = 'pq-list'; let chosen: PlayCase | 'measure' | null = null;
    const go = (what: PlayCase | 'measure') => { chosen = what; document.querySelector<HTMLButtonElement>('.pq-card [data-key=next]')?.click(); };
    const row = (name: string, id: string, state: string, tone: string, what: PlayCase | 'measure') => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.textContent = name; b.dataset.case = id; s.textContent = state; s.dataset.tone = tone; b.append(s); b.onclick = () => go(what); li.append(b); list.append(li); };
    for (const p of PLAYS) { const v = kit.verdict(p.id); row(`${p.id} · ${rule(p.id).title}`, p.id, skip(kit, p.id) ? 'máy khác đã đạt' : p.id === 'D08-01' && !kit.hello.online ? 'cần --online' : words(kit, v), v.state, p); }
    const done = ['C03-01', 'G01-04'].every(id => kit.verdict(id).state === 'pass');
    row(`Đo tự động (C03-01, C03-02, G01-04)`, 'measure', measure ? `còn ${minutesLeft(kit)} phút` : done ? words(kit, kit.verdict('C03-01')) : 'xem lại', done ? 'pass' : 'open', 'measure');
    const waiting = !await kit.flush() ? 'Chưa gửi được kết quả về máy tính. Kết quả vẫn nằm trong điện thoại.' : '';
    await kit.card({ title: 'Kiểm thử Jerry Badminton', text: [`${kit.run.facts.model ?? ''} · ${next ? `còn ${open.length} ca chơi tay` : 'đã làm hết mọi ca'}`, waiting].filter(Boolean), body: list, note: kit.hello.fast ? 'CHẾ ĐỘ THỬ NHANH: thời gian đo bị rút ngắn, không ca đo nào đạt được.' : '', buttons: next ? { next: next === 'measure' ? 'Tiếp: đo tự động' : `Tiếp: ${next.id}` } : { next: 'Xong' } });
    const what = chosen ?? next; if (what === 'measure') await startMeasure(kit); else if (what) await runCase(kit, what, false);
  }
}
async function startMeasure(kit: Kit): Promise<void> {
  if (!steps(kit).length && await kit.card({ title: 'Đo lại từ đầu?', text: 'Số đo cũ của mọi sân sẽ bị thay.', buttons: { no: 'Không', yes: 'Đo lại' } }) === 'yes') { for (const id of MEASURED) { const e = kit.entry(id), presets = e.data.presets; e.data = presets ? { presets } : {}; } kit.save(); }
  if (!steps(kit).length) return;
  const text = [`Khoảng ${minutesLeft(kit)} phút, máy tự chạy. Cắm sạc, đặt nằm ngang trên bàn, để nguội và đừng chạm vào.`, 'Tắt chế độ tiết kiệm pin và bật Không làm phiền.'];
  if (!isSecureContext || !('wakeLock' in navigator)) text.push('Đặt thời gian tự khóa màn hình thành Không bao giờ, hoặc lâu nhất có thể.');
  if (await kit.card({ title: 'Đo tự động', text, note: 'Bị ngắt giữa chừng thì chỉ sân đang đo phải chạy lại.', buttons: { go: 'Bắt đầu đo', later: 'Để sau' } }) === 'go') { note.set('tries', null); note.set('measure', true); await kit.flush(); location.reload(); await new Promise(() => {}); }
}

async function boot(): Promise<void> {
  // The game says once per version that everything is saved for offline play.
  new MutationObserver(() => { for (const e of document.querySelectorAll('[role=status]')) if (e.textContent?.startsWith('Đã lưu xong')) note.set('ready', true); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  const shared = globalThis as { __phoneQa?: { game: any; config: any } }; while (!shared.__phoneQa) await wait(30);
  const { game, config } = shared.__phoneQa, params = new URLSearchParams(location.search), kit = new Kit(game, config, params.get('qa') ?? savedPair() ?? '');
  if (params.has('pc')) { kit.pc = true; await kit.pause(500); return pcSide(kit); }
  const reachable = await kit.call('GET', '/ping'); kit.bornOffline = !reachable;
  // An installed iPhone app has its own storage: the PC knows this phone by its address.
  let adopted: string | undefined;
  if (reachable && !savedPair() && !params.has('qa')) {
    const phone = await kit.call('GET', '/adopt'); kit.code = phone?.code ?? ''; adopted = phone?.run;
    if (adopted) { note.set('case', 'C03-03'); note.set('install', true); }
  }
  while (!await kit.signIn(await facts(kit), adopted)) await kit.card({ title: 'Chưa ghép với máy tính', text: 'Mở lại địa chỉ có mã mà lệnh trên máy tính in ra, trong cùng mạng Wi-Fi.', buttons: { again: 'Thử lại' } });
  // The service worker opens the version it has saved. Results have to come from the one the PC serves now.
  if (reachable && kit.hello.build !== BUILD && note.get('update') !== kit.hello.build) {
    note.set('update', kit.hello.build); kit.say('Đang tải bản mới của game…'); const worker = await navigator.serviceWorker?.getRegistration(); await worker?.update().catch(() => {});
    if (worker) await kit.until(() => worker.waiting, 90_000); location.reload(); return;
  }
  if (params.has('qa')) window.history.replaceState(null, '', location.pathname);
  await kit.until(() => game.view === 'main' || game.view === 'online', 20_000);
  if (note.get('measure')) { try { await nextMeasure(kit); } catch (error) { if (!(error instanceof Stopped)) { kit.run.errors.push(`đo: ${error}`); kit.save(); await kit.pause(1500); return location.reload(); } note.set('measure', null); location.reload(); } return; }
  await deviceForm(kit);
  const id = note.get('case') as string | null, play = PLAYS.find(p => p.id === id);
  if (play) {
    // A case that asked for the reload goes on by itself; after any other reload the tester decides.
    const own = note.get('fresh') === id || id === 'C03-03' && (note.get('install') || note.get('offline')) || id === 'D08-01' && note.get('driver');
    if (own || await kit.card({ title: 'Đang làm dở', text: rule(play.id).title, buttons: { go: 'Làm tiếp', later: 'Để sau' } }) === 'go') await runCase(kit, play, true); else note.set('case', null);
  }
  await checklist(kit);
}
void boot();
