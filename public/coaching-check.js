import {packages, sports, goals, levels, support, questions, recommend} from './coaching-logic.js';

const byId=id=>document.getElementById(id);
const form=byId('contactForm'), dialog=byId('coachingCheckDialog'), content=byId('coachingCheckContent');
const times=['Kein Training','Unter 1 Stunde','1–3 Stunden','4–6 Stunden','7–10 Stunden','Mehr als 10 Stunden'];
const params=new URLSearchParams(location.search);
const sport=params.get('sport'), preselected=packages.find(p=>p.slug===params.get('paket'));
const initial=Object.hasOwn(sports,sport)?[sport]:[];
const field=name=>form.elements.namedItem(name);
const choices=(name,items,multi=false)=>Object.entries(items).map(([key,label])=>
  '<label><input type="'+(multi?'checkbox':'radio')+'" name="'+name+'" value="'+key+'"><span>'+label+'</span></label>').join('');
const options=items=>'<option value="">Bitte auswählen</option>'+items.map(t=>'<option>'+t+'</option>').join('');
const selected=(parent,name)=>[...parent.querySelectorAll('input:checked')].filter(el=>el.name===name).map(el=>el.value);
function setSports(parent,values) {
  for(const input of parent.querySelectorAll('input[name="sport"]')) input.checked=values.includes(input.value);
}
function exclusive(event){
  if(event.target.name!=='sport'||!event.target.checked)return;
  for(const item of event.currentTarget.querySelectorAll('input[name="sport"]'))
    if(item!==event.target && (event.target.value==='ohne'||item.value==='ohne')) item.checked=false;
}
byId('inquirySports').innerHTML=choices('sport',sports,true);
field('Sporterfahrung').innerHTML=options(levels);
field('Trainingszeit').innerHTML=options(times);
form.addEventListener('change',exclusive);
content.addEventListener('change',exclusive);
const parts=[...form.querySelectorAll('[data-part]')];
let current=0, check=null, previous=null;
const busy=()=>form.getAttribute('aria-busy')==='true';
const back=byId('backStep'), next=byId('nextStep'), submit=form.querySelector('[type=submit]');
const labels={Vorname:'Vorname',Nachname:'Nachname',email:'E-Mail',Telefon:'Telefon',sport:'Sportarten',Sporterfahrung:'Niveau',Ziel:'Ziel',Wettkampf:'Wettkampf',Trainingszeit:'Zeit pro Woche',Einheiten:'Einheiten pro Woche',Trainingsumfang:'Umfang','Funnel-Antworten':'Weitere Check-Angaben',Paket:'Paket',Start:'Start','Weitere Angaben':'Anmerkungen'};
const packageLabel=value=>value==='Noch offen'?'Noch unsicher':value;
function review(){
  const box=byId('reviewInquiry');
  box.replaceChildren();
  parts.slice(0,4).forEach((p,i)=>{
    const edit=document.createElement('button');
    edit.type='button';edit.className='cc-link';edit.textContent=p.querySelector('h3').textContent+' ändern';
    edit.onclick=()=>showPart(i);box.append(edit);
    const list=document.createElement('dl');
    for(const key of new Set([...p.querySelectorAll('[name]')].map(el=>el.name))){
      const value=key==='sport'?selected(form,key).map(k=>sports[k]).join(', '):field(key).value.trim();
      if(!value)continue;
      const dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=labels[key]; dd.textContent=key==='Paket'?packageLabel(value):value;list.append(dt,dd);
    }
    box.append(list);
  });
  if(check)box.append('Ursprüngliche Empfehlung: '+packageLabel(check));
}
function showPart(i,focus=true){
  current=i;
  parts.forEach((el,j)=>el.hidden=i!==j);
  if(i===4)review();
  byId('stepNumber').textContent=i===4?'Zusammenfassung':'Schritt '+(i+1)+' von 4';
  form.querySelector('progress').value=i+1;
  back.hidden=!i;next.hidden=i===4;submit.hidden=i!==4;
  byId('formSuccess').classList.remove('show');
  if(focus){
    parts[i].querySelector('h3').focus({preventScroll:true});
    form.scrollIntoView({block:'start'});
  }
}
function validate(i){
  const first=parts[i].querySelector('input[name=sport]');
  if(first)first.setCustomValidity(selected(form,'sport').length?'':'Bitte wähle mindestens eine Option.');
  for(const el of parts[i].querySelectorAll('input,textarea,select')){
    if(el.required && el.type!=='select-one')el.value=el.value.trim();
    if(el.name==='Telefon')el.setCustomValidity(!el.value||/^[+()0-9 ./-]{6,32}$/.test(el.value)&&el.value.replace(/\D/g,'').length>=6?'':'Bitte überprüfe die Telefonnummer.');
    if(el.name==='email')el.setCustomValidity(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(el.value)?'':'Bitte gib eine vollständige E-Mail-Adresse ein.');
    if(!el.validity.valid){if(i!==current)showPart(i);el.reportValidity();return false;}
  }
  return true;
}
next.onclick=()=>{if(validate(current))showPart(current+1);};
back.onclick=()=>showPart(current-1);
form.addEventListener('submit',e=>{
  const reviewing=current===4;
  if(!reviewing||![0,1,2,3].every(validate)){
    e.preventDefault();e.stopImmediatePropagation();
    if(!reviewing)next.click();
  }
},true);
form.addEventListener('formdata',({formData:d})=>{
  d.set('Ausdauersportart',selected(form,'sport').map(k=>sports[k]).join(', '));
  if(check){
    d.set('Coaching-Check','Abgeschlossen');
    d.set('Beste Übereinstimmung',check);
    d.set('Gewähltes Funnel-Paket',field('Paket').value);
  }
});
for(const link of document.querySelectorAll('[data-package]')) link.addEventListener('click',()=>{
  if(busy())return;
  field('Paket').value=link.dataset.package;
  showPart(0,false);
});
setSports(form, initial);
if(preselected)field('Paket').value=preselected.name;
showPart(0,false);next.disabled=false;

const titles=['Welche Sportarten betreibst du?','Was möchtest du erreichen?','Wo stehst du heute?','Dein Training heute','Wie viel Zeit hast du?','Welche Betreuung möchtest du?'];
let step=0, answers={sport:initial}, details={};
function questionsHtml(){
  return questions(answers.sport).map(([key,items])=>
    '<fieldset><legend>'+sports[key]+'</legend><div class="form-row">'+items.map((label,i)=>{
      const name=key+i;
      const input=name==='triathlon1'?'<select name="'+name+'">'+options(['Sprintdistanz','Olympische Distanz','Mitteldistanz','Langdistanz','Noch offen'])+'</select>':'<input name="'+name+'" maxlength="80">';
      return '<label>'+label+input+'</label>';
    }).join('')+'</div></fieldset>').join('');
}
function render(){
  const result=step===6;
  const {plan,reason}=recommend(answers.care,answers.sport);
  let body='';
  if(result){
    body='<p id="reason"></p>';
    if(plan)body+='<h3>'+plan.name+' · CHF '+plan.price+' pro Monat</h3><ul>'+plan.features.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
    else body+='<p>Basic umfasst Ausdauer, Basic Plus ergänzt Kraft und Premium zusätzlich Ernährung. Kraftplan und Ernährung sind auch einzeln möglich.</p>';
    body+='<a class="cc-link" target="_blank" rel="noopener" href="/coaching-pakete'+(plan?'#'+plan.slug:'')+'">Paketdetails ansehen</a>';
  }else if(step===3)body='<p>Alle Angaben sind freiwillig. Lass unbekannte Werte einfach leer.</p>'+questionsHtml();
  else if(step===4)body='<label>Pro Woche<select name="time">'+options(times)+'</select></label><label>Einheiten pro Woche (optional)<input name="count" type="number" min="0" max="40" inputmode="numeric"></label>';
  else {
    const [name,items,multi]=[
      ['sport',sports,true],['goal',Object.fromEntries(goals.map(g=>[g,g])),true],['level',Object.fromEntries(levels.map(g=>[g,g]))],null,null,['care',support]
    ][step];
    body=(multi?'<p>Mehrfachauswahl möglich.</p>':'')+'<div class="choices">'+choices(name,items,multi)+'</div>';
    if(step===1)body+='<label>Dein Ziel in eigenen Worten (optional)<input name="custom" maxlength="250"></label>';
    if(step===5)body+='<p>Deine Antworten werden ins Formular übernommen. Erst wenn du die Anfrage dort absendest, erhalte ich sie.</p>';
  }
  content.innerHTML='<form class="cc-question contact-form"><div class="cc-step">'+(result?'Dein Ergebnis':'Schritt '+(step+1)+' von 6')+'<button type="button" class="cc-link" id="restart">Neu starten</button></div><progress max="6" value="'+Math.min(6,step+1)+'"></progress><h2 tabindex="-1" id="checkDialogTitle">'+(result?(plan?'Meine Empfehlung':'Lass uns das gemeinsam klären'):titles[step])+'</h2>'+body+'<p role="alert" id="checkError"></p><div class="actions"><button type="button" class="cc-link" id="prev">'+(step?'Zurück':'Schliessen')+'</button><button class="button button-accent" type="submit">'+(result?'Kostenloses Erstgespräch anfragen':step===5?'Empfehlung anzeigen':step===3?'Weiter oder überspringen':'Weiter')+'</button></div></form>';
  const view=content.querySelector('form');
  if(result)byId('reason').textContent=reason;
  for(const el of view.elements){
    if(!el.name)continue;
    if(el.type==='checkbox')el.checked=answers[el.name]?.includes(el.value)||false;
    else if(el.type==='radio')el.checked=answers[el.name]===el.value;
    else el.value=(step===3?details:answers)[el.name]||'';
  }
  function save(){
    const data=new FormData(view);
    if(step===0)answers.sport=data.getAll('sport');
    if(step===1){answers.goal=data.getAll('goal');answers.custom=data.get('custom').trim();}
    if(step===2)answers.level=data.get('level');
    if(step===3)details=Object.fromEntries(data);
    if(step===4){answers.time=data.get('time');answers.count=data.get('count');}
    if(step===5)answers.care=data.get('care');
    return [answers.sport.length,answers.goal?.length||answers.custom,answers.level,true,answers.time,answers.care,true][step];
  }
  byId('prev').onclick=()=>{save();if(step){step--;render();}else dialog.close();};
  byId('restart').onclick=()=>{clearCheck();render();};
  view.onsubmit=e=>{
    e.preventDefault();
    if(busy())return;
    if(!save()){byId('checkError').textContent='Bitte wähle eine Option aus.';return;}
    if(result){dialog.close();showPart(0);return;}
    if(++step===6)handoff();
    render();
  };
  byId('checkDialogTitle').focus({preventScroll:true});dialog.scrollTop=0;
}
function handoff(){
  const volume=[],other=['Betreuung: '+support[answers.care]];
  for(const [key,items] of questions(answers.sport))items.forEach((label,i)=>{
    const val=details[key+i]?.trim();
    if(val)(/umfang|Radstunden/.test(label)?volume:other).push(label+': '+val);
  });
  const p=recommend(answers.care,answers.sport).plan;
  check=p?.name||'Noch offen';
  const values={Ziel:[...answers.goal,answers.custom].filter(Boolean).join(' · '),Sporterfahrung:answers.level,
    Trainingszeit:answers.time,Einheiten:answers.count,Trainingsumfang:volume.join('\n'),'Funnel-Antworten':other.join('\n'),Paket:check};
  if(!previous)previous={sport:selected(form,'sport'),values:Object.fromEntries(Object.keys(values).map(k=>[k,field(k).value]))};
  setSports(form,answers.sport);
  for(const [k,v] of Object.entries(values))field(k).value=v||previous.values[k];
  byId('checkNotice').hidden=byId('extras').hidden=false;
  showPart(0,false);
}
function clearCheck(reset=false){
  if(previous&&!reset){
    setSports(form,previous.sport);
    for(const [k,v] of Object.entries(previous.values))field(k).value=v;
  }
  previous=check=null;step=0;answers={sport:[]};details={};
  byId('checkNotice').hidden=byId('extras').hidden=true;
  showPart(0,false);
}
byId('clearCheck').onclick=()=>{clearCheck();content.replaceChildren();};
form.addEventListener('reset',()=>{clearCheck(true);content.replaceChildren();});
const start=byId('startCoachingCheck');
start.hidden=false;
start.onclick=()=>{if(!busy()){dialog.showModal();render();}};
byId('closeCoachingCheck').onclick=()=>dialog.close();
