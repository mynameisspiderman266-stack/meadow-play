// YoYo Game Lab · anonymous page events v1. No cross-page identifier or cookies.
(function () {
  'use strict';
  try {
    if (window.YoYoOps) return;
    const project = document.currentScript.getAttribute('data-project');
    const metrics = {"portal":["how","play","trailer","feedback","mail","language"],"summit-rush":["start","fail","win","retry","quit","rest"],"sky-havoc":["start","win","fail","retry","quit","training","combo"],"meadow":["start","win","fail","retry","quit","sheep","build"],"jamshop":["start","win","fail","retry","quit","chain","order"],"fruitshop":["start","merge","order","unlock","retry","quit"]};
    if (!Object.prototype.hasOwnProperty.call(metrics, project)) return;
    const hostOK = project === 'portal' ? location.origin === 'https://www.yoyofruitshop.com'
      : location.origin === 'https://mynameisspiderman266-stack.github.io' &&
        location.pathname.startsWith('/' + project + '-play/');
    const url = 'https://www.yoyofruitshop.com/api/stats';
    const key = 'yoyo.no-stats.' + project, sources = ['youtube','xiaohongshu','bilibili','douyin'];
    const params = new URLSearchParams(location.search);
    // An internal browser never makes a production request, including on the exit page.
    const testKey='yoyo.internal.v1', modes=params.getAll('yoyo_test');
    const automated=navigator.webdriver===true&&location.protocol==='https:';
    let internal=automated||modes.length>0;
    try {
      if(modes.length) {
        if(modes.length===1&&modes[0]==='0')localStorage.removeItem(testKey);
        else localStorage.setItem(testKey,'1');
      } else if(localStorage.getItem(testKey)==='1') internal=true;
    } catch {}
    if(internal&&document.title&&!document.title.startsWith('[TEST] '))document.title='[TEST] '+document.title;
    const normalize=s=>String(s||'').trim().toLowerCase();
    const direct=normalize(params.get('src')),utm=normalize(params.get('utm_source'));
    const via=direct==='portal'&&project!=='portal';
    const channel=[utm,direct].find(x=>sources.includes(x));
    const src=via?(channel?'portal_'+channel:'portal'):(channel||'other');
    const once = new Set(), allowed = new Set(['visit','ready','load_error', ...metrics[project]]);
    let optedOut = false;
    try { optedOut = localStorage.getItem(key) === '1'; } catch {}
    const restricted = () => internal || navigator.globalPrivacyControl === true || [navigator.doNotTrack,window.doNotTrack].some(v=>v==='1'||v==='yes');
    const enabled = () => !optedOut && !restricted();
    let sid='', seq=0, queue=[], timer=0;
    const clear = () => {clearTimeout(timer);timer=0;queue=[];sid='';seq=0;once.clear()};
    function flush() {
      try {
        clearTimeout(timer);timer=0;
        if (!enabled()) return clear();
        if (!queue.length || !hostOK) return;
        const body=JSON.stringify({project,sid,src,events:queue.splice(0,16),
          lang:/^zh/i.test(document.documentElement.lang || params.get('lang') || navigator.language) ? 'zh':'en',
          device: matchMedia('(pointer:coarse)').matches?'touch':'desktop'});
        fetch(url,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
          keepalive:true,redirect:'error',body}).catch(()=>{});
      } catch { /* Optional analytics must never block the game. */ }
    }
    function track(name,attrs) {
      try {
        if (!hostOK || !enabled() || !allowed.has(name) || once.has(name) || seq>=2000) return;
        if (!sid) sid=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        if (['visit','ready','load_error'].includes(name)) once.add(name);
        const row={n:++seq,e:name};
        if (attrs && Number.isInteger(attrs.stage) && attrs.stage>0 && attrs.stage<=999 && project!=='portal') row.s=attrs.stage;
        if (project==='portal' && attrs && ['the-hope','meadow','sky-havoc','summit-rush','jamshop','fruitshop'].includes(attrs.game)) row.g=attrs.game;
        queue.push(row);
        if (queue.length>=16) flush();
        else if (!timer) timer=setTimeout(flush,750);
      } catch {}
    }
    window.YoYoOps=Object.freeze({track,get enabled(){return enabled()},get restricted(){return restricted()},get internal(){return internal},
      setEnabled(value) {
        if(internal)return false;
        const before=enabled();
        optedOut=value!==true;
        try { if(optedOut)localStorage.setItem(key,'1');else localStorage.removeItem(key); } catch {}
        if (!enabled()) clear();else if (!before) track('visit');
        return enabled();
      }});
    window.addEventListener('pagehide',flush);
    window.addEventListener('storage',ev=>{
      if(ev.key===testKey&&ev.newValue==='1'){internal=true;clear()}
      if(ev.key===key){optedOut=ev.newValue==='1';if(!enabled())clear()}
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
    track('visit');
  } catch {}
})();
