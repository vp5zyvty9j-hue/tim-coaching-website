import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {questions,recommend,packages,sports,goals,levels,support} from '../public/coaching-logic.js';
import {prepareInquiry} from '../worker/inquiries.mjs';
import worker from '../worker/index.mjs';
import {topics} from '../worker/topics.mjs';
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const home=read('index.html');
for(const [sport,care,best] of [
  [['schwimmen'],'Basic','Basic'],[['triathlon'],'Basic','Basic'],[['rennrad','laufen'],'Basic','Basic'],
  [['schwimmen','kraft'],'Basic Plus','Basic Plus'],[['triathlon'],'Basic Plus','Basic Plus'],
  [['hybrid'],'Basic Plus','Basic Plus'],[['laufen'],'Premium','Premium'],[['kraft'],'Kraftplan','Kraftplan'],
  [['ohne'],'Ernährung','Ernährung'],[['andere'],'Premium',null],[['triathlon'],'Noch offen',null]
])test(sport.join(' + ')+' / '+care,()=>{
  const r=recommend(care,sport);assert.equal(r.plan?.name??null,best);
  assert.ok(r.reason);if(best)assert.ok(r.plan.price&&r.plan.features.length);
});
test('all sport combinations, deduplication and package scope',()=>{
 const keys=Object.keys(sports).slice(0,7);
 for(let mask=1;mask<128;mask++){
  const selected=keys.filter((_,i)=>mask&(1<<i));
  const sections=questions(selected).map(q=>q[0]);
  assert.equal(sections.length,new Set(sections).size);
  if(selected.includes('triathlon'))for(const k of keys.slice(0,3))assert.ok(sections.includes(k));
  else if(!selected.includes('laufen'))assert.ok(!sections.includes('laufen'));
  if(selected.some(k=>keys.slice(0,4).includes(k)))for(const p of packages)assert.equal(recommend(p.name,selected).plan.name,p.name);
 }
 assert.equal(goals.length,11);assert.equal(levels.length,5);assert.equal(Object.keys(support).length,6);
 assert.equal(recommend('unknown',['laufen']).plan,null);
});
test('card prices, offers, order and full original service details',()=>{
 const cards=[...home.matchAll(/<article class="offer [^"]*">([\s\S]*?)<\/article>/g)].map(m=>m[1]);
 const graph=JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
 const offers=graph.find(x=>x['@type']==='Service').hasOfferCatalog.itemListElement;
 assert.equal(cards.length,5);assert.deepEqual(packages.map(p=>p.price),[139,189,269,109,109]);
 packages.forEach((p,i)=>{
  assert.equal(offers[i].price,p.price);assert.ok(cards[i].includes('<h3>'+p.name+'</h3>'));
  assert.ok(cards[i].includes('CHF '+p.price));
  for(const f of p.features)assert.ok(cards[i].includes('<li>'+f+'</li>'));
  for(const f of p.details)assert.ok(read('coaching-pakete.html').includes('<li>'+f+'</li>'));
 });
 assert.match(home,/class="offer featured".*?<h3>Premium<\/h3>/);
});
const form={Formular:'Erstgespräch 2026',Vorname:'Anna',Nachname:'Test',email:'anna@example.invalid',Ziel:'Sprint',Wettkampf:'Juni',Ausdauersportart:'Triathlon, Schwimmen',Trainingszeit:'4–6 Stunden',Sporterfahrung:'Anfänger',Paket:'Noch offen',Telefon:'+41 00 000 00 00',Einheiten:'4'};
const fixture=fields=>({request_id:crypto.randomUUID(),form:{...form,...fields}});
test('lead adapter keeps complete form without adding unsupported keys',()=>{
 const p=fixture({});assert.ok(prepareInquiry(p));assert.equal(p.form.Paket,'Noch offen');
 for(const k of ['Nachname','Telefon','Einheiten','Wettkampf']){assert.ok(p.form['Weitere Angaben'].includes(form[k]));assert.ok(!(k in p.form));}
 for(const patch of [{Vorname:''},{Nachname:' '},{Sporterfahrung:'?'},{Telefon:'abc'},{email:'a@b.ch,c@d.ch'},{Einheiten:'-1'},{Paket:'Abo'},{Ausdauersportart:'Unbekannt'},{Trainingszeit:''},{Wettkampf:'x'.repeat(161)}])
  assert.equal(prepareInquiry(fixture(patch)),false);
});
test('topic routes, aliases, query preservation, page privacy, and anchors',async()=>{
 const env={ASSETS:{fetch:async req=>new Response(read(new URL(req.url).pathname.slice(1)))}};
 const get=p=>worker.fetch(new Request('https://timschneider.ch/'+p),env);
 for(const path of topics){
  const res=await get(path);assert.equal(res.status,200);const page=await res.text();
  assert.ok(page.includes('href="https://timschneider.ch/'+path+'"'));
  for(const term of ['#coaching-check','#contact','data-privacy-settings','BreadcrumbList'])assert.ok(page.includes(term));
  if(path!=='coaching-pakete')assert.ok(page.match(/<details>/g).length>=2);
  for(const end of ['.html','/','.html/']){
   const alias=await get(path+end+'?x=1');assert.equal(alias.status,308);
   assert.equal(alias.headers.get('location'),'https://timschneider.ch/'+path+'?x=1');
  }
 }
 for(const [name,anchor] of [['home',''],['nutzen','#approach'],['ueber-mich','#about'],['kontakt','#contact']]){
  const res=await get(name);assert.equal(res.status,308);assert.equal(res.headers.get('location'),'https://timschneider.ch/'+anchor);
 }
});

test('sport context survives a visit to package details without copying other query data',async()=>{
 const {runInNewContext}=await import('node:vm');
 const page=read('navigation.js');
 function follow(path,href){
  const link={href:'https://timschneider.ch'+href};
  const stub={addEventListener(){},querySelectorAll(){return []},style:{}};
  const document={body:{classList:{contains:()=>true}},querySelectorAll:()=>[link],querySelector:()=>stub,getElementById:()=>stub,addEventListener(){},documentElement:{}};
  runInNewContext(page,{URL,URLSearchParams,location:new URL('https://timschneider.ch'+path),document,window:{matchMedia:()=>stub,addEventListener(){}}});
  return link.href.replace('https://timschneider.ch','');
 }
 const details=follow('/schwimmcoaching?test=unrelated','/coaching-pakete#basic-plus');
 assert.equal(details,'/coaching-pakete?sport=schwimmen#basic-plus');
 assert.equal(follow(details,'/?paket=basic-plus#contact'),'/?paket=basic-plus&sport=schwimmen#contact');
 assert.equal(follow('/coaching-pakete?sport=unknown','/#contact'),'/#contact');
});
