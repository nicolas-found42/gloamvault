/** Progressive enhancement for the visual development record. No game state is read. */
export function indexFromHash(hash, slides) {
  let id;
  try { id = decodeURIComponent(String(hash || '').replace(/^#/, '')); }
  catch { return 0; }
  const index = slides.findIndex(slide => slide.id === id);
  return index < 0 ? 0 : index;
}

export function swipeDirection(start, end) {
  if (!start || !end || end.time - start.time > 1200) return 0;
  const dx = end.x - start.x, dy = end.y - start.y;
  return Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx < 0 ? 1 : -1) : 0;
}

export function mountTimeline(doc, win) {
  const slides = [...doc.querySelectorAll('[data-story-slide]')];
  const previous = doc.querySelector('[data-previous]');
  const next = doc.querySelector('[data-next]');
  const count = doc.querySelector('[data-count]');
  const progress = doc.querySelector('[data-progress]');
  const announcement = doc.querySelector('[data-announcement]');
  const chooser = doc.querySelector('[data-chooser]');
  const links = [...doc.querySelectorAll('[data-slide-link]')];
  const stage = doc.querySelector('[data-story-stage]');
  if (!slides.length || !previous || !next || !stage) return null;
  let current = indexFromHash(win.location.hash, slides);
  let touch = null, suppressClickUntil = 0;

  function show(index, { announce = true, focus = false, scroll = false } = {}) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, n) => { slide.hidden = n !== current; });
    const active = slides[current];
    active.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    count.textContent = `${String(current + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
    progress.max = slides.length;
    progress.value = current + 1;
    progress.setAttribute('aria-label', `Slide ${current + 1} of ${slides.length}`);
    links.forEach(link => {
      if (link.getAttribute('href') === `#${active.id}`) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    if (announce) announcement.textContent = `Slide ${current + 1} of ${slides.length}: ${active.dataset.title}`;
    const heading = active.querySelector('h2');
    if (focus) heading?.focus({ preventScroll: true });
    if (scroll) {
      const reduceMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      heading?.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function navigate(index, { focus = false } = {}) {
    const bounded = Math.max(0, Math.min(slides.length - 1, index));
    if (bounded === current) {
      if (focus) show(current, { focus, scroll: true });
      return;
    }
    const target = new URL(win.location.href);
    target.hash = slides[bounded].id;
    win.history.pushState(null, '', target);
    show(bounded, { focus, scroll: true });
  }

  previous.addEventListener('click', () => navigate(current - 1));
  next.addEventListener('click', () => navigate(current + 1));
  links.forEach(link => link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const index = indexFromHash(link.hash || link.getAttribute('href'), slides);
    if (chooser) chooser.open = false;
    navigate(index, { focus: true });
  }));
  doc.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.target?.closest?.('input,textarea,select,[contenteditable],summary,dialog')) return;
    const destination = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }[event.key];
    if (destination === undefined) return;
    event.preventDefault();
    navigate(destination);
  });
  const restore = () => show(indexFromHash(win.location.hash, slides), { scroll: true });
  win.addEventListener('hashchange', restore);
  win.addEventListener('popstate', restore);

  stage.addEventListener('touchstart', event => {
    touch = null;
    if (event.touches.length !== 1 || event.target?.closest?.('button,input,textarea,select,summary')) return;
    touch = { x: event.touches[0].clientX, y: event.touches[0].clientY, time: Date.now() };
  }, { passive: true });
  stage.addEventListener('touchmove', event => {
    if (event.touches.length !== 1) touch = null;
  }, { passive: true });
  stage.addEventListener('touchcancel', () => { touch = null; }, { passive: true });
  stage.addEventListener('touchend', event => {
    if (!touch || event.touches.length || event.changedTouches.length !== 1) { touch = null; return; }
    const end = event.changedTouches[0];
    const direction = swipeDirection(touch, { x: end.clientX, y: end.clientY, time: Date.now() });
    touch = null;
    if (direction) {
      suppressClickUntil = Date.now() + 400;
      navigate(current + direction);
    }
  }, { passive: true });
  stage.addEventListener('click', event => {
    if (Date.now() < suppressClickUntil) { event.preventDefault(); event.stopPropagation(); }
  }, true);

  // Print CSS reveals the complete story; request its lazy images before printing.
  // Reading the record never changes the game or its saved character.
  win.addEventListener('beforeprint', () => {
    slides.forEach(slide => slide.querySelectorAll('img').forEach(img => { img.loading = 'eager'; }));
  });
  win.addEventListener('afterprint', () => show(current, { announce: false }));

  show(current, { announce: false, scroll: !!win.location.hash });
  doc.documentElement.dataset.enhanced = 'true';
  doc.querySelectorAll('[data-enhanced-controls]').forEach(control => { control.hidden = false; });
  return { show, navigate, get current() { return current; } };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') mountTimeline(document, window);
