/** Position the edit dialog inside the area not covered by the on-screen keyboard. */
export function editViewportGeometry(layoutHeight: number, visualHeight?: number, visualTop?: number) {
  const height = Math.max(1, Math.floor(Math.min(layoutHeight, visualHeight ?? layoutHeight)));
  return { height, top: Math.max(0, visualTop ?? 0) };
}

/** Return the amount to scroll only the editable fields, leaving the footer visible. */
export function focusedFieldScrollDelta(fieldTop: number, fieldBottom: number, visibleTop: number, visibleBottom: number) {
  if (fieldTop < visibleTop || fieldBottom - fieldTop > visibleBottom - visibleTop) return fieldTop - visibleTop;
  if (fieldBottom > visibleBottom) return fieldBottom - visibleBottom;
  return 0;
}

export function bindEditViewport(backdrop: HTMLDivElement, fields: HTMLDivElement) {
  const viewport = window.visualViewport;
  let frame = 0;
  const revealFocusedField = () => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !fields.contains(active)) return;
    const bounds = fields.getBoundingClientRect();
    const field = active.getBoundingClientRect();
    const margin = Math.min(8, fields.clientHeight / 4);
    fields.scrollTop += focusedFieldScrollDelta(field.top, field.bottom, bounds.top + margin, bounds.bottom - margin);
  };
  const scheduleReveal = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(revealFocusedField);
  };
  const resize = () => {
    const { height, top } = editViewportGeometry(window.innerHeight, viewport?.height, viewport?.offsetTop);
    backdrop.style.setProperty("--edit-viewport-height", height + "px");
    backdrop.style.setProperty("--edit-viewport-top", top + "px");
    backdrop.dataset.compact = String(height < 340);
    scheduleReveal();
  };
  resize();
  window.addEventListener("resize", resize);
  viewport?.addEventListener("resize", resize);
  viewport?.addEventListener("scroll", resize);
  fields.addEventListener("focusin", scheduleReveal);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    viewport?.removeEventListener("resize", resize);
    viewport?.removeEventListener("scroll", resize);
    fields.removeEventListener("focusin", scheduleReveal);
    backdrop.style.removeProperty("--edit-viewport-height");
    backdrop.style.removeProperty("--edit-viewport-top");
    delete backdrop.dataset.compact;
  };
}
