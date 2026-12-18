'use strict';
// Theme show: auto-cycles scenes from the newer themes with crossfades.
(function () {
  const M = window.Mapper;
  const { def } = M;
  const { resolveParams } = M.util;
  const { scratch } = M.fx;

  const PLAYLISTS = {
    halloween: [['hw-night'], ['hw-pumpkin'], ['hw-ghosts'], ['hw-eyes'], ['hw-pumpkin', { face: 'scary' }]],
    newyear: [['hol-fireworks', { colors: 'gold' }], ['dim-tunnel', { color: 'gold' }], ['hol-fireworks', { pace: 'finale' }]],
    july4: [['hol-fireworks', { colors: 'usa' }], ['dim-cascade', { color: 'red' }], ['hol-fireworks', { colors: 'usa', pace: 'finale' }]],
    valentine: [['hol-hearts'], ['hol-hearts', { background: 'red' }], ['dim-tunnel', { color: 'magenta', speed: 'slow' }]],
    autumn: [['hol-leaves'], ['nat-fire'], ['hol-leaves', { amount: 'heavy' }]],
    nature: [['nat-waterfall'], ['nat-aquarium'], ['nat-aurora'], ['nat-fire'], ['nat-waterfall', { style: 'full' }]],
    illusions: [['dim-room'], ['dim-shatter'], ['dim-cubes'], ['dim-terrain'], ['dim-tunnel'], ['dim-ripple'], ['dim-build'], ['dim-vortex'], ['dim-spincube'], ['dim-warp'], ['dim-room', { style: 'plain' }], ['dim-flip'], ['dim-cubes', { color: 'mono', motion: 'random' }]],
    boxes: [['dim-light'], ['dim-scan'], ['dim-edges'], ['dim-flip', { size: 'large' }], ['dim-fill'], ['dim-build'], ['dim-cascade'], ['dim-light', { material: 'wood' }], ['dim-fill', { liquid: 'lava', sync: 'stagger' }]],
    art: [['art-vangogh'], ['art-monet'], ['art-hokusai'], ['art-kandinsky'], ['art-mondrian'], ['art-klee'], ['art-davinci'], ['art-monet', { light: 'sunset' }]],
    arcade: [['arc-marquee'], ['arc-bricks'], ['arc-runner'], ['arc-snake'], ['arc-shooter'], ['arc-rally']],
  };
  PLAYLISTS.everything = Object.values(PLAYLISTS).flat();

  function drawScene(ctx, w, h, t, info, [id, over]) {
    const d = M.CONTENT[id];
    if (!d) return;
    ctx.save();
    d.draw(ctx, w, h, t, { ...info, params: resolveParams(d, over) });
    ctx.restore();
  }

  def('show-themes', 'Theme show (auto-cycle)', 'Shows', (ctx, w, h, t, info) => {
    const p = info.params;
    const list = PLAYLISTS[p.playlist] || PLAYLISTS.illusions;
    const dur = Math.max(5, +p.seconds || 20);
    const fade = Math.min(2, dur * 0.15);
    const pos = t / dur + (p.sync === 'stagger' ? info.index : 0);
    const k = Math.floor(pos);
    const into = (pos - k) * dur;
    const at = (n) => list[((n % list.length) + list.length) % list.length];
    drawScene(ctx, w, h, t, info, at(k));
    if (into < fade && list.length > 1) {
      const s = scratch('theme-show', w, h);
      drawScene(s.ctx, w, h, t, info, at(k - 1));
      ctx.globalAlpha = 1 - into / fade;
      ctx.drawImage(s.canvas, 0, 0);
      ctx.globalAlpha = 1;
    }
  }, true, {
    params: [
      { key: 'playlist', label: 'Playlist', type: 'select', default: 'illusions', options: [
        ['illusions', '3D illusions (walls)'], ['boxes', '3D illusions (boxes)'], ['halloween', 'Halloween'], ['newyear', 'New Year'],
        ['july4', 'July 4th'], ['valentine', "Valentine's"], ['autumn', 'Autumn / Thanksgiving'], ['nature', 'Nature'], ['art', 'Art gallery'], ['arcade', 'Arcade'], ['everything', 'Everything'],
      ] },
      { key: 'seconds', label: 'Seconds per scene', type: 'number', min: 5, max: 120, step: 1, default: 20 },
      { key: 'sync', label: 'Surfaces', type: 'select', default: 'sync', options: [['sync', 'Change together'], ['stagger', 'Different scene each']] },
    ],
  });
})();
