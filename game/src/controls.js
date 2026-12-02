// EMBERFALL v4 — controls.
// One job: turn keyboard and mouse events into a clean per-frame snapshot.
// Keyboard-only play works too: moving sets the aim direction, SPACE fires.
// The mouse takes over aiming the moment it moves. P or Escape pauses.

export function bindControls(canvas) {
  const keys = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    firing: false,
    pressed: new Set(),
    // Aim: mouse position in arena pixels, or a keyboard direction.
    mouseX: canvas.width / 2,
    mouseY: 0,
    mouseUsed: false,
    keyAim: -Math.PI / 2,
    autopilot: false,
  };

  function refreshMove() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }
    state.moveX = x;
    state.moveY = y;
    // Keyboard-only aim: the keeper shoots where he walks.
    if (x !== 0 || y !== 0) state.keyAim = Math.atan2(y, x);
  }

  function trackMouse(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = (clientX - rect.left) * (canvas.width / rect.width);
    state.mouseY = (clientY - rect.top) * (canvas.height / rect.height);
    state.mouseUsed = true;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) state.pressed.add(event.code);
    keys.add(event.code);
    if (event.code === 'Space') state.firing = true;
    refreshMove();
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'Space') state.firing = false;
    refreshMove();
  });

  window.addEventListener('blur', () => {
    keys.clear();
    state.firing = false;
    refreshMove();
  });

  canvas.addEventListener('mousemove', (event) => trackMouse(event.clientX, event.clientY));
  canvas.addEventListener('mousedown', (event) => {
    trackMouse(event.clientX, event.clientY);
    state.firing = true;
    state.pressed.add('MouseClick');
  });
  window.addEventListener('mouseup', () => {
    // Mouse release only stops mouse firing; SPACE may still be held.
    if (!keys.has('Space')) state.firing = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Aim for this frame: mouse when it was used, else keyboard direction.
  state.aimAngle = function aimAngle(keeper) {
    if (state.autopilot && state.autoAim != null) return state.autoAim;
    if (state.mouseUsed) return Math.atan2(state.mouseY - keeper.y, state.mouseX - keeper.x);
    return state.keyAim;
  };

  return state;
}

// One-shot presses (R restart, M mute, P/Esc pause, click / Enter / Space).
export function takePress(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

export function clearPresses(input) {
  input.pressed.clear();
}
