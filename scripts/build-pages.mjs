import fs from 'node:fs';
import vm from 'node:vm';
const context={};vm.createContext(context);
vm.runInContext(fs.readFileSync('assets/js/matrizes-pages.js','utf8'),context);
for(const [id,page] of Object.entries(context.MatrizesPages)) {
  fs.writeFileSync(page.file,`<!DOCTYPE html>
<html lang="pt-BR" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="description" content="BI Matrizes — ${page.subtitle}">
  <link rel="icon" href="assets/img/favicon-granja.png">
  <title>BI Matrizes | ${page.title}</title>
  <script>
    try { const theme = localStorage.getItem('bi-zootecnico-theme'); document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light'; } catch (_) {}
  </script>
  <link rel="stylesheet" href="assets/vendor/geist/index.css">
  <link rel="stylesheet" href="assets/css/zootecnico-base.css?v=20261008-filtros-abertos">
  <link rel="stylesheet" href="assets/css/matrizes.css?v=20261106-fx">
  <link rel="stylesheet" href="assets/css/mobile-filters.css?v=20261028-painel-movel">
  <link rel="stylesheet" href="assets/css/indicator-formulas.css?v=20261106-fx">
  <link rel="stylesheet" href="assets/css/dashboard-heading.css?v=20261127-compact">
<link rel="stylesheet" href="assets/css/matrizes-loading.css?v=20261207-header">
</head>
<body class="matrizes-page" data-page="${id}">
  <div id="matrizesApp"></div>
  <noscript>Ative o JavaScript para consultar os indicadores de Matrizes.</noscript>
  <script src="assets/vendor/echarts/echarts.min.js"></script>
  <script src="assets/js/config.js?v=20261008-filtros-abertos"></script>
  <script src="assets/js/matrizes-loading.js?v=20261207-header"></script>
  <script src="assets/js/api.js?v=20261207-header"></script>
  <script src="assets/js/theme.js?v=20261008-filtros-abertos"></script>
  <script src="assets/js/matrizes-settings.js?v=20261008-filtros-abertos"></script>
  <script src="assets/js/matrizes-data.js?v=20261106-fazenda-codigo"></script>
  <script src="assets/js/matrizes-pages.js?v=20261106-duas-casas"></script>
  <script src="assets/js/formulas-registry.js?v=20261106-fx"></script>
  <script src="assets/js/indicator-formulas.js?v=20261106-fx"></script>
  <script src="assets/js/matrizes-sidebar.js?v=20261008-filtros-abertos-sidebar"></script>
  <script src="assets/js/matrizes-formulas.js?v=20261106-fx"></script>
  <script src="assets/js/matrizes-chart-labels.js?v=20261106-duas-casas"></script>
  <script src="assets/js/matrizes-chart-layout.js?v=20261106-duas-casas"></script>
  <script src="assets/js/matrizes-chart-style.js?v=20261106-duas-casas"></script>
  <script src="assets/js/matrizes-filter-search.js?v=20261023-busca-lotes"></script>
  <script src="assets/js/matrizes-lot-list.js?v=20261106-duas-casas"></script>
  <script src="assets/js/matrizes-period-drill.js?v=20261023-busca-lotes"></script>
${id==='incubatorio'?'  <script src="assets/js/matrizes-egg-origin.js?v=20261023-ordenacao-br"></script>\n':''}  <script src="assets/js/mobile-filters.js?v=20261028-painel-movel"></script>
  <script src="assets/js/matrizes-app.js?v=20261207-header"></script>
</body>
</html>
`,'utf8');
}
const redirects={'producao-curvas.html':'producao.html#card-diaria','incubatorio-historico.html':'incubatorio.html#card-etaria','incubacao.html':'incubatorio.html#card-incubacao'};
for(const [file,target] of Object.entries(redirects))fs.writeFileSync(file,`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BI Matrizes</title><meta http-equiv="refresh" content="0;url=${target}"></head><body><a href="${target}">Abrir relatório</a></body></html>\n`,'utf8');
console.log('Geradas as quatro telas de Matrizes e redirecionamentos das seções anteriores.');

