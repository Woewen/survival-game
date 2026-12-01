// Hollowlight — keyboard and mouse state. The game reads this, never the DOM
// events directly, so the same input works for a human player and for staging.

export const KEY_MOVE_UP = ['KeyW', 'ArrowUp'];
export const KEY_MOVE_DOWN = ['KeyS', 'ArrowDown'];
export const KEY_MOVE_LEFT = ['KeyA', 'ArrowLeft'];
export const KEY_MOVE_RIGHT = ['KeyD', 'ArrowRight'];

/** Fresh input state: which keys are held, where the mouse is, what was clicked. */
export function createInput() {
  return {
    held: new Set(),
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseClicked: false,
    mouseWorldX: 0,
    mouseWorldY: 0,
  };
}

/** Wire the canvas and window events into `input`. Returns a detach function. */
export function attachInput(input, canvas) {
  const onKeyDown = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.code);
    input.held.add(event.code);
  };
  const onKeyUp = (event) => {
    input.held.delete(event.code);
  };
  const onMouseMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  };
  const onMouseDown = (event) => {
    onMouseMove(event);
    input.mouseClicked = true;
  };
  const onBlur = () => {
    input.held.clear();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
  };
}

/** True while any of `codes` is held down. */
export function isHeld(input, codes) {
  return codes.some((code) => input.held.has(code));
}

/** True only on the frame the key went down (consumed by the caller). */
export function wasPressed(input, code) {
  return input.pressed.has(code);
}

/** Movement direction from the held keys, as a unit-ish vector. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (isHeld(input, KEY_MOVE_LEFT)) x -= 1;
  if (isHeld(input, KEY_MOVE_RIGHT)) x += 1;
  if (isHeld(input, KEY_MOVE_UP)) y -= 1;
  if (isHeld(input, KEY_MOVE_DOWN)) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

/** Clear the one-frame edges (pressed keys, clicks) at the end of a frame. */
export function endFrame(input) {
  input.pressed.clear();
  input.mouseClicked = false;
}
