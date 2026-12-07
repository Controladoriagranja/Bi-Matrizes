/* ApiActivity do BI Zootécnico: contador compartilhado e finalização idempotente.
 * Adaptado aos cabeçalhos de Matrizes; nenhuma consulta ou regra de autenticação.
 */
const ApiActivity = (() => {
  'use strict';
    let pending=0,notice,group,reference;
    function syncFont() {
      if(notice&&reference)notice.style.setProperty('--api-activity-font-size',getComputedStyle(reference).fontSize);
    }
    function update() {
      if(typeof document==='undefined'||!document.body)return;
      if(!notice) {
      const meta=document.querySelector('.mz-topbar .mz-update, .page-header .update-meta');
      if(!meta)return;
      group=document.createElement('div');group.className='mz-loading-group';
      notice=document.createElement('div');notice.id='apiFilterProgress';
      notice.className='api-filter-progress api-filter-progress-header hidden';
      notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
      notice.setAttribute('aria-atomic','true');notice.textContent='Aplicando filtros…';
      meta.before(group);group.append(notice,meta);reference=meta.querySelector('strong');syncFont();
      }
      notice.classList.toggle('hidden',pending===0);
      notice.setAttribute('aria-hidden',String(pending===0));
    }
    function begin() {
      pending++;update();
      let finished=false;
      return () => {
        if(finished)return;finished=true;
        pending--;update();
      };
    }
    function afterPaint(finish) {
      // Os gráficos já agendam a apresentação em requestAnimationFrame.
      // Dois frames mantêm o aviso até essa apresentação, inclusive após erro.
      let done=false;
      const settle=()=>{if(done)return;done=true;clearTimeout(timer);finish();};
      const timer=setTimeout(settle,150); // aba em segundo plano: rAF pode pausar
      requestAnimationFrame(()=>requestAnimationFrame(settle));
    }
    function run(callback) {
      const finish=begin();
      try {
        const result=callback();
        if(result&&typeof result.then==='function')return Promise.resolve(result).finally(()=>afterPaint(finish));
        afterPaint(finish);return result;
      } catch(error) {afterPaint(finish);throw error;}
    }
    if(typeof window!=='undefined')window.addEventListener('resize',syncFont,{passive:true});
    return {run,begin};
})();
