const {test}=require('node:test'),assert=require('node:assert/strict');
const D=require('../assets/js/matrizes-data.js');
const near=(a,b)=>assert.ok(a!==null&&Math.abs(a-b)<1e-9,`${a} != ${b}`);
const rows=[{raw:{saldo_femeas:100,prod_real_pct:20,prod_std_pct:70,ovos_produzidos:90,incubaveis_granja:81}},
 {raw:{saldo_femeas:900,prod_real_pct:80,prod_std_pct:80,ovos_produzidos:90,incubaveis_granja:45}}];
test('SOMARPRODUTO/SOMA usa percentual real da fonte e não ovos/fêmeas nem média simples',()=>{
 const value=D.production(rows);near(value.production,74);near(value.productionStd,79);near(value.diff,-5);
 const card=D.simpleIndicators(rows,'production');near(card.production,74);near(card.productionStd,79);near(card.diff,-5);
 // Other KPI rules remain arithmetic means: 90% and 50% -> 70%.
 near(card.use,70);near(value.use,70);
});
test('zero percentual é medição; saldo zero, negativo ou ausente não tem peso',()=>{
 const result=D.production([{raw:{prod_real_pct:0,prod_std_pct:0,saldo_femeas:100}},
 {raw:{prod_real_pct:100,prod_std_pct:100,saldo_femeas:0}},
 {raw:{prod_real_pct:100,saldo_femeas:-100}},{raw:{prod_real_pct:100}}]);
 assert.equal(result.production,0);assert.equal(result.productionStd,0);
 assert.equal(D.production([]).production,null);
 assert.equal(D.production([{raw:{ovos_produzidos:90,saldo_femeas:100}}]).production,null);
});
test('valores ausentes mantêm denominadores válidos independentes para real e STD',()=>{
 const result=D.production([...rows,{raw:{saldo_femeas:1000,prod_real_pct:null,prod_std_pct:0}}]);
 near(result.production,74);near(result.productionStd,39.5);
 const b=D.production([{raw:{saldo_femeas:'1.000',prod_real_pct:'77,28',prod_std_pct:'76,10'}}]);
 near(b.production,77.28);near(b.productionStd,76.1);
});
test('curva usa o mesmo peso para cards e gráfico sem mudar o percentual semanal',()=>{
 const curve=[{raw:{saldo_femea:100,producao:20,producao_std:70}},{raw:{saldo_femea:900,producao:80,producao_std:80}}];
 near(D.curve(curve).production,74);near(D.simpleIndicators(curve,'curve').production,74);
 near(D.simpleIndicators(curve,'curve').productionStd,79);
});
