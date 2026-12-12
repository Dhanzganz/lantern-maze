// Keyboard + mouse input. Pure mapping; the game owns the state.
import { DIRS } from './maze.js';

const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

// handlers: { move(dir), pause(), restart(), torch(), mute(), click(cell) }
export function bindInput(canvas, handlers) {
  const onKey = (e) => {
    if (e.code === 'Space') { e.preventDefault(); handlers.torch(); return; }
    if (e.code === 'KeyP') { handlers.pause(); return; }
    if (e.code === 'KeyR') { handlers.restart(); return; }
    if (e.code === 'KeyM') { handlers.mute(); return; }
    const d = KEY_DIRS[e.code];
    if (d) {
      e.preventDefault();
      if (!e.repeat) handlers.move(d);
      else handlers.move(d); // held key keeps walking
    }
  };
  window.addEventListener('keydown', onKey);

  const onClick = (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);
    handlers.click(px, py);
  };
  canvas.addEventListener('click', onClick);

  return () => {
    window.removeEventListener('keydown', onKey);
    canvas.removeEventListener('click', onClick);
  };
}
