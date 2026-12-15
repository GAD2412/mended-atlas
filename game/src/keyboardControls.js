/** Bind all keyboard controls (crosshair arrows, Tab, Enter, H, Z, P, R, N, M, 1-3). */
export function bindKeyboardControls(handlers) {
  function onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key;
    const step = e.shiftKey ? 40 : 18;

    if (key === 'ArrowLeft') {
      e.preventDefault();
      handlers.onMoveCrosshair?.(-step, 0);
    } else if (key === 'ArrowRight') {
      e.preventDefault();
      handlers.onMoveCrosshair?.(step, 0);
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      handlers.onMoveCrosshair?.(0, -step);
    } else if (key === 'ArrowDown') {
      e.preventDefault();
      handlers.onMoveCrosshair?.(0, step);
    } else if (key === 'Tab') {
      e.preventDefault();
      handlers.onSwitchPanel?.();
    } else if (key === 'Enter') {
      e.preventDefault();
      handlers.onSelectCrosshair?.();
    } else if (key === 'h' || key === 'H') {
      handlers.onHint?.();
    } else if (key === 'z' || key === 'Z') {
      handlers.onToggleLens?.();
    } else if (key === 'p' || key === 'P') {
      handlers.onTogglePause?.();
    } else if (key === 'r' || key === 'R') {
      handlers.onRestart?.();
    } else if (key === 'n' || key === 'N') {
      handlers.onNextPlate?.();
    } else if (key === 'm' || key === 'M') {
      handlers.onToggleMute?.();
    } else if (key === '1' || key === '2' || key === '3') {
      handlers.onSetZoom?.(Number(key));
    }
  }

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
