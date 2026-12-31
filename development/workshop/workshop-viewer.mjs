// Presentation only. Filtering never reads or changes a saved game.
export function initialiseWorkshop(document) {
  const buttons = Array.from(document.querySelectorAll('[data-workshop-filter]'));
  const cards = Array.from(document.querySelectorAll('[data-workshop-card]'));
  const announcement = document.querySelector('[data-workshop-announcement]');
  if (!buttons.length || !cards.length) return;
  for (const button of buttons) button.addEventListener('click', () => {
    const status = button.dataset.workshopFilter;
    let count = 0;
    for (const card of cards) {
      card.hidden = status !== 'all' && card.dataset.status !== status;
      if (!card.hidden) count++;
    }
    for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
    if (announcement) announcement.textContent = `${count} ${count === 1 ? 'item' : 'items'} shown. ${button.dataset.label}.`;
  });
  document.querySelector('[data-workshop-filters]')?.removeAttribute('hidden');
}

if (typeof document !== 'undefined') initialiseWorkshop(document);
