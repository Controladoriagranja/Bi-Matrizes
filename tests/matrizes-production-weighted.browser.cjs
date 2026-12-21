const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const granja=[{id:1,data:'2026-10-28',lote:'A',saldo_femeas:100,prod_real_pct:20,prod_std_pct:70},
{id:2,data:'2026-10-29',lote:'A',saldo_femeas:900,prod_real_pct:80,prod_std_pct:80}].map(r=>({...r,granja:'1972 - FAZENDA',granja_codigo:'1972',empresa_codigo:'2',unidade_codigo:'1',galpao:'1',linhagem:'COBB',idade:40,ovos_produzidos:99,incubaveis_granja:90,cama:9,carregado_em:'2026-10-30T10:00:00'}));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}fs.readFile(file,(e,data)=>{res.writeHead(e?404:200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(e?'404':data);});});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.addInitScript(()=>{
 sessionStorage.setItem('granjabi_auth_token','synthetic-weighted-test');
 sessionStorage.setItem('bi-matrizes-filtros-v3-Produção',JSON.stringify({start:'2026-10-28',end:'2026-10-29',endMode:'manual',filters:{}}));
 });
 await context.route('https://api-bi-granja.controladoriagb05.workers.dev/**',route=>{
 const u=new URL(route.request().url()),table=u.pathname.split('/').at(-1),rows=table==='granja'?granja:[];
 return route.fulfill({json:{tabela:table,pagina:1,tamanho:1000,total:rows.length,total_paginas:1,dados:rows}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/producao.html');
 await page.locator('#loadStatus').filter({hasText:'histórico completo'}).waitFor();
 assert.equal(await page.locator('.mz-kpi').first().locator('strong').textContent(),'74,00%');
 assert.match(await page.locator('.mz-kpi').first().locator('small').textContent(),/ponderada.*fêmeas/);
 const series=await page.evaluate(()=>echarts.getInstanceByDom(document.getElementById('chart-producao')).getOption().series.map(s=>s.data));
 assert.equal(series[0][0],74);assert.equal(series[1][0],79);assert.equal(series[2][0],-5);
 await page.locator('.mz-kpi').first().locator('.if-button').click();
 assert.match(await page.locator('#indicatorFormulaDialog .if-selected').textContent(),/prod_real_pct × saldo_femeas/);
 assert.doesNotMatch(await page.locator('#indicatorFormulaDialog .if-selected').textContent(),/média simples/);
 await page.keyboard.press('Escape');
 const card=page.locator('#card-producao');await card.locator('input[value=dia]').check();
 const daily=await page.evaluate(()=>echarts.getInstanceByDom(document.getElementById('chart-producao')).getOption().series.map(s=>s.data));
 assert.deepEqual(daily[0],[20,80]);assert.deepEqual(daily[1],[70,80]);
 await card.locator('input[value=lote]').check();
 assert.match(await card.locator('.mz-lot-list').textContent(),/74,00/);
 assert.match(await card.locator('.mz-lot-list').textContent(),/79,00/);
 assert.equal(await page.locator('.mz-kpi').first().locator('strong').textContent(),'74,00%');
 await fs.promises.mkdir(path.join(root,'artifacts/ponderacao-ovos'),{recursive:true});
 await page.screenshot({path:path.join(root,'artifacts/ponderacao-ovos/producao.png')});
 assert.deepEqual(errors,[]);console.log('PASS: KPI 74%, STD 79%, fórmula, gráfico semanal, diário e Lote; sem erros JS.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
