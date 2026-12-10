import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import worker from '../worker/index.mjs';
import {consentCookie} from '../worker/analytics/consent.mjs';
import {marketingCookie} from '../worker/marketing.mjs';
import {marketingSettings} from '../public/marketing.mjs';

const origin = 'https://timschneider.ch';
const env = {ANALYTICS_ENABLED:'true', META_PIXEL_ENABLED:'true', ANALYTICS_HASH_SECRET:'fixture only', ANALYTICS_DB:{}};
const get = (path, headers = {}) => worker.fetch(new Request(origin + path,{headers}), env);
const setConsent = (kind, choice) => worker.fetch(new Request(origin + '/api/' + kind + '/consent',{
  method:'POST',
  headers:{'content-type':'application/json',origin},
  body:JSON.stringify({choice}),
}),env);

test('legacy signed choices survive and changing one uses only its existing cookie', async () => {
  const a = (await consentCookie('allow',env)).split(';')[0];
  const b = (await marketingCookie('deny',env)).split(';')[0];
  const prior = {cookie:a+'; '+b};
  assert.equal((await (await get('/api/analytics/config',prior)).json()).enabled,true);
  assert.equal((await (await get('/api/marketing/config',prior)).json()).allowed,false);
  const enableAds = (await setConsent('marketing','allow')).headers.get('set-cookie');
  assert.match(enableAds,/^tim_marketing_choice=m1\.allow\./);
  assert.doesNotMatch(enableAds,/tim_analytics_choice/);
  const revokeStats = (await setConsent('analytics','deny')).headers.get('set-cookie');
  assert.match(revokeStats,/^tim_analytics_choice=v1\.deny\./);
  assert.doesNotMatch(revokeStats,/tim_marketing_choice/);
  const after = {cookie:revokeStats.split(';')[0]+'; '+enableAds.split(';')[0]};
  assert.equal((await (await get('/api/analytics/config',after)).json()).enabled,false);
  assert.equal((await (await get('/api/marketing/config',after)).json()).allowed,true);
  for (const header of ['dnt','sec-gpc']) {
    assert.equal((await (await get('/api/analytics/config',{cookie:a,[header]:'1'})).json()).enabled,false);
    assert.equal((await (await get('/api/marketing/config',{...after,[header]:'1'})).json()).allowed,false);
  }
});

test('public pages offer exactly one non-floating settings button in the footer', async () => {
  const files = (await readdir(new URL('../public/',import.meta.url))).filter(name => name.endsWith('.html'));
  for (const name of files) {
    const html = await readFile(new URL('../public/' + name,import.meta.url),'utf8');
    assert.equal([...html.matchAll(/<button\b[^>]*data-privacy-settings[^>]*>Datenschutzeinstellungen<\/button>/g)].length,1,name);
    assert.match(html,/<footer\b[^>]*>[\s\S]*?<button\b[^>]*data-privacy-settings[^>]*>[\s\S]*?<\/footer>/,name);
  }
  const css = await readFile(new URL('../public/analytics-consent.css',import.meta.url),'utf8');
  assert.doesNotMatch(css,/\.analytics-settings|\.marketing-settings/);
});

function stubBrowser(path, choice) {
  const storage = new Map();
  const frames = [];
  const events = [];
  const listeners = new Map();
  const docListeners = new Map();
  const cookieUpdates = [];
  const calls = [];
  let fail = false;
  class Channel {
    addEventListener(name, handler) { listeners.set('channel:' + name,handler); }
    postMessage(value) { events.push(value); }
    close() {}
  }
  const replacements = {
    location:new URL(origin + path),
    document:{
      body:{append(frame){frames.push(frame);}},
      createElement(name) {
        assert.equal(name,'iframe');
        return {dataset:{},remove(){this.removed=true;},contentWindow:{postMessage(value){events.push(value);}}};
      },
      addEventListener(name,handler){docListeners.set(name,handler);},
      set cookie(value){cookieUpdates.push(value);},
    },
    window:{},
    navigator:{},
    localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    BroadcastChannel:Channel,
    addEventListener(name,handler){listeners.set(name,handler);},
    setInterval:()=>0,
    clearInterval:()=>{},
    fetch:async (path, options) => {
      calls.push(path);
      if (path === '/api/marketing/config') return Response.json({enabled:true,allowed:choice==='allow',choice});
      if (fail) return Response.json({}, {status:503});
      choice = JSON.parse(options.body).choice;
      return Response.json({saved:true,choice});
    },
  };
  const descriptors = Object.fromEntries(Object.keys(replacements).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for (const [key,value] of Object.entries(replacements)) Object.defineProperty(globalThis,key,{configurable:true,value});
  return {
    calls,events,frames,listeners,docListeners,storage,cookieUpdates,
    fail:()=>{fail=true;},
    cleanup(){for(const [key,value] of Object.entries(descriptors)){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}},
  };
}

test('existing marketing allow starts one bridge and failed withdrawal stops it locally', async () => {
  const b = stubBrowser('/', 'allow');
  try {
    const marketing = marketingSettings();
    assert.equal((await marketing.read()).allowed,true);
    assert.equal((await marketing.read()).allowed,true);
    assert.equal(b.frames.length,1);
    assert.equal(b.frames[0].src,'/marketing/bridge');
    b.listeners.get('message')({origin,source:b.frames[0].contentWindow,data:{type:'tim-meta-ready'}});
    b.docListeners.get('tim:marketing-lead')({detail:{id:'a'.repeat(64)}});
    assert.deepEqual(b.events.filter(e=>e?.event).map(e=>e.event),['PageView','Lead']);
    b.fail();
    await assert.rejects(marketing.save('deny'),/marketing_consent/);
    assert.equal(b.frames[0].removed,true);
    assert.equal(b.storage.get('tim_meta_denied'),'1');
    assert.ok(b.cookieUpdates.some(x=>x.startsWith('_fbp=;')));
    b.docListeners.get('tim:marketing-lead')({detail:{id:'b'.repeat(64)}});
    assert.deepEqual(b.events.filter(e=>e?.event).map(e=>e.event),['PageView','Lead']);
  } finally { b.cleanup(); }
});

test('adjusting ads from a non-measured page saves the choice without loading a pixel bridge', async () => {
  const b = stubBrowser('/impressum.html','none');
  try {
    const marketing = marketingSettings();
    assert.equal((await marketing.read()).prompt,false);
    assert.equal(b.frames.length,0);
    assert.equal((await marketing.save('allow')).allowed,true);
    assert.equal((await marketing.read()).allowed,true);
    assert.equal(b.frames.length,0);
    assert.ok(b.calls.every(path=>path.startsWith('/api/marketing/')));
  } finally { b.cleanup(); }
});
