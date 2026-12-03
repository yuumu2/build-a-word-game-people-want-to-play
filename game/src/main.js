import {
  placeTile, returnTile, sendBack, serve, startShift, tick, typeLetter,
} from './game.js';
import { bindInput } from './input.js';
import { mulberry32 } from './random.js';
import { counterScreen, endScreen, frozenScreen, howToScreen, updatePatience } from './screens.js';

const root = document.querySelector('#game');
const params = new URLSearchParams(location.search);
const seed = (Number(params.get('seed') ?? 7) || 0) >>> 0;
const frozen = frozenScreen(params.get('shot'), seed);

if (frozen) {
  root.innerHTML = frozen.html;
  root.inert = true;
  if (frozen.shift) updatePatience(root, frozen.shift);
} else {
  boot();
}

function boot() {
  let shift;
  let previousFrame;
  let frameId;
  let displayedOrder;

  function render() {
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const sameOrder = shift?.order && shift.order === displayedOrder;
    root.innerHTML = !shift ? howToScreen() : shift.order ? counterScreen(shift) : endScreen(shift);
    if (shift?.order) updatePatience(root, shift);
    if (focused) {
      const { action, value } = focused.dataset;
      const counterpart = action === 'place' ? 'return' : action === 'return' ? 'place' : action;
      const buttons = sameOrder ? [...root.querySelectorAll('button:enabled')] : [];
      const replacement = buttons.find(button => button.dataset.action === action && button.dataset.value === value)
        ?? buttons.find(button => button.dataset.action === counterpart && button.dataset.value === value);
      (replacement ?? root.querySelector('h1[tabindex]'))?.focus({ preventScroll: true });
    }
    displayedOrder = shift?.order;
  }

  function frame(timestamp) {
    if (previousFrame !== undefined && tick(shift, timestamp - previousFrame)) render();
    if (!shift.order) {
      frameId = undefined;
      return;
    }
    updatePatience(root, shift);
    previousFrame = timestamp;
    frameId = requestAnimationFrame(frame);
  }

  function begin(nextSeed) {
    if (frameId !== undefined) cancelAnimationFrame(frameId);
    previousFrame = undefined;
    shift = startShift(nextSeed);
    render();
    frameId = requestAnimationFrame(frame);
  }

  bindInput(root, (action, value) => {
    if (!shift && action === 'start') {
      begin(seed);
      return true;
    }
    if (shift && !shift.order && (action === 'next' || action === 'replay')) {
      const nextSeed = action === 'next' ? Math.floor(mulberry32(shift.seed)() * 4294967296) : shift.seed;
      begin(nextSeed === shift.seed && action === 'next' ? (nextSeed + 1) >>> 0 : nextSeed);
      return true;
    }
    if (!shift?.order) return false;

    const actions = {
      place: () => placeTile(shift, Number(value)),
      return: () => returnTile(shift, Number(value)),
      letter: () => typeLetter(shift, value),
      undo: () => returnTile(shift, shift.placed.at(-1)),
      clear: () => {
        shift.placed = [];
        return true;
      },
      serve: () => serve(shift),
      skip: () => sendBack(shift),
    };
    if (actions[action]?.()) {
      render();
      if (!shift.order && frameId !== undefined) {
        cancelAnimationFrame(frameId);
        frameId = undefined;
      }
    }
    return action in actions;
  });
  render();
}
