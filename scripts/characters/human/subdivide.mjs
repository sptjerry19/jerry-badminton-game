// Rounds off the skin where the camera comes close: one Catmull–Clark step over the quads of the base mesh.

/**
 * Faces, positions and bone rows with every quad that `pick` takes split in four. Vertices inside the picked part move to
 * the smooth surface; those on its edge stay, so that it still meets the coarse rest. `quads` are the corners
 * [vertex, uv] of the source, `bind` a dense row of weights per vertex. Pure: nothing passed in is changed.
 */
export function rounded({ at, uv, quads, bind }, pick) {
  const P = at.map(p => p), U = uv.map(p => p), B = bind.map(b => b), faces = [], taken = quads.filter(pick), rest = quads.filter(q => !taken.includes(q));
  const mean = (...ps) => ps[0].map((_, k) => ps.reduce((s, p) => s + p[k], 0) / ps.length), key = (a, b) => a < b ? a + '_' + b : b + '_' + a;
  const edges = new Map(), around = new Map(), outside = new Set();
  for (const q of rest) for (const [i] of q) outside.add(i);
  taken.forEach((q, f) => q.forEach(([a], k) => { const b = q[(k + 1) % q.length][0], e = key(a, b); (edges.get(e) ?? edges.set(e, { a, b, faces: [] }).get(e)).faces.push(f); (around.get(a) ?? around.set(a, { faces: [], edges: new Set() }).get(a)).faces.push(f); }));
  for (const [e, { a, b }] of edges) { around.get(a).edges.add(e); around.get(b).edges.add(e); }
  const centre = taken.map(q => mean(...q.map(([i]) => at[i]))), open = new Set();
  for (const e of edges.values()) if (e.faces.length !== 2) { open.add(e.a); open.add(e.b); }
  const middle = new Map(), corner = new Map();
  for (const [e, { a, b, faces: near }] of edges) { middle.set(e, P.length); P.push(near.length === 2 && !(outside.has(a) && outside.has(b)) ? mean(at[a], at[b], centre[near[0]], centre[near[1]]) : mean(at[a], at[b])); B.push(mean(bind[a], bind[b])); }
  const heart = taken.map((q, f) => { P.push(centre[f]); B.push(mean(...q.map(([i]) => bind[i]))); return P.length - 1; });
  for (const [i, { faces: near, edges: es }] of around) {
    if (outside.has(i) || open.has(i)) continue;
    const n = near.length, F = mean(...near.map(f => centre[f])), R = mean(...[...es].map(e => mean(at[edges.get(e).a], at[edges.get(e).b])));
    P[i] = at[i].map((p, k) => (F[k] + 2 * R[k] + (n - 3) * p) / n);
  }
  const half = (s, t) => { const e = key(s, t); let id = corner.get(e); if (id === undefined) { corner.set(e, id = U.length); U.push(mean(uv[s] ?? [0, 0], uv[t] ?? [0, 0])); } return id; };
  taken.forEach((q, f) => {
    const mid = U.length; U.push(mean(...q.map(([, t]) => uv[t] ?? [0, 0])));
    q.forEach(([a, s], k) => {
      const [b, t] = q[(k + 1) % q.length], [z, r] = q[(k + q.length - 1) % q.length], four = [[a, s], [middle.get(key(a, b)), half(s, t)], [heart[f], mid], [middle.get(key(z, a)), half(r, s)]];
      faces.push({ c: [four[0], four[1], four[2]], from: q }, { c: [four[0], four[2], four[3]], from: q });
    });
  });
  for (const q of rest) for (let k = 2; k < q.length; k++) faces.push({ c: [q[0], q[k - 1], q[k]], from: q });
  return { at: P, uv: U, faces, bind: B };
}
