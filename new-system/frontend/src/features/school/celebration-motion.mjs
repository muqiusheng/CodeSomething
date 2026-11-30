export function celebrationBurst(width, height, preview, random = Math.random) {
  const count = preview ? 216 : 288;
  const gravity = height * 1.18;
  const spread = Math.min(1.65, Math.max(1.05, width / height));
  const particles = Array.from({length: count}, (_, index) => {
    const side = index % 2 === 0 ? 1 : -1;
    const origin = Math.min(14, width * .018);
    const rise = random();
    const lowRibbon = index % 5 === 0;
    const peak = height * (lowRibbon ? .13 + rise * .19 : .59 + rise * .29);
    return {
      x: side === 1 ? origin : width - origin,
      vx: side * width * (.15 + random() * .55) * (1 + (spread - 1.05) * .12),
      vy: -Math.sqrt(2 * gravity * peak),
      size: 10 + random() * 8,
      angle: random() * Math.PI * 2,
      spin: (random() - .5) * 14,
      flip: 5 + random() * 8,
      delay: (index >= count * .75 ? .18 : 0) + random() * .085,
    };
  });
  return {gravity, drag: .62 + .16 / spread, particles};
}
