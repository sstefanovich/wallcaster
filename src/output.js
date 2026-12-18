'use strict';
// Projector output window: renders whatever state the control window sends.
const renderer = new window.Mapper.Renderer(
  document.getElementById('gl'),
  document.getElementById('overlay'),
  'output',
);

window.api.onState((s) => {
  renderer.state = s;
  renderer.sel = s.selection || {};
});
window.api.outputReady();

function loop(t) {
  renderer.frame(t);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
