import { WEB, deniedByBrowser, eventHash, locallyDenied } from './marketing-contract.mjs';

export function marketingSettings() {
  const measuredPage = location.origin === WEB && ['/', '/trainingsplaene.html'].includes(location.pathname);
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('tim-marketing-choice') : null;
  let granted = false;
  let frame = null;
  let ready = false;
  let queue = [];
  let epoch = 0;

  function clearTracking(erase = false) {
    epoch++;
    granted = false;
    ready = false;
    queue = [];
    try { frame?.contentWindow?.postMessage({type:'tim-meta-stop'}, WEB); } catch {}
    frame?.remove();
    frame = null;
    if (!erase) return;
    try {
      localStorage.setItem('tim_meta_denied', '1');
      localStorage.removeItem('tim_meta_seen');
    } catch {}
    for (const name of ['_fbp', '_fbc']) {
      for (const domain of ['', '; Domain=timschneider.ch', '; Domain=.timschneider.ch']) {
        document.cookie = `${name}=; Path=/; Max-Age=0; Secure; SameSite=Lax${domain}`;
      }
    }
  }

  function flush() {
    if (granted && ready && !deniedByBrowser()) {
      for (const event of queue.splice(0)) frame?.contentWindow?.postMessage(event, WEB);
    }
  }

  function enqueue(event) {
    if (!granted || deniedByBrowser()) return;
    queue.push(event);
    queue = queue.slice(-5);
    flush();
  }

  async function enable() {
    if (!measuredPage || granted || deniedByBrowser() || locallyDenied()) return;
    const mine = ++epoch;
    granted = true;
    const click = new URL(location.href).searchParams.get('fbclid');
    if (click && /^[A-Za-z0-9_-]{10,512}$/.test(click)) {
      document.cookie = `_fbc=fb.1.${Date.now()}.${click}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`;
    }
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Freiwillige Werbemessung';
    frame.referrerPolicy = 'no-referrer';
    frame.src = '/marketing/bridge';
    frame.dataset.measurementState = 'loading';
    frame.onload = () => {
      if (granted && mine === epoch) frame?.contentWindow?.postMessage({type:'tim-meta-hello'}, WEB);
    };
    document.body.append(frame);
    const id = await eventHash('PageView', crypto.randomUUID());
    if (mine === epoch) enqueue({type:'tim-meta-event',event:'PageView',id});
  }

  if (measuredPage) {
    addEventListener('message', event => {
      if (event.origin !== WEB || event.source !== frame?.contentWindow || !granted) return;
      if (event.data?.type === 'tim-meta-ready') {
        frame.dataset.measurementState = 'ready';
        ready = true;
        flush();
      } else if (event.data?.type === 'tim-meta-queued') {
        frame.dataset.measurementState = 'queued';
      } else if (event.data?.type === 'tim-meta-unavailable') {
        frame.dataset.measurementState = 'unavailable';
      }
    });
    document.addEventListener('tim:marketing-lead', event => {
      if (/^[a-f0-9]{64}$/.test(event.detail?.id || '')) {
        enqueue({type:'tim-meta-event',event:'Lead',id:event.detail.id});
      }
    });
    const monitor = setInterval(() => {
      if (granted && deniedByBrowser()) clearTracking();
    }, 1000);
    addEventListener('pagehide', () => clearInterval(monitor), {once:true});
  }

  channel?.addEventListener('message', event => {
    if (event.data === 'deny') clearTracking(true);
  });
  addEventListener('pagehide', () => {
    clearTracking();
    channel?.close();
  }, {once:true});

  function blocked() {
    return {available:false,allowed:false,note:'Durch deine Browser-Datenschutzeinstellung ausgeschaltet.'};
  }

  return {
    async read() {
      if (deniedByBrowser()) {
        clearTracking();
        return blocked();
      }
      try {
        const response = await fetch('/api/marketing/config', {cache:'no-store',credentials:'same-origin'});
        if (!response.ok) throw new Error('marketing_config');
        const config = await response.json();
        if (deniedByBrowser()) {
          clearTracking();
          return blocked();
        }
        const allowed = config.allowed === true && !locallyDenied();
        if (allowed) await enable();
        else if (granted) clearTracking();
        const needsChoice = config.choice === 'none' || (config.allowed === true && !allowed);
        return {available:config.enabled === true,allowed,needsChoice,prompt:measuredPage && config.enabled === true && config.choice === 'none'};
      } catch (error) {
        clearTracking();
        throw error;
      }
    },
    async save(choice) {
      if (choice === 'allow' && deniedByBrowser()) throw new Error('marketing_browser_denied');
      clearTracking(choice === 'deny');
      const mine = epoch;
      if (choice === 'deny') channel?.postMessage('deny');
      const response = await fetch('/api/marketing/consent', {
        method:'POST',
        credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({choice}),
      });
      if (!response.ok) throw new Error('marketing_consent');
      if (choice === 'allow') {
        if (mine !== epoch || deniedByBrowser()) throw new Error('marketing_revoked');
        localStorage.removeItem('tim_meta_denied');
        await enable();
      }
      return {available:true,allowed:choice === 'allow',needsChoice:false};
    },
  };
}
