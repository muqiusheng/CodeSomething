import test from 'node:test';
import assert from 'node:assert/strict';
import {celebrationBurst} from '../../src/features/school/celebration-motion.mjs';

test('both waves launch from both corners and scale to desktop and phone viewports', () => {
  for (const [width,height] of [[1280,800],[1440,900],[390,844]]) {
    let seed=42;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    const {gravity,drag,particles}=celebrationBurst(width,height,false,random);
    assert.equal(particles.length,288);
    assert.equal(celebrationBurst(width,height,true).particles.length,216);
    assert.ok(drag>0);
    for (const wave of [particles.slice(0,216),particles.slice(216)]) {
      assert.equal(wave.filter(p=>p.x<width*.03 && p.vx>0).length,wave.length/2);
      assert.equal(wave.filter(p=>p.x>width*.97 && p.vx<0).length,wave.length/2);
      assert.ok(wave.some(p=>p.vy*p.vy/(2*gravity)>=height*2/3));
    }
    const xs=particles.map(p=>p.x+p.vx*-Math.expm1(-drag)/drag);
    assert.ok(Math.max(...xs)-Math.min(...xs)>=width*2/3);
    assert.ok(particles.every(p=>p.size>=10 && p.size<=18 && p.delay<.27));
  }
});
