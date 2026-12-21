(() => {
  'use strict';
  const D=window.MatrizesData, pages=window.MatrizesPages, settings=window.MATRIZES_SETTINGS;
  const pageId=document.body.dataset.page, page=pages[pageId];
  if (!page) return;
  const $=id=>document.getElementById(id);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const months=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const filterLabels={year:'Ano',week:'Semana',farm:'Fazenda',lot:'Lote',house:'Galpão',lineage:'Linhagem',age:'Idade (semanas)',origin:'Origem',stage:'Estágio da incubadora',status:'Situação atual'};
  const eggOrigin=pageId==='incubatorio'?window.MatrizesEggOrigin:null;
  const eggSort={key:'date',direction:'asc'};
  if(eggOrigin)filterLabels.origin='Origem dos ovos';
 const loading=ApiActivity;
  const state={rows:[],extra:[],inc:[],metas:[],metasError:'',charts:new Map(),filters:{},sex:'femeas',start:'',end:'',endMode:'auto',latestLoad:'',loaded:false,complete:false,controller:null,hasSavedFilters:false,weekLimit:8,chartSelection:null};
  const allRows=()=>[...state.rows,...state.extra,...state.inc];
  const defaultPeriod=D.defaultPeriod();
  const periodControls=new Map();
  const lotLists=new Map(),lotGraphState=new Map();
  let mobilePanel=null,draft=null,draftClearsSelection=false;
  const isWeekly=spec=>(spec.group||page.group)==='week';
  state.start=defaultPeriod.start;state.end=defaultPeriod.end;
  const storageKey=`bi-matrizes-filtros-v3-${page.module}`;
  try {
    const saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');
    if(saved) {
      state.hasSavedFilters=true;
      state.sex=saved.sex==='machos'?'machos':'femeas'; state.start=saved.start||''; state.end=saved.end||'';
      // Sessões antigas não informam se a data foi escolhida pelo usuário.
      // Preservá-las evita sobrescrever consultas históricas; Limpar filtros ativa o novo padrão.
      state.endMode=saved.endMode==='auto'?'auto':'manual';
      Object.entries(saved.filters||{}).forEach(([key,values])=>{if(Array.isArray(values))state.filters[key]=new Set(values.map(String));});
    }
  } catch (_) { /* A sessão pode impedir armazenamento. */ }
  const overviewQuery=new URLSearchParams(location.search);if(overviewQuery.get('origem')==='visao-geral'&&/^\d{4}-\d{2}-\d{2}$/.test(overviewQuery.get('data_inicio')||'')&&/^\d{4}-\d{2}-\d{2}$/.test(overviewQuery.get('data_fim')||'')){state.start=overviewQuery.get('data_inicio');state.end=overviewQuery.get('data_fim');state.endMode='manual';state.filters={};state.hasSavedFilters=true;}
  if(eggOrigin&&state.filters.origin)state.filters.origin=new Set([...state.filters.origin].map(eggOrigin.canonical).filter(Boolean));
  const filterValue=(row,key)=>String(key==='farm'?(row.farmKey??row.farm??''):(row[key]??''));
  const selected=key=>state.filters[key]||(state.filters[key]=new Set());
  function saveFilters() {
    state.hasSavedFilters=true;
    try {sessionStorage.setItem(storageKey,JSON.stringify({sex:state.sex,start:state.start,end:state.end,endMode:state.endMode,filters:Object.fromEntries(Object.entries(state.filters).map(([k,v])=>[k,[...v]]))}));} catch (_) {}
  }
  // Só os controles usam o rascunho móvel. Gráficos/tabelas e a sessão leem
  // sempre o contexto aplicado; a cascata reutiliza matches/reconcileFilters.
  function filterSnapshot() {
    return {filters:Object.fromEntries(Object.entries(state.filters).map(([key,values])=>[key,new Set(values)])),sex:state.sex,start:state.start,end:state.end,endMode:state.endMode};
  }
  function filterSignature(context) {
    return JSON.stringify([Object.entries(context.filters).filter(([,values])=>values.size).sort(([a],[b])=>a.localeCompare(b)).map(([key,values])=>[key,[...values].sort()]),context.sex,context.start,context.end,context.endMode]);
  }
  function withDraft(callback) {
    if(!draft)return callback();
    const applied=filterSnapshot(),selection=state.chartSelection;
    Object.assign(state,draft);if(draftClearsSelection)state.chartSelection=null;
    try{return callback();}
    finally{draft=filterSnapshot();Object.assign(state,applied);state.chartSelection=selection;}
  }
  function renderFilterControls() {
    if(draft?.endMode==='auto')draft.end=defaultPeriod.end;
    withDraft(renderFilters);mobilePanel?.update();
  }
  function changeFilters(change) {
    if(mobilePanel?.isMobile()) {
      if(!draft)draft=filterSnapshot();
      withDraft(change);renderFilterControls();
    } else {change();saveFilters();render();}
  }
  function applyFilterDraft() {
    if(!draft)return;
    const previous=filterSnapshot(),selection=state.chartSelection;
    try {
      Object.assign(state,draft);if(draftClearsSelection)state.chartSelection=null;
      draft=null;render();saveFilters();draft=mobilePanel?.isMobile()?filterSnapshot():null;draftClearsSelection=false;
    } catch(error){draft=filterSnapshot();Object.assign(state,previous);state.chartSelection=selection;throw error;}
  }
  function attachMobileFilters() {
    mobilePanel=MobileFilterPanel.create({fields:$('filterFields'),container:document.querySelector('.mz-filters'),clear:$('clearFilters'),
      isDirty:()=>!!draft&&(draftClearsSelection||filterSignature(draft)!==filterSignature(state)),
      getCount:()=>{
        const context=draft||state;
        return Object.values(context.filters).filter(values=>values.size).length+(context.sex==='machos'?1:0)+(context.start!==defaultPeriod.start?1:0)+(context.end!==defaultPeriod.end?1:0);
      },
      onApply:applyFilterDraft,
      onModeChange:mobile=>{draft=mobile?filterSnapshot():null;draftClearsSelection=false;renderFilterControls();}
    });
  }
  function syncDefaultPeriod() {
    defaultPeriod.end=D.defaultPeriod(allRows()).end;
    if(state.endMode==='auto')state.end=defaultPeriod.end;
  }
  function renderLastUpdate() {
    const latest=state.latestLoad;
    $('ultimaAtualizacao').textContent=latest?`${dayLabel(latest.slice(0,10))} · ${latest.slice(11,19)}`:state.complete?'Não informada':'—';
  }
  function format(value,unit='%',digits=2) {
    if(value==null||!Number.isFinite(Number(value)))return '—';
    const precision=unit==='ovos'?0:digits;
    return Number(value).toLocaleString('pt-BR',{minimumFractionDigits:(precision===3?2:precision),maximumFractionDigits:(precision===3?2:precision)})+(unit==='%'?'%':unit?` ${unit}`:'');
  }
  function dayLabel(value) {
    const d=D.date(value);
    return d?d.toLocaleDateString('pt-BR',{timeZone:'UTC'}):value;
  }
  function groupLabel(value,key) {
    if(key==='date')return dayLabel(value);
    if(key==='monthPeriod')return `${months[Number(String(value).slice(5,7))-1]}/${String(value).slice(0,4)}`;
    if(key==='week')return String(value).replace('-S',' · S');
    return String(value);
  }
  function calc(rows,kind=page.calc) {
    let result=kind==='eggUse'?eggOrigin.average(rows,D):kind==='recria'?D.recria(rows,state.sex):D[kind](rows);
    return {...result,discardTarget:settings.discardTarget,incubationTarget:settings.incubationTarget};
  }
  function sexRows(rows) {
    if(page.calc!=='recria')return rows;
    const fields=D.recriaFields(state.sex);
    return rows.filter(row=>D.n(row.raw[fields.housed])>0);
  }
  function matches(row,skip,allPeriods=false) {
    for(const [key,values] of Object.entries(state.filters)) {
      if(key===skip||skip?.has?.(key)||!values.size||allPeriods&&['year','month','week'].includes(key))continue;
      if(!values.has(filterValue(row,key)))return false;
    }
    if(state.chartSelection&&String(groupValue(row,state.chartSelection.key))!==state.chartSelection.value)return false;
    return allPeriods||(!state.start||row.date>=state.start)&&(!state.end||row.date<=state.end);
  }
  const unavailableFilters=rows=>new Set(page.filters.filter(key=>key!=='sex'&&!(eggOrigin&&key==='origin')&&!rows.some(row=>row[key]!==''&&row[key]!=null)));
  const filtered=(rows,extra=false,allPeriods=false)=>sexRows(rows).filter(row=>matches(row,extra?unavailableFilters(rows):null,allPeriods));
  const chartRows=spec=>filtered(spec.source==='inc'?state.inc:spec.source==='extra'?state.extra:state.rows,spec.source==='extra',spec.allPeriods);
  const groupValue=(row,key)=>key==='monthPeriod'?row.date.slice(0,7):row[key];
  function points(rows,spec) {
    const control=periodControls.get(spec.id);
    if(control){rows=MatrizesWeekDrill.visibleRows(rows,control.period,state.weekLimit,D);control.sync();}
    const key=control?.period.mode==='dia'?'date':spec.group||page.group;
    const weekly=key==='week';
    const groups=spec.lifeWeeks?D.lifeWeekGroups(rows,spec.lifeWeeks.start,spec.lifeWeeks.end):D.chartGroups(rows,key,weekly?state.weekLimit:null);
    const referenceDates=spec.id==='cama'?new Map(D.group(state.rows,row=>groupValue(row,key)).map(([value,items])=>[String(value),D.periodReferenceDate(items)])):null;
    return groups.map(([value,items])=>({filterKey:key,filterValue:String(value),label:control?.period.mode==='dia'?MatrizesWeekDrill.dayLabel(value,D):groupLabel(value,key),...calc(items,spec.calc||page.calc),
      ...(referenceDates?{bedStd:D.monthlyTarget(state.metas,'ovos_cama',referenceDates.get(String(value)))}:{})}));
  }
  function clearChartSelection() {
    if(!state.chartSelection)return;
    state.chartSelection=null;render();
  }
  function selectChartPoint(point) {
    if(!point)return;
    const same=state.chartSelection?.key===point.filterKey&&state.chartSelection.value===point.filterValue;
    state.chartSelection=same?null:{key:point.filterKey,value:point.filterValue,label:point.label};render();
  }
  function renderShell() {
    $('matrizesApp').innerHTML=`
      <header class="mz-topbar">
        <div class="mz-breadcrumb"><span>Matrizes</span><span aria-hidden="true">/</span><strong>${page.module}</strong></div>
        <div class="mz-top-actions"><div class="mz-update">Última atualização<strong id="ultimaAtualizacao">—</strong></div><button class="mz-button" data-theme-toggle aria-label="Alternar tema" title="Alternar tema"><span data-theme-icon>☾</span></button><button type="button" id="clearFilters" class="button button-ghost-danger mz-clear-top" aria-label="Limpar filtros" title="Limpar filtros"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg><span class="mz-clear-label">Limpar filtros</span></button></div>
      </header>
      <div class="mz-layout">
        <aside class="mz-filters" aria-label="Filtros dos indicadores"><div class="mz-filters-head"><h2>Filtros</h2></div><div class="mz-filter-fields" id="filterFields"></div></aside>
        <main class="mz-main ${pageId==='embrio'?'mz-embryo':''}">
          <div class="mz-heading"><div><div class="mz-eyebrow">Dashboard Matrizes</div><h1>${page.title}</h1><p>${page.subtitle}</p></div><button id="refresh" class="mz-button">↻ Atualizar</button></div>
          <div class="mz-status" role="status" aria-live="polite"><strong id="loadStatus">Aguardando consulta</strong><span id="recordCount">—</span></div>
          <div id="error" class="mz-notice mz-error hidden" role="alert"></div>
          <div id="notice" class="mz-notice hidden"></div>
          <section class="mz-kpis" id="kpis" aria-label="Indicadores do período"></section>
          <div class="mz-week-controls" ${pageId==='recria'?'hidden':''}><span id="weekLimitCaption">Até 8 Semanas por Gráfico</span><button id="toggleWeeks" class="mz-button" aria-pressed="false">Mostrar Todas as Semanas</button></div>
          <div id="chartSelectionStatus" class="mz-selection-status hidden" role="status"></div>
          <section class="mz-charts" aria-label="Gráficos">${page.charts.map((spec,index)=>`${spec.section&&spec.section!==page.charts[index-1]?.section?`<h2 class="mz-section-title">${spec.section}</h2>`:''}
            <article class="mz-chart-card ${spec.wide?'wide':''}" id="card-${spec.id}"><div class="mz-chart-head"><div><h2>${spec.title}</h2><p id="caption-${spec.id}">${spec.axis} · ${spec.unit||'Percentual'}</p></div><div class="mz-chart-actions"><span data-formula-mount="${FormulaRegistry.chartIds(spec)}"></span><button type="button" data-table="${spec.id}" aria-expanded="false" aria-controls="table-${spec.id}">Dados</button><button type="button" data-expand="${spec.id}" aria-label="Ampliar ${spec.title}" aria-expanded="false">⤢</button></div></div><div id="chart-${spec.id}" class="mz-chart" role="img" aria-label="${spec.title}. Os valores estão disponíveis no botão Dados."></div><div id="table-${spec.id}" class="mz-table-wrap hidden"></div></article>`).join('')}${eggOrigin?`<article class="mz-chart-card wide" id="card-ovos-registros"><div class="mz-chart-head"><div><h2>Aproveitamento de ovos — registros</h2><p>Recebimento · Registros do período selecionado</p></div><div class="mz-chart-actions"><span data-formula-mount="eggUse.eggUse eggUse.records"></span></div></div><p class="mz-egg-summary" id="eggSummary"></p><div id="eggRecords" class="mz-table-wrap"></div></article>`:''}</section>

          <footer class="mz-footer"><span id="periodCaption">Selecione o contexto nos filtros.</span></footer>
        </main>
      </div>`;
    const header=document.querySelector('.mz-topbar');
    const resizeHeader=()=>document.documentElement.style.setProperty('--mz-header-height',`${header.getBoundingClientRect().height}px`);
    new ResizeObserver(resizeHeader).observe(header);resizeHeader();
    if(window.ThemeManager)document.querySelector('[data-theme-icon]').textContent=ThemeManager.get()==='dark'?'☀':'☾';
    if(eggOrigin)$('eggRecords').addEventListener('click',event=>{
      const button=event.target.closest('[data-egg-sort]');if(!button)return;
      const key=button.dataset.eggSort;
      if(!eggOrigin.recordColumns.some(([field])=>field===key))return;
      eggSort.direction=eggSort.key===key&&eggSort.direction==='asc'?'desc':'asc';eggSort.key=key;
      const left=$('eggRecords').scrollLeft;
      renderEggRecords();$('eggRecords').scrollTop=0;$('eggRecords').scrollLeft=left;
      $('eggRecords').querySelector(`[data-egg-sort="${key}"]`).focus({preventScroll:true});
    });
    $('refresh').addEventListener('click',load);
    $('clearFilters').addEventListener('click',clearFilters);
    $('chartSelectionStatus').addEventListener('click',clearChartSelection);
    document.addEventListener('click',event=>{if(!event.target.closest('.mz-chart,.mz-lot-list,button,a,input,summary,details,.mz-filters,.mobile-filter-shell,.side-nav-root'))clearChartSelection();});
    $('toggleWeeks').addEventListener('click',()=>{
      state.weekLimit=state.weekLimit==null?8:null;
      $('toggleWeeks').textContent=state.weekLimit==null?'Mostrar Somente 8 Semanas':'Mostrar Todas as Semanas';
      $('toggleWeeks').setAttribute('aria-pressed',String(state.weekLimit==null));
      $('weekLimitCaption').textContent=state.weekLimit==null?'Todas as Semanas do Período Selecionado':'Até 8 Semanas por Gráfico';
      renderCharts();
    });
    document.querySelectorAll('[data-table]').forEach(button=>button.addEventListener('click',()=>{
      const hidden=$(`table-${button.dataset.table}`).classList.toggle('hidden');button.setAttribute('aria-expanded',String(!hidden));
    }));
    document.querySelectorAll('[data-expand]').forEach(button=>button.addEventListener('click',()=>expand(button.dataset.expand)));
    for(const spec of page.charts.filter(isWeekly)){
      const control=MatrizesWeekDrill.create(spec.id,renderCharts,{lot:!!spec.lot});
      periodControls.set(spec.id,control);
      const card=$(`card-${spec.id}`);
      card.querySelector('.mz-chart-actions').prepend(control.flags);
      card.querySelector('.mz-chart-head').after(control.bar);
      if(spec.lot){const list=MatrizesLotList.create(spec.id);lotLists.set(spec.id,list);card.append(list.element);}
    }
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeExpanded();});
    window.addEventListener('resize',()=>state.charts.forEach(scheduleChartPresentation));
    document.addEventListener('dashboard:theme-changed',()=>renderCharts());

  }
  function closeExpanded() {
    document.querySelectorAll('.mz-chart-card.expanded').forEach(card=>{
      card.classList.remove('expanded');const button=card.querySelector('[data-expand]');
      button.textContent='⤢';button.setAttribute('aria-expanded','false');button.setAttribute('aria-label',`Ampliar ${card.querySelector('h2').textContent}`);button.focus();
    });
    document.body.classList.remove('mz-expanded');state.charts.forEach(scheduleChartPresentation);
  }
  function expand(id) {
    const card=$(`card-${id}`),wasOpen=card.classList.contains('expanded');closeExpanded();
    if(!wasOpen){card.classList.add('expanded');document.body.classList.add('mz-expanded');const button=card.querySelector('[data-expand]');button.textContent='×';button.setAttribute('aria-expanded','true');button.setAttribute('aria-label','Fechar gráfico ampliado');scheduleChartPresentation(state.charts.get(id));}
  }
  function selectAllControl(key) {
    return `<label class="mz-select-all"><input type="checkbox" data-select-all="${key}" aria-label="Selecionar tudo em ${filterLabels[key]}"><span>Selecionar tudo</span></label>`;
  }
  function visibleOptions(key) {
    return [...document.querySelectorAll(`[data-filter="${key}"]`)].filter(input=>!input.closest('label').hidden);
  }
  function syncSelectAll(key) {
    const control=document.querySelector(`[data-select-all="${key}"]`);if(!control)return;
    const options=visibleOptions(key);
    const count=options.filter(option=>option.checked).length;
    control.checked=options.length>0&&count===options.length;
    control.indeterminate=count>0&&count<options.length;control.disabled=!options.length;
    control.setAttribute('aria-checked',control.indeterminate?'mixed':String(control.checked));
  }
  function clearFilters() {
    if(mobilePanel?.isMobile()) {
      draftClearsSelection=true;
      changeFilters(()=>{state.filters={};state.endMode='auto';state.start=defaultPeriod.start;state.end=defaultPeriod.end;});
      document.querySelectorAll('[data-filter-choice]').forEach(el=>el.open=false);
      document.querySelectorAll('[data-search]').forEach(el=>el.value='');
      renderFilterControls();return;
    }
    // Limpa seleções e reativa o período automático pelos eventos carregados.
    state.chartSelection=null;state.filters={};state.endMode='auto';syncDefaultPeriod();state.start=defaultPeriod.start;state.end=defaultPeriod.end;
    document.querySelectorAll('[data-filter-choice]').forEach(el=>el.open=false);
    document.querySelectorAll('[data-search]').forEach(el=>el.value='');saveFilters();render();
  }
  function originFlags(rows) {
    const available=new Set(rows.map(row=>row.origin)),sel=selected('origin');
    return `<fieldset class="mz-filter mz-origin-filter"><legend>Origem dos ovos</legend><div class="mz-origin-flags">${['Própria','Terceiros'].map(value=>`<label class="${sel.has(value)?'active':''}"><input type="checkbox" data-filter="origin" value="${value}" ${sel.has(value)?'checked':''} ${state.complete&&!available.has(value)&&!sel.has(value)?'disabled':''}><span>${value}</span></label>`).join('')}</div></fieldset>`;
  }
  function filterChoice(key,rows) {
    const labels=new Map(rows.map(row=>[filterValue(row,key),row.farm]));
    const values=[...new Set(rows.map(row=>filterValue(row,key)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
    if(!values.length&&['stage','origin','status','house','lineage'].includes(key))return '';
    const sel=selected(key),label=filterLabels[key];
    const allValues=values;
    const display=v=>key==='farm'?labels.get(v):key==='week'?groupLabel(v,'week'):v;
    return `<div class="mz-filter ${['lineage','lot'].includes(key)?'mz-linked-filter':''}"><span id="label-${key}">${label}</span><details class="mz-choice" data-filter-choice="${key}"><summary aria-labelledby="label-${key}">${sel.size?`${sel.size} selecionado(s)`:'Todos'}</summary><div class="mz-options">${MatrizesFilterSearch.markup(key,label,escape)}${selectAllControl(key)}${allValues.map(value=>`<label class="mz-filter-option"><input type="checkbox" data-filter="${key}" value="${escape(value)}" ${sel.has(value)?'checked':''}><span>${escape(display(value))}</span></label>`).join('')}<p class="mz-unavailable mz-search-empty" role="status" hidden>Nenhum resultado</p></div></details></div>`;
  }
  function reconcileFilters(changed) {
    const rows=sexRows(allRows());
    const context=rows.filter(row=>!selected(changed).size||selected(changed).has(filterValue(row,changed)));
    for(const [key,values] of Object.entries(state.filters)) {
      if(key===changed||key==='farm')continue;
      const available=new Set(context.map(row=>filterValue(row,key)));
      for(const value of values)if(!available.has(value))values.delete(value);
    }
  }
  function renderFilters() {
    const open=new Set([...document.querySelectorAll('[data-filter-choice][open]')].map(el=>el.dataset.filterChoice));
    const scrolls=[document.scrollingElement,document.querySelector('.mz-layout'),...document.querySelectorAll('.mz-filters,.mz-filter-fields,.mz-options,.mobile-filter-scroll')].map(el=>({el,key:el.closest('[data-filter-choice]')?.dataset.filterChoice,top:el.scrollTop}));
    const active=document.activeElement;
    const focus=active?.matches('[data-filter]')?{key:active.dataset.filter,value:active.value}:null;
    const searchFocus=active?.matches('[data-search]')?{key:active.dataset.search,start:active.selectionStart,end:active.selectionEnd}:null;
    const searches=Object.fromEntries([...document.querySelectorAll('[data-search]')].map(el=>[el.dataset.search,el.value]));
    const rows=sexRows(allRows());
    // Fazenda sempre lista o catálogo dos dados carregados, sem corte por período ou cascata.
    const choices=key=>filterChoice(key,key==='farm'?allRows():rows.filter(row=>matches(row,key)));

    const orderedFilters=page.filters.filter(key=>!eggOrigin||key!=='origin').flatMap(key=>key==='lineage'&&page.filters.includes('lot')?[]:key==='lot'&&page.filters.includes('lineage')?['lineage','lot']:[key]);
    $('filterFields').innerHTML=choices('year')+`
      <div class="mz-filter"><span>Meses</span><div class="mz-months">${months.map((label,i)=>`<button type="button" data-month="${i+1}" class="${selected('month').has(String(i+1))?'active':''}" aria-pressed="${selected('month').has(String(i+1))}">${label}</button>`).join('')}</div></div>`+
      choices('week')+(eggOrigin?originFlags(rows.filter(row=>matches(row,'origin'))):'')+orderedFilters.map(key=>key==='sex'?`
        <div class="mz-filter"><span>Sexo</span><div class="mz-sex">${[['femeas','Fêmeas'],['machos','Machos']].map(([value,label])=>`<button type="button" data-sex="${value}" class="${state.sex===value?'active':''}" aria-pressed="${state.sex===value}">${label}</button>`).join('')}</div></div>`:choices(key)).join('')+`
      <div class="mz-filter"><label for="startDate">Data inicial</label><input id="startDate" type="date" value="${escape(state.start)}" ${state.end?`max="${escape(state.end)}"`:''}></div>
      <div class="mz-filter"><label for="endDate">Data final</label><input id="endDate" type="date" value="${escape(state.end)}" ${state.start?`min="${escape(state.start)}"`:''}></div>`;
    document.querySelectorAll('[data-filter-choice]').forEach(el=>{el.open=open.has(el.dataset.filterChoice);});
    document.querySelectorAll('[data-filter]').forEach(input=>input.addEventListener('change',()=>{
      changeFilters(()=>{const set=selected(input.dataset.filter);input.checked?set.add(input.value):set.delete(input.value);reconcileFilters(input.dataset.filter);});
    }));
    document.querySelectorAll('[data-select-all]').forEach(control=>control.addEventListener('change',()=>{
      const key=control.dataset.selectAll,values=visibleOptions(key).map(el=>el.value);
      changeFilters(()=>{const set=selected(key);values.forEach(value=>control.checked?set.add(value):set.delete(value));reconcileFilters(key);});
      document.querySelector(`[data-select-all="${key}"]`)?.focus({preventScroll:true});
    }));
    document.querySelectorAll('[data-filter-choice]').forEach(details=>details.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&details.open){event.preventDefault();event.stopPropagation();details.open=false;details.querySelector('summary').focus({preventScroll:true});}
    }));
    document.querySelectorAll('[data-month]').forEach(button=>button.addEventListener('click',()=>{
      changeFilters(()=>{const set=selected('month');set.has(button.dataset.month)?set.delete(button.dataset.month):set.add(button.dataset.month);state.start='';state.end='';state.endMode='manual';selected('week').clear();});
    }));
    document.querySelectorAll('[data-sex]').forEach(button=>button.addEventListener('click',()=>changeFilters(()=>{state.sex=button.dataset.sex;})));
    MatrizesFilterSearch.bind($('filterFields'),{terms:searches,onChange:syncSelectAll});
    document.querySelectorAll('[data-select-all]').forEach(control=>syncSelectAll(control.dataset.selectAll));
    if(focus){const input=[...document.querySelectorAll('[data-filter]')].find(el=>el.dataset.filter===focus.key&&el.value===focus.value);input?.focus({preventScroll:true});}
    if(searchFocus){const input=[...document.querySelectorAll('[data-search]')].find(el=>el.dataset.search===searchFocus.key);if(input){input.focus({preventScroll:true});input.setSelectionRange(searchFocus.start,searchFocus.end);}}
    scrolls.forEach(({el,key,top})=>{const target=el.isConnected?el:key?document.querySelector(`[data-filter-choice="${key}"] .mz-options`):null;if(target)target.scrollTop=top;});
    $('startDate').addEventListener('change',()=>{const value=$('startDate').value;changeFilters(()=>{state.start=value;});});
    $('endDate').addEventListener('change',()=>{const value=$('endDate').value;changeFilters(()=>{state.end=value;state.endMode='manual';});});
  }
  function renderKpis(rows) {
    const data=D.simpleIndicators(rows,page.calc,state.sex),context='Média simples do período selecionado';
    const kpiContext=key=>['production','curve'].includes(page.calc)&&['production','productionStd'].includes(key)?'Média ponderada pelo saldo de fêmeas no período selecionado':context;
    $('kpis').innerHTML=page.kpis.map(([key,label,unit])=>`<article class="mz-kpi"><span data-formula-mount="${page.calc}.${key}"></span><span>${label}</span><strong>${format(data[key],unit,unit==='g'?0:2)}</strong><small>${data[key]==null?`Sem medição disponível · ${kpiContext(key)}`:kpiContext(key)}</small></article>`).join('');
  }
  function colors() {
    const css=getComputedStyle(document.documentElement);
    return {dark:document.documentElement.dataset.theme==='dark',text:css.getPropertyValue('--muted-foreground').trim(),grid:css.getPropertyValue('--border').trim(),bg:css.getPropertyValue('--card').trim(),fg:css.getPropertyValue('--foreground').trim(),series:[css.getPropertyValue('--primary').trim(),'#e8913b','#95949b','#6d9975','#c3a548','#7895b6']};
  }
  // Atualiza só a apresentação; preserva os dados, tooltip e o zoom atual.
  function scheduleChartPresentation(chart) {
    if(!chart||chart.mzPresentationFrame)return;
    chart.mzPresentationFrame=requestAnimationFrame(()=>{
      chart.mzPresentationFrame=null;
      if(chart.isDisposed()||!chart.mzSpec)return;
      const element=chart.getDom();
      if(!element.clientWidth||!element.clientHeight)return;
      chart.resize({width:element.clientWidth,height:element.clientHeight});
      syncChartScrollbar(chart);
      const extent=chart.getModel().getComponent('xAxis')?.axis?.scale?.getExtent();
      const spec=chart.mzSpec,points=chart.mzPoints;
      const visibleStart=Math.max(0,Math.ceil(extent?.[0]??0)),visibleEnd=Math.min(points.length-1,Math.floor(extent?.[1]??points.length-1));
      const plot=chart.getModel().getComponent('grid')?.coordinateSystem?.getRect();
      const selectionSpec={...spec,labels:{...spec.labels,visibleStart,visibleEnd}};
      chart.setOption({series:MatrizesChartStyle.series(selectionSpec,points,colors(),(plot?.width||element.clientWidth)+100,(plot?.height||element.clientHeight)+100,chart)});
      MatrizesChartLayout.flush(chart);
    });
  }
  // Barra nativa como nas tabelas do PCP, sincronizada com a janela do gráfico.
  function syncChartScrollbar(chart) {
    if(!chart||chart.isDisposed())return;
    let control=chart.mzNativeScroll;
    if(!control){
      const bar=document.createElement('div'),track=document.createElement('div');
      bar.className='mz-chart-scrollbar';bar.tabIndex=0;
      bar.setAttribute('role','region');
      track.setAttribute('aria-hidden','true');bar.append(track);
      chart.getDom().insertAdjacentElement('afterend',bar);
      control=chart.mzNativeScroll={bar,track,span:100,expected:0,frame:null};
      bar.addEventListener('scroll',()=>{
        if(Math.abs(bar.scrollLeft-control.expected)<1)return;
        if(control.frame)cancelAnimationFrame(control.frame);
        control.frame=requestAnimationFrame(()=>{
          control.frame=null;
          if(chart.isDisposed()||bar.hidden)return;
          const maximum=bar.scrollWidth-bar.clientWidth;
          if(maximum<=0)return;
          const start=Math.max(0,Math.min(100-control.span,bar.scrollLeft/maximum*(100-control.span)));
          control.expected=bar.scrollLeft;
          chart.dispatchAction({type:'dataZoom',dataZoomIndex:0,start,end:start+control.span});
        });
      },{passive:true});
    }
    const {bar,track}=control,zoom=chart.getOption().dataZoom?.[0];
    const start=Number(zoom?.start)||0,end=Number.isFinite(Number(zoom?.end))?Number(zoom.end):100;
    control.span=Math.max(0.1,Math.min(100,end-start));
    bar.hidden=!zoom||control.span>=99.99;
    bar.setAttribute('aria-label',`Rolar períodos de ${chart.mzSpec?.title||'gráfico'}`);
    if(bar.hidden)return;
    track.style.width=`${10000/control.span}%`;
    control.expected=Math.max(0,bar.scrollWidth-bar.clientWidth)*start/(100-control.span);
    bar.scrollLeft=control.expected;
  }
  function renderChart(spec,data) {
    if(!window.echarts)throw new Error('Não foi possível carregar a biblioteca de gráficos.');
    const c=colors(),unit=spec.unit||'%',hasData=data.some(p=>spec.series.some(s=>p[s.key]!=null));
    const hasSecond=spec.series.some(s=>s.axis===1);
    let chart=state.charts.get(spec.id);
    if(!chart){
      chart=echarts.init($(`chart-${spec.id}`),null,{renderer:'svg'});state.charts.set(spec.id,chart);
      if(periodControls.has(spec.id))periodControls.get(spec.id).bind(chart);
      else chart.on('click',event=>{if(event.componentType==='series'&&Number.isInteger(event.dataIndex))selectChartPoint(chart.mzPoints?.[event.dataIndex]);});
      chart.getZr().on('click',event=>{if(!event.target)clearChartSelection();});
      chart.on('datazoom',()=>{syncChartScrollbar(chart);scheduleChartPresentation(chart);});
      let previousSize='';
      chart.mzResizeObserver=new ResizeObserver(entries=>{
        const {width,height}=entries[0].contentRect,size=`${width}:${height}`;
        if(size===previousSize)return;
        previousSize=size;scheduleChartPresentation(chart);
      });
      chart.mzResizeObserver.observe(chart.getDom());

    }
    chart.mzPoints=data;chart.mzSpec=spec;
    const series=MatrizesChartStyle.series(spec,data,c,$(`chart-${spec.id}`).clientWidth,$(`chart-${spec.id}`).clientHeight,chart);
    const axis={type:'value',axisLine:{show:false},axisTick:{show:false},axisLabel:{fontSize:11,color:c.text,formatter:v=>MatrizesChartLayout.formatValue(v,unit,spec.digits??2)+(unit==='%'?'':` ${unit}`)},splitLine:{lineStyle:{color:c.grid}}};
    chart.setOption({
      animationDuration:250,color:c.series,textStyle:{fontFamily:'Geist Variable, Geist, sans-serif',color:c.text},
      tooltip:{trigger:'axis',backgroundColor:c.bg,borderColor:c.grid,textStyle:{color:c.fg,fontSize:13},formatter:params=>{const items=Array.isArray(params)?params:[params];const point=data[items[0]?.dataIndex];return `${escape(point?.label||'')}<br>${items.map(item=>{const series=spec.series[item.seriesIndex];const value=point?.[series.key];return `${item.marker}${escape(series.name)} (${escape(series.unit||unit)}): ${value==null?'Sem medição':MatrizesChartLayout.formatValue(value,series.unit||unit,series.digits??spec.digits??2)}`;}).join('<br>')}`;}},
      legend:{bottom:0,type:'scroll',formatter:name=>{const series=spec.series.find(item=>item.name===name);return pageId==='recria'?`${name} (${series?.unit||unit})`:name;},textStyle:{color:c.text,fontSize:11},itemWidth:13,itemHeight:7},
      grid:{top:65,left:12,right:hasSecond?12:18,bottom:38,containLabel:true},
      xAxis:{type:'category',triggerEvent:periodControls.has(spec.id),data:data.map(p=>p.label),axisLine:{lineStyle:{color:c.grid}},axisTick:{show:false},axisLabel:{fontSize:11,lineHeight:15,color:c.text,hideOverlap:!spec.lifeWeeks,interval:spec.lifeWeeks?0:'auto'}},
      yAxis:hasSecond?[axis,{...axis,position:'right',splitLine:{show:false},axisLabel:{...axis.axisLabel,formatter:v=>MatrizesChartLayout.formatValue(v,spec.series.find(s=>s.axis===1).unit||'%',spec.series.find(s=>s.axis===1).digits??2)}}]:axis,
      dataZoom:data.length>24?[{type:'inside',start:0,end:Math.min(100,2300/(data.length-1)),zoomOnMouseWheel:'ctrl',moveOnMouseWheel:false,preventDefaultMouseMove:false}]:[],
      graphic:hasData?[]:[{type:'text',left:'center',top:'middle',style:{text:state.loaded?'Sem dados para os filtros selecionados':'Aguardando dados da API',font:'14px "Geist Variable", sans-serif',fill:c.text}}],
      series
    },true);
    syncChartScrollbar(chart);
    MatrizesChartLayout.flush(chart);
    scheduleChartPresentation(chart);
    $(`chart-${spec.id}`).setAttribute('aria-label',`${spec.title}. ${data.length} períodos. ${hasData?'Consulte os valores no botão Dados.':'Sem dados disponíveis.'}`);
    $(`table-${spec.id}`).innerHTML=`<table class="mz-data-table"><caption class="hidden">${spec.title}</caption><thead><tr><th scope="col">${spec.axis}</th>${spec.series.map(s=>`<th scope="col">${escape(s.name)} (${s.unit||unit})</th>`).join('')}</tr></thead><tbody>${data.length?data.map(p=>`<tr><th scope="row">${escape(p.filterKey==='date'?dayLabel(p.filterValue):p.label)}</th>${spec.series.map(s=>`<td>${MatrizesChartLayout.formatValue(p[s.key],s.unit||unit,s.digits??spec.digits??2)+((s.unit||unit)==='%'?'':` ${s.unit||unit}`)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${spec.series.length+1}">Sem dados</td></tr>`}</tbody></table>`;
    if(spec.visualShares)$(`caption-${spec.id}`).textContent='Proporção visual fixa: 70% Aproveitamento / 30% Perdas · Rótulos e tooltip: valores reais';
    if(spec.id==='descarte'||spec.id==='descarte-mes')$(`caption-${spec.id}`).textContent=`${spec.axis} · %${settings.discardTarget==null?' · Meta não configurada':''}`;
    if(spec.id==='incubacao')$(`caption-${spec.id}`).textContent=`${spec.axis} · ovos${settings.incubationTarget==null?' · Meta não configurada':''}`;
  }
  function renderCharts() {
    page.charts.forEach(spec=>{
      const rows=chartRows(spec);
      const data=points(rows,spec),control=periodControls.get(spec.id),daily=control?.period.mode==='dia';
      const card=$(`card-${spec.id}`),wasLot=card.dataset.view==='lote',list=lotLists.get(spec.id);
      if(control?.isLot()){
        const chart=state.charts.get(spec.id);
        if(!wasLot)lotGraphState.set(spec.id,{points:JSON.stringify(chart?.mzPoints),zoom:chart?.getOption().dataZoom?.map(item=>({type:item.type,start:item.start,end:item.end}))||[]});
        card.dataset.view='lote';list.element.hidden=false;
        const scoped=MatrizesLotList.scopeRows(rows,control.period,state.weekLimit,D);
        const weeks=new Set(scoped.map(row=>row.week));
        const week=weeks.size===1?[...weeks][0]:selected('week').size===1?[...selected('week')][0]:null;
        const scope=week?`Lotes · Semana ${Number(week.slice(-2))} de ${week.slice(0,4)}`:`Lotes · período selecionado${weeks.size?` · ${weeks.size} semanas`:''}`;
        list.render({scope,items:MatrizesLotList.aggregate(scoped,spec.lot,D,items=>calc(items,spec.calc||page.calc)),loading:!state.complete,error:!$('error').classList.contains('hidden')});
        $(`caption-${spec.id}`).textContent='Resultados por lote no período exibido';
        return;
      }
      if(list){list.element.hidden=true;card.dataset.view='chart';}
      renderChart(daily?{...spec,axis:'Dia',periodMode:'dia'}:spec,data);
      if(wasLot){
        const previous=lotGraphState.get(spec.id);
        if(previous?.points===JSON.stringify(data)&&previous.zoom.length){
          const chart=state.charts.get(spec.id);chart.setOption({dataZoom:previous.zoom});
          previous.zoom.forEach(({start,end},index)=>chart.dispatchAction({type:'dataZoom',dataZoomIndex:index,start,end}));
        }
        lotGraphState.delete(spec.id);
      }
      if(isWeekly(spec)){
        const periodText=daily?(control.period.drilledWeek?'Dias da semana selecionada':`Dias de ${state.weekLimit==null?'todas as semanas':'até 8 semanas'} do período selecionado`):`${state.weekLimit==null?'Todas as semanas':'Até 8 semanas'} do período selecionado`;
        $(`caption-${spec.id}`).textContent=(spec.visualShares?'Proporção visual fixa: 70% Aproveitamento / 30% Perdas · Rótulos e tooltip: valores reais · ':`${daily?'Dia':spec.axis} · ${spec.unit||'%'} · `)+periodText;
      }
      if(spec.allPeriods)$(`caption-${spec.id}`).textContent=`${spec.axis} · ${state.complete?'Histórico completo':'Histórico parcial em carregamento'}, independente do período selecionado`;
      if(spec.calc==='eggUse')$(`caption-${spec.id}`).textContent+=' · Média simples dos percentuais';
      if(spec.source==='extra'){
        const ignored=[...unavailableFilters(state.extra)].filter(key=>selected(key).size).map(key=>filterLabels[key]);
        if(ignored.length)$(`caption-${spec.id}`).textContent+=` · ${ignored.join(' / ')} indisponível nesta fonte`;
      }
    });
  }
  function renderEggRecords() {
    const records=filtered(state.inc),rows=eggOrigin.sortRecords(records,eggSort,D);
    const columns=eggOrigin.recordColumns;
    $('eggSummary').textContent=`${records.length.toLocaleString('pt-BR')} registros · Média dos percentuais: ${format(eggOrigin.average(records,D).eggUse,'%',2)}`;
    $('eggRecords').innerHTML=`<table class="mz-data-table mz-egg-records"><caption class="hidden">Aproveitamento de ovos por registro</caption><thead><tr>${columns.map(([key,name])=>`<th scope="col" aria-sort="${eggSort.key===key?(eggSort.direction==='asc'?'ascending':'descending'):'none'}"><button type="button" class="mz-table-sort" data-egg-sort="${key}" aria-label="${name}: ordenar em ordem ${eggSort.key===key&&eggSort.direction==='asc'?'decrescente':'crescente'}" title="Ordenar por ${name}"><span>${name}</span><span class="mz-sort-indicator" aria-hidden="true">${eggSort.key===key?(eggSort.direction==='asc'?'▲':'▼'):'↕'}</span></button></th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr><th scope="row">${dayLabel(row.date)}</th><td>${escape(groupLabel(row.week,'week'))}</td><td>${escape(row.origin||'—')}</td><td>${escape(row.farm)}</td><td>${escape(row.lot)}</td><td>${escape(row.lineage)}</td><td>${format(row.age,'',0)}</td><td>${format(D.n(row.raw.total),'',0)}</td><td>${format(D.n(row.raw.ovos_incubaveis),'',0)}</td><td>${format(D.n(row.raw.ovos_incubaveis_pct),'%',2)}</td></tr>`).join(''):`<tr><td colspan="10">Sem dados para os filtros selecionados</td></tr>`}</tbody></table>`;
  }
  function render() {return loading.run(renderContent);}
 function renderContent() {
    const rows=filtered(state.rows);
    
    renderFilterControls();renderKpis(rows);renderCharts();if(eggOrigin)renderEggRecords();
    const selection=state.chartSelection;
    $('chartSelectionStatus').classList.toggle('hidden',!selection);
    $('chartSelectionStatus').replaceChildren();
    if(selection){const button=document.createElement('button');button.className='mz-button';button.textContent=`${selection.key==='age'?'Semana de vida':filterLabels[selection.key]||'Período'}: ${selection.label} · Limpar seleção ×`;$('chartSelectionStatus').append(button);}

    $('recordCount').textContent=state.loaded?`${rows.length.toLocaleString('pt-BR')} de ${state.rows.length.toLocaleString('pt-BR')} registros${page.extraTable?` · ${filtered(state.extra,true).length.toLocaleString('pt-BR')} registros ${page.extraTable==='incubacao'?'de incubação':'da curva'}`:''}${eggOrigin?` · ${filtered(state.inc).length.toLocaleString('pt-BR')} registros de aproveitamento`:''}`:'—';
    const dates=rows.map(r=>r.date).sort();
    $('periodCaption').textContent=dates.length?`Período: ${dayLabel(dates[0])} a ${dayLabel(dates.at(-1))}. Percentuais calculados pelas quantidades do período.`:'Sem registros no contexto selecionado.';
    const messages=[];
    if(state.metasError)messages.push(`Meta / STD de ovos de cama indisponível: ${state.metasError}`);
    if(state.loaded&&page.extraTable==='incubacao'&&filtered(state.extra,true).some(r=>D.stockDays(r.raw.dias_estoque).length!==1))messages.push('Estoque médio indisponível nos períodos com várias idades de ovos na mesma linha. O mínimo e o máximo usam as idades informadas; a média exige a quantidade de ovos de cada idade.');
    if(state.loaded&&page.extraTable==='acerto_produtor_producao')messages.push('A curva por lote usa o histórico do Acerto do Produtor; o gráfico diário usa os registros de produção da granja. Selecione um lote para acompanhar sua curva individual.');
    if(eggOrigin&&state.loaded){
      const skip=unavailableFilters(state.extra);skip.add('origin');
      const missing=state.extra.filter(row=>!row.origin&&matches(row,skip)).length;
      if(missing)messages.push(`${missing.toLocaleString('pt-BR')} registro(s) de incubação sem origem identificada em inc. Permanecem na visão sem filtro de origem e ficam fora quando uma origem é marcada.`);
    }
    $('notice').textContent=messages.join(' ');$('notice').classList.toggle('hidden',!messages.length);

  }
  async function loadTable(table,signal,onProgress,{transform=null,size=500}={}) {
    const endpoint=(APP_CONFIG.endpoints.matrizesDados||'/api/portal/matrizes/dados/')+encodeURIComponent(table);
    const records=[],ids=new Set();let total=null,pagesTotal=null,pageSize=null;
    async function fetchPage(pageNumber) {
      const response=await apiGet(endpoint,{pagina:pageNumber,tamanho:size},{signal});
      if(response.tabela!==table||!Array.isArray(response.dados))throw new Error(`Resposta inválida para a tabela ${table}.`);
      const count=Number(response.total),pages=Number(response.total_paginas);
      if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(pages)||pages<0||Number(response.pagina)!==pageNumber)throw new Error(`Paginação inválida em ${table}.`);
      if(total===null){total=count;pagesTotal=pages;pageSize=Number(response.tamanho);}
      if(total!==count||pagesTotal!==pages||pageSize!==Number(response.tamanho))throw new Error('A base mudou durante a consulta. Atualize novamente.');
      if(total>0&&!response.dados.length)throw new Error(`Página incompleta em ${table}.`);
      for(const row of response.dados){if(row.id!=null){if(ids.has(String(row.id)))throw new Error(`Registros repetidos em ${table}.`);ids.add(String(row.id));}records.push(row);}
    }
    const prepared=()=>transform?transform(records):enrich(D.prepare(table,records)).filter(row=>pageId!=='producao'||row.year!=='2025');
    await fetchPage(1);
    if(pagesTotal>1)await fetchPage(pagesTotal);
    const progress=()=>onProgress?.(prepared(),records.length,total,records.reduce((latest,row)=>D.text(row.carregado_em)>latest?D.text(row.carregado_em):latest,''));
    progress();
    // Tail pages usually contain the latest loads. Date completeness is only
    // guaranteed after all pages: the existing API has no date-range parameter.
    const pending=Array.from({length:Math.max(0,pagesTotal-2)},(_,i)=>pagesTotal-1-i);
    for(let i=0;i<pending.length;i+=3){
      await Promise.all(pending.slice(i,i+3).map(fetchPage));
      progress();
    }
    if(records.length!==total)throw new Error(`Consulta incompleta em ${table}: ${records.length} de ${total} registros.`);
    return prepared();
  }
  function enrich(rows) {
    for(const row of rows){
      const machine=settings.machines.find(m=>String(m.empresa)===row.company&&String(m.unidade)===row.unit&&String(m.maquina)===row.machine);
      const origin=settings.lotOrigins.find(m=>String(m.empresa)===row.company&&String(m.unidade)===row.unit&&String(m.lote)===row.lot);
      if(machine)row.stage=machine.estagio;
      if(!eggOrigin&&!row.origin&&origin)row.origin=origin.origem;
    }
    return rows;
  }
  function load() {return loading.run(loadContent);}
 async function loadContent() {
    state.controller?.abort();const controller=new AbortController();state.controller=controller;
    const timeout=setTimeout(()=>controller.abort('timeout'),120000);
    $('refresh').disabled=true;$('error').classList.add('hidden');state.loaded=false;state.complete=false;state.rows=[];state.extra=[];state.inc=[];state.metas=[];state.metasError='';state.latestLoad='';syncDefaultPeriod();
    $('ultimaAtualizacao').textContent='—';$('loadStatus').textContent='Conectando ao Worker';render();
    try {
      const progress=(key,table)=>(rows,count,total,latestLoad)=>{
        if(state.controller!==controller||controller.signal.aborted)return;
        if(latestLoad>state.latestLoad)state.latestLoad=latestLoad;
        renderLastUpdate();
        // A referencia completa de inc deve chegar antes de exibir dados classificados.
        if(eggOrigin){$('loadStatus').textContent=`Carregando ${table}: ${count.toLocaleString('pt-BR')} / ${total.toLocaleString('pt-BR')}`;return;}
        state[key]=key==='extra'?D.preferDaily(rows):rows;
        syncDefaultPeriod();
        state.loaded=true;
        $('loadStatus').textContent=`Prévia parcial do período selecionado · ${table}: ${count.toLocaleString('pt-BR')} / ${total.toLocaleString('pt-BR')} · carregando histórico`;
        render();
      };
      const tasks=[loadTable(page.table,controller.signal,progress('rows',page.table))];
      if(page.extraTable)tasks.push(loadTable(page.extraTable,controller.signal,progress('extra',page.extraTable)));
      if(eggOrigin)tasks.push(loadTable('inc',controller.signal,progress('inc','inc')));
      const metasTask=pageId==='producao'?loadTable('metas',controller.signal,null,{transform:records=>records.filter(row=>!Object.hasOwn(row,'ativo')||row.ativo===true),size:25}).then(records=>{state.metas=records;}).catch(error=>{
        if(controller.signal.aborted)throw error;
        state.metasError=error.message;
      }):Promise.resolve();
      const results=await Promise.all([...tasks,metasTask]);
      if(state.controller!==controller||controller.signal.aborted)return;
      state.rows=results[0];if(page.extraTable)state.extra=D.preferDaily(results[1]);
      if(eggOrigin){
        state.inc=results[2];
        const reference=eggOrigin.buildReference(state.inc);
        for(const row of [...state.rows,...state.inc])row.origin=eggOrigin.canonical(row.raw.origem);
        for(const row of state.extra)row.origin=eggOrigin.resolve(row,reference);
      }
      state.loaded=true;
      // Seleções antigas eram nomes e representavam todos os códigos homônimos.
      // Preserva esse alcance sem escolher silenciosamente apenas uma fazenda.
      function migrateFarmSelection() {
        const values=selected('farm'),rows=allRows(),keys=new Set(rows.map(row=>filterValue(row,'farm')));
        const migrated=new Set();
        for(const value of values){
          if(keys.has(value)){migrated.add(value);continue;}
          const matches=rows.filter(row=>row.farm===value||row.farmName===value);
          if(matches.length)matches.forEach(row=>migrated.add(filterValue(row,'farm')));
          else migrated.add(value);
        }
        state.filters.farm=migrated;
      }
      migrateFarmSelection();if(draft)withDraft(migrateFarmSelection);
      function removeUnavailableFilters() {
        if(pageId==='producao')selected('year').delete('2025');
        const supported=new Set(['year','month','week',...page.filters]);
        for(const key of Object.keys(state.filters)) {
          if(!supported.has(key)||(!(eggOrigin&&key==='origin')&&!allRows().some(r=>r[key]!==''&&r[key]!=null)))delete state.filters[key];
        }
      }
      removeUnavailableFilters();if(draft)withDraft(removeUnavailableFilters);

      syncDefaultPeriod();
      state.complete=true;renderLastUpdate();$('loadStatus').textContent='Dados carregados · histórico completo';render();
    } catch(error) {
      if(state.controller!==controller)return;
      controller.abort();state.rows=[];state.extra=[];state.inc=[];state.loaded=false;$('loadStatus').textContent='Consulta indisponível';
      $('error').textContent=controller.signal.reason==='timeout'?'A consulta excedeu o tempo de espera. Tente atualizar novamente.':error.message;
      $('error').classList.remove('hidden');render();
    } finally {clearTimeout(timeout);if(state.controller===controller)$('refresh').disabled=false;}
  }
  renderShell();attachMobileFilters();render();load();
})();

