// Keyboard, mouse and touch: arrows/WASD to walk, H for a hint, P/Esc to
// pause, R to restart, M to mute, Enter to confirm screens, click buttons
// or a neighbouring cell, swipe to step. Held keys keep walking.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export function attachInput(canvas, handlers) {
  const held = new Set();
  let swipeStart = null;

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      if (!held.has(event.code)) {
        held.add(event.code);
        handlers.move(KEY_DIRS[event.code]);
      }
      handlers.hold(KEY_DIRS[event.code]);
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyH') handlers.action('hint');
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.action('pause');
    else if (event.code === 'KeyR') handlers.action('restart');
    else if (event.code === 'KeyM') handlers.action('mute');
    else if (event.code === 'Enter' || event.code === 'Space') handlers.action('confirm');
  });

  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (KEY_DIRS[event.code]) handlers.release(KEY_DIRS[event.code]);
  });

  canvas.addEventListener('pointerdown', (event) => {
    swipeStart = { x: event.clientX, y: event.clientY, time: performance.now() };
  });

  canvas.addEventListener('pointerup', (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.hypot(dx, dy) > 28) {
      handlers.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north'));
      return;
    }
    handlers.click(event.clientX, event.clientY);
  });
}
