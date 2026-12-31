// Read-only visual comparisons. No game state, storage, network or animation.
export function setComparison(figure,value){
  const split=Math.max(0,Math.min(100,Number(value)||0));
  figure.querySelector('.compare-window').style.setProperty('--split',split+'%');
  const range=figure.querySelector('input[type="range"]');range.value=String(split);
  range.setAttribute('aria-valuetext',split+'% current keeper, '+(100-split)+'% painted study');
  figure.querySelector('output').textContent=split===100?'Current keeper':split===0?'Painted study':'Split view';
  for(const button of figure.querySelectorAll('[data-position]'))button.setAttribute('aria-pressed',String(Number(button.dataset.position)===split));
}
for(const figure of document.querySelectorAll('[data-comparison]')){
  const range=figure.querySelector('input[type="range"]');
  range.addEventListener('input',()=>setComparison(figure,range.value));
  for(const button of figure.querySelectorAll('[data-position]'))button.addEventListener('click',()=>setComparison(figure,button.dataset.position));
  setComparison(figure,50);
}
