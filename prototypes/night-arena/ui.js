import './arena.css';
import videoUrl from './lobby.mp4?url';
import poster from './poster.jpg?url';
import { icon } from './icons.js';
import { courts, portraits } from './assets.js';
import { createSound } from './audio.js';
import { startArena } from './scene.js';

const storage = 'jerry-ux-concept-2';
const defaults = {
  aim: 32,
  hand: 1,
  invert: 0,
  graphics: 1,
  motion: +!matchMedia('(prefers-reduced-motion: reduce)').matches,
  fx: 1,
  auto: 0,
  landing: 0,
  vol: 60,
  sound: 1,
};
const init = {
  ...defaults,
  theme: 0,
  player: 0,
  bot: 1,
  gear: 0,
  doubles: 0,
  level: 1,
  points: 0,
  queue: 0,
  drill: 0,
};
const S = { ...init, view: 'home', cat: 0, topic: 0, angle: 0 };

try {
  let saved = JSON.parse(localStorage.getItem(storage) || '{}');
  for (let k in init)
    if (
      Number.isInteger(saved[k]) &&
      saved[k] >= 0 &&
      saved[k] <=
        ({
          aim: 100,
          vol: 100,
          theme: 2,
          level: 2,
          graphics: 2,
          landing: 2,
          player: 3,
          bot: 3,
          gear: 3,
          drill: 4,
        }[k] || 1)
    )
      S[k] = saved[k];
} catch {}
function save() {
  try {
    localStorage.setItem(
      storage,
      JSON.stringify(Object.fromEntries(Object.keys(init).map((k) => [k, S[k]]))),
    );
  } catch {}
}

const names = ['Kai', 'Mai', 'Jerry', 'Bona'],
  venues = ['Night Arena', 'Sunset Open', 'Neon Court'],
  team = ['Đánh đơn', 'Đánh đôi'],
  level = ['Dễ', 'Vừa', 'Khó'],
  pts = ['11 điểm', '21 điểm'],
  drills = ['Đập cầu', 'Phòng thủ', 'Bỏ nhỏ', 'Giao cầu', 'Tự do'];
const app = document.querySelector('#app'),
  header = app.querySelector('header'),
  modal = document.querySelector('dialog'),
  fx = document.querySelector('#fx'),
  tip = document.querySelector('#tip'),
  film = document.querySelector('video');
const q = (s) => document.querySelector(s);
let pointer = false,
  stack = [],
  toastTimer,
  lastHover = 0,
  failed = false;
const sound = createSound(S);

function flash(kind, e) {
  if (!S.motion) return;
  const o = document.createElement('i');
  o.className = kind;
  if (e) {
    let b = e.target.getBoundingClientRect();
    o.style.left = (e.clientX || b.left + b.width / 2) + 'px';
    o.style.top = (e.clientY || b.top + b.height / 2) + 'px';
  }
  fx.append(o);
  setTimeout(() => o.remove(), 650);
}
function toast(t) {
  tip.textContent = t;
  tip.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => tip.classList.remove('visible'), 1550);
}
const btn = (a, t, c = '', attrs = '') =>
  '<button class="' + c + '" data-a="' + a + '" ' + attrs + '>' + t + '</button>';
const current = (on) => (on ? 'aria-current="page"' : '');
const pressed = (on) => 'aria-pressed="' + !!on + '"';
const ib = (a, ic, label, attrs = '', cls = '') =>
  btn(a, icon(ic), 'icon ' + cls, 'aria-label="' + label + '" title="' + label + '" ' + attrs);
const avatar = (i) => '<img class="avatar" alt="" src="' + portraits[i] + '">';
const row = (t, value, d = '') =>
  '<div class="row"><div><b>' +
  t +
  '</b>' +
  (d ? '<small>' + d + '</small>' : '') +
  '</div>' +
  value +
  '</div>';
function choose(key, opts) {
  return (
    '<div class="seg">' +
    opts.map((o, i) => btn('set/' + key + '/' + i, o, '', pressed(i === S[key]))).join('') +
    '</div>'
  );
}
const slider = (k, t) =>
  '<div class="slider"><input aria-label="' +
  t +
  '" type="range" value="' +
  S[k] +
  '" data-key="' +
  k +
  '"><output>' +
  S[k] +
  '%</output></div>';
const title = (t, n = '') =>
  '<div class="bar">' +
  ib('back', 'back', 'Quay lại') +
  '<h2>' +
  t +
  '</h2><span class="over">' +
  n +
  '</span></div>';
const foot = (t, b) => '<footer><span class="muted">' + t + '</span>' + b + '</footer>';
const primary = (a, t) => btn(a, t + ' ' + icon('fast'), 'primary');
const summary = () => team[S.doubles] + ' · ' + level[S.level] + ' · ' + pts[S.points];
const tpl = (key, items, draw, style = '') =>
  '<div class="tiles">' +
  items
    .map((val, i) =>
      btn(
        'pick/' + key + '/' + i,
        draw(val, i),
        'tile ' + style,
        pressed(S[key] === i) + ' style="--i:' + i + '"',
      ),
    )
    .join('') +
  '</div>';
const tag = (t) => '<div class="tag"><i class="stripes"></i>' + t + '</div>';
const settingsTabs = ['Điều khiển', 'Hình ảnh', 'Âm thanh', 'Hỗ trợ'],
  groups = [
    ['aim', 'hand', 'invert'],
    ['graphics', 'motion', 'fx'],
    ['sound', 'vol'],
    ['auto', 'landing'],
  ];
function settings() {
  const tog = ['Tắt', 'Bật'];
  const body = [
    row('Độ nhạy ngắm', slider('aim', 'Độ nhạy ngắm'), 'Thử bằng cách rê chuột trên sân.') +
      row('Tay thuận', choose('hand', ['Trái', 'Phải'])) +
      row('Đảo trục dọc', choose('invert', tog)),
    row('Độ phân giải', choose('graphics', ['Thấp', 'Vừa', 'Cao'])) +
      row('Chuyển động sảnh', choose('motion', tog), 'Camera, nhân vật và menu.') +
      row('Hiệu ứng sân', choose('fx', tog), 'Ánh đèn, bụi sáng và vệt cầu.'),
    row('Âm thanh', choose('sound', tog)) +
      row('Âm lượng', slider('vol', 'Âm lượng')) +
      row('Tiếng vợt', btn('test', 'Nghe thử ' + icon('sound'), 'outline')),
    row('Tự chạy đến cầu', choose('auto', tog), 'Thiết lập cho trận đấu. Không dùng khi xếp hạng.') +
      row('Điểm rơi', choose('landing', ['Tự động', 'Hiện', 'Ẩn'])),
  ];
  return (
    title('Cài đặt', 'Tùy chọn') +
    '<div class="tabs">' +
    settingsTabs.map((n, i) => btn('set/cat/' + i, n, '', current(S.cat === i))).join('') +
    '</div><div class="scroll">' +
    body[S.cat] +
    '</div>' +
    foot('', btn('back', 'Xong', 'secondary')).replace(
      '<span class="muted"></span>',
      btn('reset', 'Đặt lại mục này'),
    )
  );
}
function home() {
  return (
    tag('Đấu máy') +
    '<h1>' +
    team[S.doubles] +
    '</h1><div class="meta"><span>' +
    icon('bars') +
    level[S.level] +
    '</span><span>' +
    icon('score') +
    pts[S.points] +
    '</span><span>' +
    avatar(S.bot) +
    names[S.bot] +
    '</span></div><div class="flex actions">' +
    primary('play', 'Vào sân') +
    btn('match', icon('tune') + 'Tùy chỉnh', 'secondary') +
    '</div>' +
    btn('online', icon('globe') + ' Chơi online ' + icon('next'), 'online') +
    '<div class="drag" title="Kéo để xoay nhân vật"></div><div class="deck">' +
    btn(
      'venue',
      '<img class="thumbnail" alt="" src="' +
        courts[S.theme] +
        '"><div><small>Đổi sân</small>' +
        venues[S.theme] +
        '</div>' +
        icon('right'),
      'world',
    ) +
    '<div class="flex name">' +
    ib('prev', 'left', 'Nhân vật trước') +
    btn('player', '<small>Nhân vật</small><strong>' + names[S.player] + '</strong>') +
    ib('next', 'right', 'Nhân vật sau') +
    '</div></div>'
  );
}
function view() {
  let v = S.view;
  if (v === 'home') return home();
  if (v === 'settings') return settings();
  if (v === 'match')
    return (
      title('Tùy chỉnh trận', 'Đấu máy') +
      '<div class="scroll config">' +
      row('Thể thức', choose('doubles', team)) +
      row('Độ khó', choose('level', level)) +
      row('Điểm thắng', choose('points', pts)) +
      row('Sân', btn('venue', venues[S.theme] + icon('next'))) +
      row(S.doubles ? 'Đối thủ chính' : 'Đối thủ', btn('bot', avatar(S.bot) + names[S.bot] + icon('next'))) +
      '</div>' +
      foot(summary(), primary('play', 'Vào sân'))
    );
  if (v === 'player' || v === 'bot')
    return (
      title(v === 'bot' ? 'Chọn đối thủ' : 'Vận động viên') +
      '<div class="scroll">' +
      tpl(v, names, (n, i) => '<img alt="" src="' + portraits[i] + '"><strong>' + n + '</strong>') +
      '</div>' +
      foot(
        'Đang chọn · ' + names[S[v]],
        v === 'player' ? btn('kit', icon('kit') + ' Tủ đồ', 'secondary') : btn('back', 'Xong', 'secondary'),
      )
    );
  if (v === 'venue')
    return (
      title('Chọn sân', '03 sân') +
      '<div class="scroll">' +
      venues
        .map((n, i) =>
          btn(
            'set/theme/' + i,
            '<img alt="" src="' + courts[i] + '"><strong>' + n + '</strong>',
            'tile court',
            pressed(i === S.theme) + ' style="width:100%;margin-bottom:8px;--i:' + i + '"',
          ),
        )
        .join('') +
      '</div>' +
      foot(venues[S.theme], btn('back', 'Xong', 'secondary'))
    );
  if (v === 'kit')
    return (
      title('Tủ đồ', 'Áo thi đấu') +
      '<div class="scroll">' +
      tpl(
        'gear',
        ['Đại dương', 'Dung nham', 'Ngọc bích', 'Tử đinh hương'],
        (n, i) =>
          '<div class="swatch" style="background:' +
          ['#124dfa', '#fc3b33', '#14bb85', '#873ce5'][i] +
          '">' +
          icon('kit') +
          '</div><b>' +
          n +
          '</b>',
      ) +
      '</div>' +
      foot(names[S.player], btn('back', 'Xong', 'secondary'))
    );
  if (v === 'profile')
    return (
      title('Hồ sơ khách') +
      '<div class="scroll">' +
      row('Vận động viên', btn('player', avatar(S.player) + names[S.player] + icon('next'))) +
      row('Tủ đồ', btn('kit', 'Đổi trang phục ' + icon('next'))) +
      row('Tài khoản', btn('login', 'Đăng nhập Jbam ' + icon('next'))) +
      row('Nhiệm vụ', btn('reward', 'Xem tiến độ ' + icon('next'))) +
      '</div>'
    );
  if (v === 'online')
    return (
      title('Chơi online') +
      '<div class="scroll">' +
      row('Thể thức', choose('doubles', team)) +
      row('Chế độ', choose('queue', ['Đấu thường', 'Phòng bạn bè'])) +
      row('Xếp hạng', '<span class="muted">Chưa mở</span>') +
      '</div>' +
      foot('Cần tài khoản Jbam', primary('login', S.queue ? 'Vào phòng' : 'Tìm trận'))
    );
  if (v === 'training')
    return (
      title('Tập luyện', 'Chọn bài') +
      '<div class="scroll">' +
      tpl('drill', drills, (n, i) => '<small>0' + (i + 1) + '</small><b>' + n + '</b>') +
      '</div>' +
      foot(drills[S.drill], primary('play', 'Xem pha cầu'))
    );
  if (v === 'social') {
    const tabs = ['Bạn bè', 'Tin nhắn', 'Câu lạc bộ', 'Bảng xếp hạng', 'Giải đấu'];
    return (
      title('Cộng đồng', 'Khách') +
      '<div class="layout"><aside>' +
      tabs.map((n, i) => btn('set/topic/' + i, n, '', current(i === S.topic))).join('') +
      '</aside><div class="info scroll"><h3>' +
      tabs[S.topic] +
      '</h3><p class="muted">' +
      [
        'Mời bạn vào sân hoặc xem ai đang chơi.',
        'Xem tin nhắn và lời mời đấu.',
        'Tìm đội để tập luyện và thi đấu cùng nhau.',
        'So sánh thành tích đánh đơn và đôi theo mùa.',
        'Theo dõi lịch thi đấu và kết quả.',
      ][S.topic] +
      '</p>' +
      primary('login', 'Đăng nhập Jbam') +
      '</div></div>'
    );
  }
  if (v === 'play')
    return (
      '<div class="line">' +
      btn('back', icon('back') + ' Quay lại', 'outline') +
      tag(failed ? 'Chế độ video' : 'Pha cầu mẫu') +
      '</div><div class="line"><div><h3>' +
      names[S.player] +
      '　/　' +
      names[S.bot] +
      '</h3><span class="muted">' +
      (stack.at(-1)?.page === 'training' ? 'Tập luyện' : team[S.doubles]) +
      ' · ' +
      venues[S.theme] +
      '</span></div>' +
      btn('camera', icon('cam') + ' ' + ['Cuối sân', 'Bên sân', 'Trên cao'][S.angle], 'secondary') +
      '</div>'
    );
}
function render(reveal = true) {
  if (reveal) tip.classList.remove('visible');
  let v = S.view;
  document.body.className = [
    document.body.classList.contains('lit') ? 'lit' : '',
    v === 'home' ? '' : v === 'play' ? 'live' : 'subpage',
    S.motion ? '' : 'still',
    ['match', 'settings', 'online'].includes(v) ? 'wide' : '',
    failed ? 'fallback' : '',
  ].join(' ');
  header.innerHTML =
    '<div class="brand">' +
    icon('logo') +
    '<b>JERRY<small>BADMINTON</small></b></div><nav>' +
    ['Sảnh', 'Tập luyện', 'Cộng đồng']
      .map((t, i) =>
        btn(
          'tab/' + ['home', 'training', 'social'][i],
          t,
          '',
          current(['home', 'training', 'social'][i] === v),
        ),
      )
      .join('') +
    '</nav><div class="flex">' +
    ib(
      'audio',
      S.sound ? 'sound' : 'muted',
      S.sound ? 'Tắt âm thanh' : 'Bật âm thanh',
      pressed(S.sound),
      'hide-xs',
    ) +
    (document.fullscreenEnabled ? ib('full', 'expand', 'Toàn màn hình', '', 'hide-xs') : '') +
    ib('settings', 'gear', 'Cài đặt', current(v === 'settings')) +
    btn(
      'profile',
      avatar(S.player) + '<span>Khách</span>' + icon('down'),
      'user',
      'aria-label="Hồ sơ khách"',
    ) +
    '</div>';
  q('main')?.remove();
  let m = document.createElement('main');
  m.className = (v === 'home' ? 'hero' : v === 'play' ? 'watch' : 'panel') + (reveal ? ' reveal' : '');
  m.innerHTML = view();
  app.append(m);
  if (failed) {
    film.style.filter = ['', 'hue-rotate(135deg)', 'hue-rotate(55deg)'][S.theme];
    if (S.motion) film.play().catch(() => {});
    else film.pause();
  }
}
function show(t, d, yes = false) {
  modal.innerHTML =
    '<h3 id="dtitle">' +
    t +
    '</h3><p class="muted">' +
    d +
    '</p><div class="flex">' +
    (yes
      ? btn('close', 'Hủy', 'outline') + btn('yes', 'Đặt lại', 'primary')
      : btn('close', 'Đã hiểu', 'primary')) +
    '</div>';
  modal.showModal();
}
function go(v, k, tab = false) {
  if (v === S.view && !tab) return back();
  if (tab) {
    stack = [];
    if (v !== 'home') stack.push({ page: 'home', k });
  } else stack.push({ page: S.view, k, y: q('.scroll')?.scrollTop });
  S.view = v;
  if (v === 'play') {
    S.angle = 0;
    if (failed) {
      stack.pop();
      S.view = 'home';
      stack = [];
      show(
        'Chế độ video',
        'Thiết bị này chưa bật WebGL 2. Hãy mở bản mẫu bằng Chrome hoặc Edge có tăng tốc đồ họa để xem pha cầu 3D và đổi góc máy.',
      );
    }
  }
  render();
  flash('slash');
  if (!pointer) q('.bar button')?.focus({ preventScroll: true });
}
function back() {
  const last = stack.pop();
  S.view = last?.page || 'home';
  render();
  flash('slash');
  if (last) {
    if (q('.scroll')) q('.scroll').scrollTop = last.y || 0;
    q('[data-a="' + last.k + '"]')?.focus({ preventScroll: true });
  }
}

document.addEventListener('pointerover', (e) => {
  const b = e.target.closest('button');
  if (e.pointerType === 'mouse' && b && !b.contains(e.relatedTarget) && performance.now() - lastHover > 95) {
    sound('hover');
    lastHover = performance.now();
  }
});
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) flash('ripple', e);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pointer = e.detail > 0;
  const a = b.dataset.a,
    [k, v, n] = a.split('/');
  let y = q('.scroll')?.scrollTop || 0;
  if (k !== 'audio' && k !== 'test')
    sound(
      k === 'back' || k === 'close'
        ? 'back'
        : k === 'play'
          ? 'start'
          : k === 'pick' || k === 'set'
            ? 'click'
            : 'sweep',
    );
  if (k === 'close') return modal.close();
  if (k === 'back') return back();
  if (k === 'full') {
    const w = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    w.catch(() => toast('Trình xem không hỗ trợ toàn màn hình.'));
    return;
  }
  if (k === 'login')
    return show(
      'Đăng nhập Jbam',
      'Bản mẫu chỉ minh họa giao diện, chưa kết nối tài khoản hoặc ghép trận trực tuyến.',
    );
  if (k === 'reward')
    return show('Nhiệm vụ', 'Tiến độ nhiệm vụ sẽ hiển thị khi kết nối với tài khoản trong game.');
  if (k === 'reset')
    return show(
      'Đặt lại ' + settingsTabs[S.cat] + '?',
      'Chỉ các tùy chọn trong mục này sẽ trở về mặc định.',
      true,
    );
  if (k === 'test') return S.sound && S.vol ? sound('shot') : toast('Âm thanh đang tắt');
  if (k === 'yes') {
    modal.close();
    groups[S.cat].forEach((z) => (S[z] = defaults[z]));
    toast('Đã đặt lại mục này');
  } else if (k === 'audio') {
    S.sound = +!S.sound;
    sound('click');
    toast(S.sound ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
  } else if (k === 'tab') return go(v, a, true);
  else if (k === 'camera') {
    S.angle = (S.angle + 1) % 3;
    flash('slash');
  } else if (k === 'prev' || k === 'next') {
    S.player = (S.player + (k === 'prev' ? 3 : 1)) % 4;
    if (S.player === S.bot) S.bot = (S.player + 1) % 4;
    flash('slash');
  } else if (k === 'set' || k === 'pick') {
    const old = S[v];
    S[v] = +n;
    if (v === 'bot' && S.player === S.bot) {
      S.bot = old;
      toast('Hãy chọn đối thủ khác nhân vật của bạn.');
      return;
    }
    if (v === 'player' && S.player === S.bot) S.bot = old;
    if (v === 'theme' || v === 'player' || v === 'bot' || v === 'gear') flash('slash');
    if (v === 'bot') {
      save();
      return back();
    }
    if (v === 'sound' && S.sound) sound('click');
  } else return go(k, a);
  save();
  render(false);
  if (q('.scroll') && v !== 'cat' && v !== 'topic') q('.scroll').scrollTop = y;
  const selected = q('[data-a="' + (k === 'yes' ? 'reset' : a) + '"]');
  if (selected && e.detail === 0) selected.focus({ preventScroll: true });
  if (S.motion) {
    let el =
      v === 'topic'
        ? q('.info')
        : v === 'cat'
          ? q('.scroll')
          : k === 'camera'
            ? selected
            : ['next', 'prev'].includes(k)
              ? q('.name strong')
              : v === 'theme'
                ? q('footer')
                : null;
    el?.animate(
      [
        { opacity: 0.1, transform: 'translateX(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: 'ease-out' },
    );
  }
});
document.addEventListener('input', (e) => {
  if (!e.target.dataset.key) return;
  S[e.target.dataset.key] = +e.target.value;
  e.target.nextSibling.textContent = e.target.value + '%';
  save();
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.key === 'vol') sound('click');
});
document.addEventListener('keydown', (e) => {
  if (modal.open) return;
  if (e.key === 'Escape' && S.view !== 'home') {
    back();
    sound('back');
  }
  if (e.key === 'Enter' && e.target === document.body && S.view === 'home') q('[data-a=play]').click();
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (e.target.matches('input')) return;
    const x = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0,
      y = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!e.target.matches('button') && x && S.view === 'home') {
      q(x === 1 ? '[data-a=next]' : '[data-a=prev]').click();
      return;
    }
    let origin = e.target.getBoundingClientRect(),
      best,
      dist = Infinity;
    for (let el of document.querySelectorAll('#app button')) {
      let rc = el.getBoundingClientRect();
      if (!rc.width) continue;
      let dx = (rc.left + rc.right - origin.left - origin.right) / 2,
        dy = (rc.top + rc.bottom - origin.top - origin.bottom) / 2,
        fwd = dx * x + dy * y,
        rank = fwd + Math.abs(dx * y - dy * x) * 3;
      if (fwd > 3 && rank < dist) {
        best = el;
        dist = rank;
      }
    }
    if (best) {
      e.preventDefault();
      best.focus();
      sound('hover');
    }
  }
});
const fallback = () => {
  if (failed) return;
  failed = true;
  document.body.classList.remove('lit');
  film.src = videoUrl;
  render(false);
  toast('Nền video · Cần WebGL 2 để xoay và đổi góc 3D');
};
q('canvas').addEventListener('webglcontextlost', fallback);

film.poster = poster;
render();
startArena(
  S,
  () => sound('shot'),
  () => failed,
).catch((e) => {
  console.warn(e);
  fallback();
});
