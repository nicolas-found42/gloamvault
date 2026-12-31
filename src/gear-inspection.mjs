// A shared inspection surface: mouse/trackpad hover and keyboard focus preview;
// explicit Inspect pins it for touch. Inventory state is owned by the game.
function gearInspectionPosition(anchor, viewport, width, height) {
  const pad = 12, gap = 12;
  const w = Math.min(width, Math.max(0, viewport.width - pad * 2));
  const h = Math.min(height, Math.max(0, viewport.height - pad * 2));
  const preferred = anchor.right + gap + w <= viewport.width - pad ? anchor.right + gap : anchor.left - gap - w;
  return { left: Math.max(pad, Math.min(preferred, viewport.width - w - pad)), top: Math.max(pad, Math.min(anchor.top, viewport.height - h - pad)) };
}
function installGearInspection({ root, screen, resolve, render, onAction = () => {}, doc = document, win = window }) {
  const panel = doc.createElement('section');
  panel.className = 'gv-gear-popover'; panel.hidden = true;
  panel.setAttribute('aria-label', 'Item inspection'); panel.setAttribute('role', 'region');
  root.appendChild(panel);
  let current = null, anchor = null, pinned = false, timer = null, restoring = false, suppressHoverUntil = 0;
  const now = () => win.performance?.now?.() ?? Date.now();
  const isDocked = () => pinned && screen.dataset?.kind === 'market' && (win.visualViewport?.width || win.innerWidth) >= 1100;
  const cancel = () => { if (timer !== null) win.clearTimeout(timer); timer = null; };
  const close = (restore = false) => {
    cancel(); if (restore) suppressHoverUntil = now() + 350; const previous = anchor; panel.hidden = true; current = null; anchor = null; pinned = false;
    if (restore && previous?.isConnected) { restoring = true; previous.focus?.({ preventScroll: true }); restoring = false; }
  };
  const place = () => {
    if (!anchor?.isConnected) { close(); return; }
    panel.dataset.inspectionLayout = isDocked() ? 'docked' : pinned ? 'sheet' : 'popover';
    // Pinned sheets/docks use stable CSS placement. They should not jump to an
    // item's old rectangle after reserving space beside the market shelf.
    if (pinned) { panel.style.left = ''; panel.style.top = ''; return; }
    const view = win.visualViewport;
    const pos = gearInspectionPosition(anchor.getBoundingClientRect(), {width:view?.width || win.innerWidth,height:view?.height || win.innerHeight}, panel.offsetWidth, panel.offsetHeight);
    panel.style.left = `${pos.left}px`; panel.style.top = `${pos.top}px`;
  };
  const show = (target, pin = false) => {
    if (pinned && !pin) return;
    const item = resolve(target); if (!item) return;
    cancel(); current = item; anchor = target; pinned = pin;
    panel.innerHTML = `${pin ? '' : '<p class="gv-inspection-hint">Click or tap the item for actions.</p>'}<button type="button" class="gv-mini gv-inspection-close" aria-label="Close item inspection">Close</button>${render(item)}`;
    for (const details of panel.querySelectorAll('details')) details.open = true;
    panel.dataset.inspectionMode = pin ? 'pinned' : 'preview';
    panel.hidden = false; place();
    if (pin) panel.querySelector('button')?.focus({preventScroll:true});
  };
  const targetOf = event => {
    // Actions are deliberately excluded: moving toward Sell/Equip must not
    // summon a comparison panel over the item the player is working with.
    const trigger = event.target?.closest?.('[data-inspect-item],[data-review-pack],[data-review-equipped],.gv-item-heading');
    return trigger?.closest?.('[data-item-uid]') || trigger || null;
  };
  const hideSoon = () => { if (!panel.hidden && !pinned && timer === null) { timer = win.setTimeout(() => close(), 180); } };
  screen.addEventListener('pointerover', event => { if (event.pointerType !== 'mouse' || now() < suppressHoverUntil) return; const target=targetOf(event); if (target && !target.contains(event.relatedTarget)) show(target); else if (!target) hideSoon(); });
  screen.addEventListener('pointerout', event => { const target=targetOf(event); if (target && !target.contains(event.relatedTarget) && !panel.contains(event.relatedTarget)) hideSoon(); });
  screen.addEventListener('focusin', event => { if (restoring) return; const target=targetOf(event); if (target) show(target); else hideSoon(); });
  screen.addEventListener('focusout', event => { if (!anchor?.contains(event.relatedTarget) && !panel.contains(event.relatedTarget)) hideSoon(); });
  screen.addEventListener('click', event => { const target=event.target?.closest?.('[data-inspect-item]'); if (target) { event.preventDefault(); event.stopPropagation(); show(target,true); } });
  doc.addEventListener('pointermove', event => { if (!panel.hidden && !pinned && event.pointerType === 'mouse') { if (targetOf(event) === anchor) cancel(); else hideSoon(); } }, true);
  screen.addEventListener('pointerleave', hideSoon);
  win.addEventListener('blur', () => close());
  panel.addEventListener('pointerenter', cancel); panel.addEventListener('pointerleave', hideSoon);
  panel.addEventListener('click', event => { if (event.target.closest?.('.gv-inspection-close')) close(true); else { const action=event.target.closest?.('[data-unequip],[data-wear],[data-drop]'); if(action) onAction(action); } });
  doc.addEventListener('pointerdown', event => {
    if (panel.hidden || panel.contains(event.target) || anchor?.contains(event.target)) return;
    // Keep the shelf width stable during a trade gesture. Its normal rerender
    // closes a stale inspection after the transaction, rather than moving a
    // Sell button between pointerdown and click.
    if (isDocked() && screen.contains(event.target)) return;
    close();
  }, true);
  win.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); event.stopImmediatePropagation(); close(true); } }, true);
  win.addEventListener('resize', () => close()); screen.addEventListener('scroll', () => { if (!isDocked()) close(); }, true);
  // Inventory re-renders must never leave stale gear floating over the next view.
  const observer = new MutationObserver(() => { if (!panel.hidden && (!anchor?.isConnected || screen.hidden)) close(); });
  observer.observe(screen, {childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  return { close, show, panel, get item() { return current; } };
}
