// How far the free hand reaches towards the floor in the dive, old and new model (model millimetres, forearm space).
async (page) => {
  await page.goto('http://localhost:5181/badminton/work/3d/characters-01/tools/blank.html');
  return page.evaluate(async () => {
    const THREE = await import('/badminton/node_modules/.vite/deps/three.js').catch(() => import('/node_modules/three/build/three.module.js'));
    const [{ loadCharacter }, { ATHLETE_RIG_DEF }, { createPose }, { locomotionPose }, { config }] = await Promise.all(
      ['player/CharacterLoader', 'player/ChibiRig', 'player/Pose', 'player/poses/Locomotion', 'game/GameConfig'].map(p => import('/badminton/src/' + p + '.ts')));
    const out = [], V = (x, y, z) => new THREE.Vector3(x, y, z), W = 'models/';
    const { getUpTime, downShare } = config.dive;
    const frames = [...[0, .25, .5, .75, 1].map(t => ['down', t * getUpTime * downShare]), ...[0, 4, 8, 12, 16, 20, 24].map(i => ['getUp', i / 24 * getUpTime * (1 - downShare)])];
    for (const url of ['work/3d/characters-01/baseline/athlete-old.glb', 'work/3d/characters-01/export/athlete.glb']) {
      const { rig } = await loadCharacter('/badminton/' + url, ATHLETE_RIG_DEF), rows = [];
      const m = rig.pivots.elbowL.getObjectByName('Forearm_L').children[0], at = m.geometry.attributes.position;
      for (const [lunge, actionT] of frames) {
        rig.apply(locomotionPose({ localVel: V(0, 0, 0), speed: 0, grounded: true, vy: 0, landingT: Infinity, time: 0, lunge, actionT }, createPose()));
        rig.pivots.root.updateWorldMatrix(true, true);
        const y = i => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).y;
        let low = 1e9, k = 0; for (let i = 0; i < at.count; i++) if (y(i) < low) low = y(k = i);
        const e = m.matrixWorld.elements, d = V(-e[1], -e[5], -e[9]).normalize();
        const o = V(0, 0, 0); m.localToWorld(o); const palm = m.localToWorld(V(.157, .48, .03));
        rows.push([lunge, +low.toFixed(4), 'palm', +palm.y.toFixed(3), 'dir', d.toArray().map(v => +v.toFixed(2)).join(), 'at', [at.getX(k), at.getY(k), at.getZ(k)].map(v => Math.round(v * 1000)).join()].join(' '));
      }
      out.push(url, ...rows);
    }
    return out;
  });
}
