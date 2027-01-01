async (page) => {
  await page.goto('http://localhost:5181/badminton/work/3d/characters-01/tools/poses.html?model=models/athlete.glb&view=front');
  await page.waitForFunction(() => document.title === 'ready');
  return page.evaluate(async () => {
    const B = '/badminton/src/player/';
    const T = await import('/badminton/.scratch/local-online/vite-cache/deps/three.js?v=d0e22370').catch(() => null);
    const { loadCharacter } = await import(B + 'CharacterLoader.ts'), { ATHLETE_RIG_DEF } = await import(B + 'ChibiRig.ts');
    const { createPose } = await import(B + 'Pose.ts'), S = await import(B + 'poses/Swings.ts'), L = await import(B + 'poses/Locomotion.ts');
    const { root, rig } = await loadCharacter('/badminton/models/athlete.glb', ATHLETE_RIG_DEF);
    const V = T.Vector3, out = { parts: {}, racket: [rig.racket.position.toArray(), rig.racket.quaternion.toArray(), rig.racket.scale.toArray()], arm: [] };
    root.traverse(o => { if (o.isMesh) (out.parts[o.parent.name] ??= []).push([o.name, o.material.name, o.geometry.index.count / 3]); });
    const push = (name, pose) => { rig.apply(pose); root.updateMatrixWorld(true);
      const a = rig.pivots.elbowR.getWorldPosition(new V()); const d = rig.racket.worldToLocal(a).normalize(); out.arm.push([name, ...d.toArray().map(x => +x.toFixed(2))]); };
    const c = (v, o = {}) => ({ localVel: v, speed: v.length(), distance: .3, grounded: true, vy: 0, landingT: Infinity, time: 0, lunge: 'none', ...o });
    push('ready', L.locomotionPose(c(new V()), createPose())); push('run', L.locomotionPose(c(new V(0, 0, -5)), createPose()));
    for (const [f, h, s] of [['overhead', 'fore', 'halfSmash'], ['side', 'fore', 'drive'], ['side', 'back', 'drive'], ['under', 'fore', 'lift'], ['under', 'back', 'lift']])
      for (const t of [.1, .3, .5, .7, .9]) push(f + h + t, S.swingPose(f, h, t, .7, new V(), createPose(), 0, s));
    push('serve', S.servePose(false, .3, createPose()));
    return JSON.stringify(out);
  });
}
