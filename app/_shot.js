// test helper: optionally switch direction / theme from the query string, then click a second node
const qs=new URLSearchParams(location.search);
if(qs.get('theme'))document.documentElement.dataset.theme=qs.get('theme');
setTimeout(()=>{if(qs.get('mode')==='on')document.querySelector('[data-mode="on"]').click();},600);
setTimeout(()=>{const n=qs.get('then');if(n){const b=[...document.querySelectorAll('.row')].find(r=>r.textContent.startsWith(n));b&&b.click();}},1100);
