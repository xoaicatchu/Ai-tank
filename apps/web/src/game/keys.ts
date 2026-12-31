const NAMES: Record<number, string> = { 13: 'Enter', 27: 'Escape', 32: 'Space', 33: 'PageUp', 34: 'PageDown', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 107: 'NumpadAdd', 109: 'NumpadSubtract', 187: 'Equal', 189: 'Minus' };
/** The key that was pressed. Programs for typing Vietnamese on Windows and on-screen keyboards may send keys again themselves, and those arrive without a `code`. */
export const codeOf = (e: Pick<KeyboardEvent, 'code' | 'keyCode'>): string => {
  if (e.code) return e.code; const k = e.keyCode;
  return NAMES[k] ?? (k >= 65 && k <= 90 ? `Key${String.fromCharCode(k)}` : k >= 48 && k <= 57 ? `Digit${k - 48}` : '');
};
