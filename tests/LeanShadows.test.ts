import { ShaderChunk } from 'three';
import { expect, it } from 'vitest';
import { leanShadows } from '../src/court/Lighting';

// It rewrites three's own shader text: after an upgrade that words it differently, half a match would not compile.
it('rewrites every part of three\'s shadow filter it relies on', () => {
  const before = ShaderChunk.shadowmap_pars_fragment, turns = before.split('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;').length - 1;
  leanShadows();
  const after = ShaderChunk.shadowmap_pars_fragment;
  expect(turns).toBeGreaterThan(0);
  expect(after.match(/mat2 spin = /g)).toHaveLength(turns);
  expect(after.match(/\( spin \* vec2\(/g)).toHaveLength(5);
  expect(after).not.toMatch(/vogelDiskSample\( \d, \d, phi \)/);
  expect(ShaderChunk.lights_fragment_begin).toContain('dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap');
});
