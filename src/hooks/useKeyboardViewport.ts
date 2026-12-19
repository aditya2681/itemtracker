import { useEffect } from 'react';

export function useKeyboardViewport() {
 useEffect(() => {
  const viewport = window.visualViewport;
  if (!viewport) return;
  let width = window.innerWidth;
  let fullHeight = Math.max(window.innerHeight, viewport.height);
  let frame = 0;
  const update = () => {
   const currentWidth = window.innerWidth;
   if (Math.abs(currentWidth - width) > 1) {
    width = currentWidth;
    fullHeight = Math.max(window.innerHeight, viewport.height);
   }
   const active = document.activeElement;
   const editing = active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && !active.readOnly && !active.disabled && !['button', 'checkbox', 'radio', 'file', 'date', 'time', 'color', 'range', 'submit', 'reset'].includes(active.type)) || (active instanceof HTMLElement && active.isContentEditable);
   if (!editing) fullHeight = Math.max(window.innerHeight, viewport.height);
   else fullHeight = Math.max(fullHeight, window.innerHeight, viewport.height);
   const obscured = fullHeight - viewport.height;
   document.documentElement.classList.toggle('keyboard-open', editing && viewport.scale <= 1.05 && obscured > Math.max(150, fullHeight * 0.2));
  };
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  update();
  return () => {
   cancelAnimationFrame(frame);
   viewport.removeEventListener('resize', schedule);
   viewport.removeEventListener('scroll', schedule);
   window.removeEventListener('resize', schedule);
   document.removeEventListener('focusin', schedule);
   document.removeEventListener('focusout', schedule);
   document.documentElement.classList.remove('keyboard-open');
  };
 }, []);
}
