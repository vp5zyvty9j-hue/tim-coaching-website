const toggle=document.querySelector('.menu-toggle');const menu=document.getElementById('mobileMenu');function closeMenu(){menu.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Menü öffnen');menu.setAttribute('aria-hidden','true')}toggle.addEventListener('click',()=>{const open=menu.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Menü schliessen':'Menü öffnen');menu.setAttribute('aria-hidden',String(!open))});menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open')){closeMenu();toggle.focus()}});window.matchMedia('(min-width:1101px)').addEventListener('change',e=>{if(e.matches)closeMenu()});function progress(){const h=document.documentElement;document.getElementById('progressBar').style.width=`${h.scrollHeight>h.clientHeight?100*h.scrollTop/(h.scrollHeight-h.clientHeight):0}%`}window.addEventListener('scroll',progress,{passive:true});progress();
// Carry only a known public discipline across the package comparison. Never
// propagate form answers, identifiers or arbitrary query parameters.
if(document.body.classList.contains('topic')){
 const context={
  '/laufcoaching':'laufen','/schwimmcoaching':'schwimmen','/radsport-coaching':'rennrad',
  '/triathlon-coaching':'triathlon','/hybrid-coaching':'hybrid','/kraftcoaching':'kraft'
 };
 const comparing=location.pathname==='/coaching-pakete';
 const discipline=comparing?new URLSearchParams(location.search).get('sport'):context[location.pathname];
 if(Object.values(context).includes(discipline)){
  const selector=comparing?'a[href^="/?paket="],a[href="/#contact"],a[href="/#coaching-check"]':'a[href^="/coaching-pakete"]';
  for(const link of document.querySelectorAll(selector)){
   const url=new URL(link.href);
   url.searchParams.set('sport',discipline);
   link.href=url.href;
  }
 }
}
