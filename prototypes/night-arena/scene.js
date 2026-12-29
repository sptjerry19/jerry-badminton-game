import * as T from 'three';
import { loadCharacter } from '../../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../../src/player/ChibiRig';
import { createPose, blendPose } from '../../src/player/Pose';
import { swingPose } from '../../src/player/poses/Swings';
import { locomotionPose } from '../../src/player/poses/Locomotion';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { models } from './assets.js';
export async function startArena(state, shotSound, stopped) {
  const canvas = document.querySelector('#arena');
  const { sin, cos, PI, max, min, abs, pow } = Math,
    Tau = 2 * PI,
    V = T.Vector3;
  const clamp = (x) => min(1, max(0, x)),
    smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const r = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  const world = new T.Scene(),
    cam = new T.PerspectiveCamera(33, 1, 0.05, 68);
  world.background = new T.Color(0x051225);
  world.fog = new T.FogExp2(0x102845, 0.034);
  let seed = 321;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function paint(w, h, fn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    fn(c.getContext('2d'), w, h);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const plain = (color, extra = {}) => new T.MeshBasicMaterial({ color, ...extra });
  function add(geo, mat, x = 0, y = 0, z = 0, parent = world) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function slab(w, h, d, mat, x, y, z, group = world) {
    return add(new T.BoxGeometry(w, h, d), mat, x, y, z, group);
  }
  function flat(w, h, mat, x, y, z, group = world) {
    const o = add(new T.PlaneGeometry(w, h), mat, x, y, z, group);
    o.rotation.x = -PI / 2;
    return o;
  }
  function gradient(stops) {
    return paint(128, 128, (g) => {
      let a = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let [f, c] of stops) a.addColorStop(f, c);
      g.fillStyle = a;
      g.fillRect(0, 0, 128, 128);
    });
  }
  const halo = gradient([
    [0, '#fff'],
    [0.08, '#ffffffaf'],
    [0.25, '#ffffff33'],
    [0.6, '#ffffff0c'],
    [1, '#ffffff00'],
  ]);
  const soft = gradient([
    [0, '#fff'],
    [0.25, '#ffffffcf'],
    [0.7, '#ffffff44'],
    [1, '#ffffff00'],
  ]);
  function glow(color, w, h, opacity = 1, parent = world) {
    let s = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color,
        transparent: true,
        opacity,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    parent.add(s);
    s.scale.set(w, h, 1);
    return s;
  }
  let colors = [
      ['#3de8ff', '#2663ff', '#278cd3', '#07162f', '#0b4759', '#cafa44'],
      ['#ffb756', '#ed3a6d', '#d68550', '#25132b', '#743333', '#ffdfa0'],
      ['#b986ff', '#4d41f9', '#8165fc', '#18103e', '#352782', '#75f6ff'],
    ],
    mode = -1;
  let turf = plain(0xffffff),
    outer = plain(0xffffff);
  flat(50, 50, outer, 0, -0.01, 0);

  // Court, net and reflections
  const markings = paint(1024, 2048, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20000; i++) {
      g.fillStyle = 'rgba(0,15,25,' + rnd() * 0.08 + ')';
      g.fillRect(rnd() * w, rnd() * h, 2, 7);
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(0,0,0,' + rnd() * 0.025 + ')';
      g.fillRect(i * 18, 0, 18, h);
    }
  });
  turf.map = markings;
  flat(6.16, 13.46, turf, 0, 0, 0);
  const line = plain(0x9fd6dd);
  for (const z of [-6.7, -5.94, -1.98, 0, 1.98, 5.94, 6.7]) flat(6.14, 0.04, line, 0, 0.002, z);
  for (const x of [-3.05, -2.59, 2.59, 3.05]) flat(0.04, 13.4, line, x, 0.002, 0);
  for (const i of [-1, 1]) flat(0.04, 4.72, line, 0, 0.002, i * 4.34);
  const net = paint(1024, 128, (g, w, h) => {
    g.lineWidth = 1;
    g.strokeStyle = '#01122acd';
    g.beginPath();
    for (let i = 0; i < w; i += 5) {
      g.moveTo(i, 0);
      g.lineTo(i, h);
    }
    for (let i = 0; i < h; i += 5) {
      g.moveTo(0, i);
      g.lineTo(w, i);
    }
    g.stroke();
  });
  add(
    new T.PlaneGeometry(6.1, 0.76),
    plain(0xffffff, { map: net, transparent: true, side: T.DoubleSide, depthWrite: false }),
    0,
    1.145,
    0,
  );
  slab(6.12, 0.033, 0.028, plain(0xd4e7ec), 0, 1.524, 0);
  for (let i of [-1, 1]) {
    slab(0.055, 1.56, 0.055, plain(0xd7e636), 3.05 * i, 0.78, 0);
    slab(0.34, 0.32, 0.42, plain(0x102039), 3.18 * i, 0.16, 0);
  }
  const shadows = plain(0x010417, { map: soft, transparent: true, depthWrite: false, opacity: 0.92 });
  const pool = plain(0x8defff, {
    map: soft,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.5,
  });
  flat(6, 6, pool, 0, 0.004, -4);
  const glints = [];
  for (let i = 0; i < 24; i++) {
    let angle = (i * Tau) / 24;
    let stripe = flat(
      0.25 + 1.6 * rnd(),
      9 + rnd() * 5,
      plain(0x84ceff, {
        map: soft,
        transparent: true,
        depthWrite: false,
        opacity: 0.3,
        blending: T.AdditiveBlending,
      }),
      6 * sin(angle),
      0.004,
      6 * cos(angle),
    );
    stripe.rotation.z = -angle;
    glints.push(stripe);
  }

  // Grandstands, LED ribbons and stadium lights
  function ring(rad, y, h, mat, top = rad) {
    const o = add(new T.CylinderGeometry(top, rad, h, 128, 1, true), mat, 0, y, 0);
    mat.side = T.BackSide;
    return o;
  }
  const dark = plain(0x060f20),
    accent = plain(0x36daff),
    cool = plain(0x1b53fa);
  ring(12, 0.36, 0.72, dark);
  ring(18, 6, 12, dark, 19);
  const crowd = paint(4096, 512, (g, w, h) => {
    g.fillStyle = '#091633';
    g.fillRect(0, 0, w, h);
    for (let j = 0; j < 14; j++) {
      let y = j * 38;
      for (let i = 0; i < 195; i++) {
        if (i % 24 < 2) continue;
        let x = i * 21 + rnd() * 4,
          c = ['#3284c0', '#0d366b', '#293574', '#b46c54', '#5eabc4', '#94accb', '#4361a7'][
            Math.floor(rnd() * 7)
          ];
        g.globalAlpha = 0.12 + rnd() * 0.54;
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(x, y + 10, 18, 22, 7);
        g.fill();
        g.fillStyle = rnd() < 0.7 ? '#0a1931' : '#af836f';
        g.beginPath();
        g.arc(x + 9, y + 9, 7, 0, Tau);
        g.fill();
        g.fillStyle = '#060b1e';
        g.fillRect(x + 4, y + 2, 11, 4);
        if (rnd() < 0.2) {
          g.fillStyle = '#c0faff';
          g.fillRect(x + 13, y + 9, 3, 3);
        }
      }
    }
  });
  crowd.wrapS = T.RepeatWrapping;
  crowd.repeat.x = 2;
  ring(11.5, 1.9, 2.9, plain(0xffffff, { map: crowd }), 14);
  ring(14, 5.4, 3.4, plain(0x94b4ef, { map: crowd }), 17);
  const bandTex = paint(2048, 96, (g, w, h) => {
    g.fillStyle = '#122e68';
    g.fillRect(0, 0, w, h);
    g.translate(w, 0);
    g.scale(-1, 1);
    for (let i = 0; i < 4; i++) {
      let x = i * 512;
      g.fillStyle = '#ecfaff';
      g.font = 'italic 900 42px Arial';
      g.textAlign = 'center';
      g.fillText(i % 2 ? 'BADMINTON' : 'JERRY   /   TOUR', x + 214, 65);
      g.save();
      g.transform(1, 0, -0.43, 1, x + 463, 0);
      for (let j = 0; j < 3; j++) g.fillRect(j * 17, 18, 11, 60);
      g.restore();
    }
    for (let i = 0; i < h; i += 4) {
      g.fillStyle = '#00174166';
      g.fillRect(0, i, w, 1);
    }
  });
  bandTex.wrapS = T.RepeatWrapping;
  bandTex.repeat.x = 5;
  const band = plain(0x87fcff, { map: bandTex });
  ring(13.8, 3.44, 0.57, band);
  ring(11.1, 0.39, 0.66, band);
  for (const [rad, y, h, m] of [
    [11.1, 0.71, 0.031, accent],
    [13.8, 3.76, 0.045, accent],
    [13.8, 3.11, 0.055, cool],
    [14.7, 4.05, 0.023, accent],
    [16.4, 6.9, 0.09, cool],
    [16.4, 7.2, 0.04, accent],
  ])
    ring(rad, y, h, m);
  const flashes = [];
  for (let i = 0; i < 62; i++) {
    let a = rnd() * Tau,
      y = 1 + rnd() * 5,
      rad = 10 + y * 0.75;
    const s = glow(0xe2faff, 1.1, 0.95);
    s.position.set(sin(a) * rad, y, cos(a) * rad);
    flashes.push(s);
  }
  const lamps = paint(512, 110, (g, w, h) => {
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 2; j++) {
        let x = 24 + i * 42,
          y = 33 + j * 43;
        g.fillStyle = '#cdefff';
        g.shadowColor = '#1cb5ff';
        g.shadowBlur = 18;
        g.beginPath();
        g.roundRect(x - 17, y - 16, 34, 33, 6);
        g.fill();
        g.fillStyle = '#fff';
        g.fillRect(x - 12, y - 12, 24, 24);
      }
  });
  const beamTex = paint(256, 256, (g, w, h) => {
    for (let y = 0; y < h; y++) {
      let t = y / 255,
        ww = 18 + t * 110;
      let grad = g.createLinearGradient(128 - ww, 0, 128 + ww, 0);
      for (const [k, a] of [
        [0, 0],
        [0.23, 0.35],
        [0.5, 0.68],
        [0.77, 0.35],
        [1, 0],
      ])
        grad.addColorStop(k, 'rgba(255,255,255,' + a * (1 - t) ** 1.5 + ')');
      g.fillStyle = grad;
      g.fillRect(0, y, w, 1);
    }
  });
  const spots = [];
  for (let i = 0; i < 15; i++) {
    const a = (Tau * (i + 0.3)) / 15,
      r = 10.6;
    const group = new T.Group();
    world.add(group);
    group.position.set(r * sin(a), 3.8, r * cos(a));
    group.lookAt(0, 2, 0);
    add(
      new T.PlaneGeometry(2.5, 0.52),
      plain(0xffffff, { map: lamps, transparent: true, fog: false, depthWrite: false }),
      0,
      0,
      0,
      group,
    );
    let star = glow(0x64caff, 10, 7, 0.9, group);
    let flare = glow(0xdffbff, 11, 0.8, 0.87, group);
    const beam = new T.Group();
    group.add(beam);
    let light = add(
      new T.PlaneGeometry(6, 12),
      plain(0x39b6ff, {
        map: beamTex,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: T.DoubleSide,
      }),
      0,
      0,
      0,
      beam,
    );
    light.geometry.translate(0, -6, 0);
    beam.rotation.x = -0.76;
    spots.push({ beam, light, star, flare });
  }
  const sparks = Array.from({ length: 750 }, () => [(rnd() - 0.5) * 17, rnd() * 7, (rnd() - 0.5) * 17]);
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(sparks.flat(), 3)),
    new T.PointsMaterial({
      color: 0xd1fbff,
      map: soft,
      transparent: true,
      size: 0.031,
      opacity: 0.79,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  world.add(dust);
  const hemi = new T.HemisphereLight(0xdce9ff, 0xa3a5cd, 1.56);
  world.add(hemi);
  function sun(x, y, z, color, n) {
    const lit = new T.DirectionalLight(color, n);
    lit.position.set(x, y, z);
    world.add(lit);
    return lit;
  }
  const key = sun(3, 4, -4, 0xffe3c3, 2.12),
    rim = sun(-2, 2, 3, 0x64eaff, 3.55),
    fill = sun(-3, 1, -2, 0x67baff, 1.04);
  function theme(i) {
    mode = i;
    let [a, b, c, d, e] = colors[i];
    turf.color.set(e);
    outer.color.set(d);
    accent.color.set(a);
    cool.color.set(b);
    rim.color.set(a);
    band.color.set(a);
    pool.color.set(a);
    world.fog.color.set(d).lerp(new T.Color(c), 0.065);
    for (let [j, s] of spots.entries()) {
      s.light.material.color.set(j % 3 ? a : b);
      s.star.material.color.set(j % 3 ? c : b);
    }
    glints.forEach((g, j) => g.material.color.set(j % 3 ? c : b));
  }

  // Blur the background pass separately to keep the athletes sharp.
  const sceneBack = new T.Scene();
  sceneBack.fog = world.fog;
  sceneBack.background = world.background;
  world.background = null;
  for (let node of [...world.children]) if (!node.isLight) sceneBack.add(node);
  const buffer = new T.WebGLRenderTarget(1, 1, { depthBuffer: true });
  buffer.texture.colorSpace = T.SRGBColorSpace;
  const backPass = new T.Scene(),
    blit = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const shader = new T.ShaderMaterial({
    uniforms: { src: { value: buffer.texture }, texel: { value: new T.Vector2() }, amount: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
  uniform sampler2D src; uniform vec2 texel; uniform float amount; varying vec2 v;
  void main(){
    vec2 d=texel*amount*(.14+smoothstep(.18,.60,v.y));
    vec3 c=texture2D(src,v).rgb*2.;
    for(int i=0;i<12;i++){float a=float(i)*2.4; c+=texture2D(src,v+vec2(cos(a),sin(a))*sqrt(float(i)+1.)*d).rgb;}
    c/=14.;
    c*=1.07-.46*dot(v-.5,v-.5);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`,
    depthTest: false,
    depthWrite: false,
  });
  add(new T.PlaneGeometry(2, 2), shader, 0, 0, 0, backPass);

  // Reuse the production roster and joint poses.
  const rigs = [],
    loader = new GLTFLoader();
  const palette = [0x0855f8, 0xf94738, 0x16b493, 0x8424ed];
  async function player(i) {
    const obj = await loader.loadAsync(models[i]),
      { root, rig } = await loadCharacter(obj.scene, ATHLETE_RIG_DEF);
    root.visible = false;
    let fabric;
    root.traverse((m) => {
      if (m.isMesh) {
        const mat = m.material;
        if (mat.name === 'Jacket') fabric = mat;
        mat.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
 float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
 outgoingLight+=vec3(.15,.45,.62)*edge*smoothstep(-.6,.6,normal.y-normal.x);
 #include <opaque_fragment>`,
          );
        };
      }
    });
    flat(1.35, 0.86, shadows, 0, 0.013, 0, root);
    for (let x of [-0.105, 0.105]) flat(0.32, 0.29, shadows, x, 0.014, 0, root);
    world.add(root);
    rigs[i] = { root, rig, fabric, pose: createPose(), idle: createPose(), swing: createPose() };
  }
  const zero = new V();
  function pose(actor, t, phase = -2, weight = 0, shot = 'clear', yaw = 0) {
    let { idle, pose, swing, rig } = actor;
    locomotionPose(
      { localVel: zero, speed: 0, grounded: true, vy: 0, landingT: 1, time: t, lunge: 'none' },
      idle,
    );
    idle.rot.torso.y = 0.17 + 0.04 * sin(1.46 * t);
    idle.rot.head.y = -0.17 + 0.12 * sin(t * 0.95) + yaw;
    idle.rot.head.x = 0.056 * sin(1.65 * t) - 0.015;
    idle.rot.armL.z = -0.19 - 0.05 * sin(t * 1.7);
    idle.rot.elbowL.x = 0.36 + 0.04 * sin(t * 1.82);
    idle.rot.armR.set(0.49 + 0.068 * sin(t * 2.1), -0.1, 0.48);
    idle.rot.elbowR.x = 0.89 + 0.095 * sin(t * 1.5);
    idle.rot.wrist.set(-1.04 + 0.12 * sin(2.67 * t), 0.13 * cos(1.6 * t), -0.38);
    if (weight > 0) {
      swingPose(
        shot === 'drive' ? 'side' : shot === 'lift' ? 'under' : 'overhead',
        'fore',
        clamp(phase),
        0.52,
        zero,
        swing,
        0,
        shot,
      );
      blendPose(idle, swing, weight, pose);
      rig.apply(pose);
    } else rig.apply(idle);
  }
  const pop = glow(0xe8ff98, 1.45, 1.45, 0.001);
  pop.visible = false;
  const shuttle = new T.Group();
  world.add(shuttle);
  const white = plain(0xffffff);
  add(new T.SphereGeometry(0.029, 10, 8), white, 0, -0.028, 0, shuttle);
  add(new T.CylinderGeometry(0.049, 0.022, 0.082, 15, 1, true), white, 0, 0.022, 0, shuttle);
  slab(0.055, 0.012, 0.052, accent, 0, -0.016, 0, shuttle);
  glow(0xdaff66, 0.52, 0.52, 1, shuttle);
  let trail = Array.from({ length: 12 }, () => glow(0xaaff33, 0.1, 0.1)),
    hits = [],
    later = -1,
    actorKey = '';

  // Demo rally only. Sample racket positions at contact for the shuttle arc.
  function prep(ai, bi, duo) {
    const order = [ai, bi, ...[0, 1, 2, 3].filter((n) => n !== ai && n !== bi)];
    const cast = order.slice(0, duo ? 4 : 2).map((n) => rigs[n]);
    cast.forEach(({ root }, i) => {
      let side = i % 2 ? 1 : -1;
      root.position.set(
        duo ? (i < 2 ? -1.45 : 1.45) : side * 0.99,
        0,
        side * (duo ? (i < 2 ? 4.7 : 3.6) : 4.2),
      );
      root.rotation.y = side < 0 ? PI : 0;
      root.visible = true;
    });
    hits = Array.from({ length: 8 }, (_, n) => {
      let id = duo ? [0, 1, 2, 3, 2, 1, 0, 3][n] : n % 2,
        p = cast[id],
        shot = ['clear', 'clear', 'drive', 'lift', 'clear', 'drive', 'clear', 'clear'][n];
      pose(p, 0, 0.5, 1, shot);
      p.root.updateMatrixWorld(true);
      return { point: p.rig.racketFaceWorld(new V()), id, shot };
    });
    return cast;
  }
  const up = new V(0, 1, 0);
  function flight(t) {
    const k = Math.floor(t),
      f = t - k,
      from = hits[k % 8].point,
      to = hits[(k + 1) % 8].point;
    const pos = from.clone().lerp(to, Math.log1p(f * 2) / Math.log(3));
    pos.y = from.y + (to.y - from.y) * f + 4 * f * (1 - f) * (k % 3 === 2 ? 0.86 : 1.58);
    return pos;
  }
  let rallyStart = 0,
    camId = -1;
  let prev = '',
    stamp = 0,
    cast = [],
    pick = -1,
    revealAt = -800;
  function rally(now, S) {
    let t = now / 1.35 + 1;
    for (let i = 0; i < cast.length; i++) {
      let k = Math.round(t);
      if (hits[k % 8].id !== i) k += t < k ? -1 : 1;
      if (hits[(k + 8) % 8].id !== i) {
        pose(cast[i], now);
        continue;
      }
      let f = (t - k) * 1.35;
      pose(cast[i], now, 0.5 + f * 1.49, smooth((0.55 - abs(f)) / 0.24), hits[(k + 8) % 8].shot);
    }
    const contact = hits[Math.floor(t) % 8].point;
    pop.visible = !!S.fx && t % 1 < 0.12;
    pop.position.copy(contact);
    pop.material.opacity = 1.2 * (1 - smooth((t % 1) / 0.12));
    shuttle.position.copy(flight(t));
    shuttle.quaternion.setFromUnitVectors(
      up,
      flight(t)
        .sub(flight(t + 0.004))
        .normalize(),
    );
    for (let i = 0; i < trail.length; i++) {
      let s = trail[i];
      s.visible = !!S.fx;
      s.position.copy(flight(t - 0.007 * (i + 1)));
      s.material.opacity = 0.86 - i * 0.065;
    }
    if (Math.floor(t) !== later) {
      later = Math.floor(t);
      if (now > 0.3 || now < 0.18) shotSound();
    }
  }
  let mx = 0,
    my = 0,
    drag = 0,
    spin = 0,
    grab = null,
    rate = 1;
  window.addEventListener('pointermove', (e) => {
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
    if (grab !== null) {
      drag += (e.clientX - grab) * 0.014;
      grab = e.clientX;
    }
  });
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('.drag')) grab = e.clientX;
  });
  for (let k of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(k, () => {
      grab = null;
    });
  let lastD = 0,
    oldWidth = 0,
    oldHeight = 0;
  let current = [-0.93, 0.48, 4.6, 0.75, 0.39, -0.02, 33, -4.2],
    start = [...current];
  let accum = 0,
    frames = 0,
    old = 0;

  // Camera transitions, idle motion and rendering
  function draw(ms) {
    let S = state,
      width = innerWidth,
      height = innerHeight,
      aspect = width / height,
      port = aspect < 0.87;
    let { view, player: idx, theme: themeId, bot, doubles } = S;
    const live = view === 'play',
      wide = view === 'venue' || view === 'online' || view === 'social';
    let opponent = bot === idx ? (idx + 1) % 4 : bot;
    if (mode !== themeId) theme(themeId);
    let dt = min(0.2, (ms - old) * 0.001);
    old = ms;
    let scale =
      min(
        devicePixelRatio,
        [0.85, 1.25, 1.8][S.graphics],
        [1000, 1660, 2240][S.graphics] / max(width, height),
      ) * rate;
    if (width != oldWidth || height != oldHeight || Math.abs(scale - lastD) > 0.02) {
      r.setPixelRatio(scale);
      r.setSize(width, height, false);
      lastD = scale;
      oldWidth = width;
      oldHeight = height;
    }
    if (dt > 0 && frames < 24 && ms > 1200) {
      accum += dt;
      frames++;
      if (frames === 24 && accum > 1.38) rate = accum > 2.3 ? 0.65 : 0.84;
    }
    const id = view + '-' + idx + '-' + themeId + '-' + bot + '-' + doubles;
    if (camId !== S.angle) {
      camId = S.angle;
      start = [...current];
      stamp = ms;
    }
    if (id !== prev) {
      prev = id;
      stamp = ms;
      start = [...current];
      drag = 0;
      spin = 0;
      for (let [i, a] of rigs.entries())
        if (a) {
          a.root.visible = false;
          if (a.fabric) a.fabric.color.setHex(palette[(i + 1) % 4]).multiplyScalar(1.65);
        }
      if (live && rigs.filter(Boolean).length === 4) {
        rallyStart = ms;
        cast = prep(idx, opponent, doubles);
        actorKey = id;
        later = -1;
      }
    }
    const tm = S.motion ? ms * 0.001 : 0,
      elapsed = (ms - stamp) * 0.001;
    const featured = view === 'bot' ? bot : idx;
    const hero = rigs[featured] || rigs[0];
    if (featured !== pick) {
      if (pick !== -1) revealAt = ms;
      pick = featured;
    }
    const reveal = S.motion && !live ? 1 - smooth((ms - revealAt) / 520) : 0;
    pop.visible = false;
    shuttle.visible = live && actorKey === id;
    const gameTime = (ms - rallyStart) * 0.001;
    if (shuttle.visible) {
      if (gameTime < 0.85 && S.motion) {
        cast.forEach((actor, i) => {
          pose(actor, tm);
          if (i === 0) {
            actor.root.rotation.y = 0.2 + smooth(gameTime / 0.79) * (PI - 0.2);
            actor.root.position.x = (doubles ? -1.45 : -0.99) * smooth(gameTime / 0.79);
          }
        });
        shuttle.visible = false;
        trail.forEach((s) => (s.visible = false));
      } else {
        cast[0].root.rotation.y = PI;
        cast[0].root.position.x = doubles ? -1.45 : -0.99;
        rally(max(0, gameTime - (S.motion ? 0.85 : 0)), S);
      }
    } else {
      trail.forEach((s) => (s.visible = false));
      hero.root.visible = true;
      hero.root.position.set(0, 0, -4.2);
      spin += (drag - spin) * min(1, dt * 13);
      if (grab === null) drag *= Math.exp(-dt * 1.1);
      hero.root.rotation.y = 0.2 + spin - 0.74 * reveal;
      const cycle = tm % 12;
      const act = view === 'training' ? (tm % 3.5) - 1.5 : cycle - 7.25;
      const weight = S.motion ? smooth((0.93 - abs(act)) / 0.31) : 0;
      pose(
        hero,
        tm,
        act * 0.81 + 0.5,
        weight,
        view === 'training' ? ['clear', 'drive', 'lift', 'lift', 'drive'][S.drill] : 'drive',
        mx * 0.2,
      );
    }
    if (rigs[idx]?.fabric) rigs[idx].fabric.color.setHex(palette[S.gear]).multiplyScalar(1.65);
    let target = [0.48, 0.81, 3.12, 0.805, 0.405, 0, 33, -4.2];
    if (view === 'match' || view === 'training') target = [-0.62, 1.27, 3.6, 0.89, 0.525, 0, 33, -4.2];
    if (view === 'settings') target = [0.88, 1.25, 3.4, 0.94, 0.64, 0, 34, -4.2];
    if (view === 'player' || view === 'bot' || view === 'kit' || view === 'profile')
      target = [-0.17, 1.29, 2.29, 1.1, 0.5, -0.04, 32, -4.2];
    if (wide) target = [view === 'social' ? -1.16 : 1.05, 3.05, 7.6, 1.08, 0.42, 0, 38, -2.1];
    if (width < 981 && view !== 'home' && !live) target[4] = 0.64;
    if (port && !live) {
      target[4] = 0;
      target[5] = view === 'home' ? (height < 700 ? 0.44 : 0.34) : 0.48;
      target[2] = view === 'home' ? (height < 700 ? 6.9 : 5.8) : 5.1;
      target[3] = 0.87;
    }
    if (live)
      target = [
        [
          0.22 * sin(gameTime * 0.62),
          3.85 + sin(gameTime * 0.54) * 0.74,
          10.95,
          0.94,
          0,
          0,
          port ? 66 : 40,
          0,
        ],
        [1.22 + 0.22 * sin(gameTime * 0.6), 2.1, 10, 1.35, 0, 0, port ? 105 : 48, 0],
        [0.14 * sin(gameTime * 0.6), 13, 3.7, 0.94, 0, 0, port ? 78 : 61, 0],
      ][S.angle];
    if (live && !S.motion)
      target = [
        [0, 4, 11, 0.94, 0, 0, port ? 66 : 40, 0],
        [1.22, 2.1, 10, 1.35, 0, 0, port ? 105 : 48, 0],
        [0, 13, 3.7, 0.94, 0, 0, port ? 78 : 61, 0],
      ][S.angle];
    if (live && width < 980 && height > width) target[2] += 1;
    const a = S.motion ? smooth(elapsed / (live ? 1.04 : 0.77)) : 1;
    current = target.map((v, j) => start[j] + (v - start[j]) * a);
    let [angle, y, rad, ty, ox, oy, fov, pz] = current;
    if (S.motion) {
      angle += 0.15 * sin(tm * 0.5236) + mx * 0.004 * S.aim;
      y += 0.055 * sin(tm * 0.86) + my * 0.003 * S.aim * (S.invert ? -1 : 1);
      rad += 0.068 * cos(tm * 0.75) + reveal * 0.24;
    }
    if (!live && width / height < 1.37 && width / height >= 0.87 && view === 'home') ox = 0.5;
    cam.position.set(-sin(angle) * rad, y, pz - cos(angle) * rad);
    cam.lookAt(0, ty, pz);
    cam.aspect = aspect;
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -ox;
    cam.projectionMatrix.elements[9] = -oy;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    spots.forEach(({ beam, star, light, flare }, i) => {
      beam.rotation.z = 0.95 * sin(tm * 0.59 + i * 2.4);
      light.material.opacity = S.fx ? 0.43 + 0.085 * sin(tm + i * 1.57) : 0.08;
      star.material.opacity = S.fx ? 0.78 + 0.22 * sin(tm + i) : 0.5;
      flare.material.opacity = S.fx ? 0.65 + 0.28 * cos(tm * 1.9 + i) : 0.18;
    });
    flashes.forEach((s, i) => {
      s.material.opacity = S.fx ? pow(max(0, cos(tm * (1.3 + (i % 6) * 0.42) + i * 4.2)), 42) : 0;
    });
    glints.forEach((s, i) => (s.material.opacity = 0.265 + 0.12 * cos(tm + i)));
    dust.visible = !!S.fx;
    dust.rotation.y = tm * 0.04;
    dust.position.y = sin(tm * 0.7) * 0.42;
    bandTex.offset.x = tm * 0.03333333;
    if (live) {
      r.autoClear = true;
      sceneBack.background = world.fog.color;
      r.render(sceneBack, cam);
      r.autoClear = false;
      r.render(world, cam);
    } else {
      const bh = Math.round(canvas.height * 0.92),
        bw = Math.round(canvas.width * 0.92);
      if (buffer.width !== bw || buffer.height !== bh) buffer.setSize(bw, bh);
      shader.uniforms.texel.value.set(1 / bw, 1 / bh);
      shader.uniforms.amount.value = (bh / 620) * (wide ? 0.32 : 1.16) * (1.75 - 0.75 * a);
      r.autoClear = true;
      r.setRenderTarget(buffer);
      r.render(sceneBack, cam);
      r.setRenderTarget(null);
      r.render(backPass, blit);
      r.autoClear = false;
      r.render(world, cam);
    }
  }

  await player(0);
  const t0 = performance.now();

  let snap = '',
    prevTime = 0;
  const frame = (time) => {
    if (stopped()) return;
    const st = state;
    if (!document.hidden && time - prevTime >= 14) {
      const next = JSON.stringify(st) + innerWidth + ':' + innerHeight + ':' + drag;
      if (st.motion || st.view === 'play' || snap !== next) {
        draw(time - t0);
        snap = next;
        prevTime = time;
      }
    }
    requestAnimationFrame(frame);
  };
  draw(0);
  document.body.classList.add('lit');
  requestAnimationFrame(frame);
  await Promise.all([1, 2, 3].map(player));
  if (state.view === 'play' || state.player || state.view === 'bot') prev = '';
  snap = '';
}
