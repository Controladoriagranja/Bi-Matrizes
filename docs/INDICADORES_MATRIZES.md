# Indicadores de Matrizes

As quatro telas (Recria, Produção, Incubatório e Embriodiagnóstico) consultam o Worker da CENTRAL, enviando `Authorization: Bearer` com o token de `sessionStorage.granjabi_auth_token`. Os sete prints são seções dessas telas. Nenhuma credencial Basic é incluída no frontend. As rotas são `/api/portal/matrizes/dados/{tabela}`, com `pagina` e `tamanho`, conforme as respostas fornecidas.

Uma prévia parcial é exibida durante o carregamento; todas as páginas são verificadas antes de indicar histórico completo. Mudanças de total durante a consulta, páginas repetidas ou uma quantidade final diferente do total geram erro e impedem cálculo com base parcial. Não há importação automática da planilha, dados de demonstração nem uso do cache dos prints em produção.

## Regras implementadas — aguardam conferência das medidas do Excel

O usuário informou em 05/10/2026 que vai conferir as regras de cálculo. A implementação abaixo é a proposta de consolidação; ainda não foi reconciliada com as medidas das tabelas dinâmicas do XLSB.

| Indicador | Fonte | Consolidação |
| --- | --- | --- |
| Viabilidade | acerto_produtor_recria | Média de `viab_fem` / `viab_mac` ponderada pelas aves alojadas `cab_femeas` / `cab_macho`; STD pelo mesmo peso |
| Peso, uniformidade, CV | acerto_produtor_recria | Média das medições ponderada pelo saldo de aves do sexo escolhido; peso em gramas, uniformidade/CV em % |
| GAD | acerto_produtor_recria | Gramas de ração por ave por dia: consu_ali_gr_femeas / consu_ali_gr_machos; STD: consu_ali_std_femeas / consu_ali_std_machos. Ponderação pelo saldo de aves do sexo selecionado. Não é ganho de peso |
| Produção semanal e diária | granja | `soma(prod_real_pct × saldo_femeas) / soma(saldo_femeas válido)`. STD: `soma(prod_std_pct × saldo_femeas) / soma(saldo_femeas válido)`. Mesma ponderação nos cards e gráficos |
| Curva por lote | acerto_produtor_producao | `producao` e `producao_std` ponderados por `saldo_femea`, agrupados por idade. O percentual do relatório já considera o intervalo do movimento. Para um mesmo lote/galpão, preferir registros diários quando presentes, evitando misturar diário e semanal |
| Aproveitamento na granja | granja | `100 × soma(incubaveis_granja) / soma(ovos_produzidos)`; perdas = 100 − aproveitamento |
| STD aproveitamento | granja | `aprov_std_pct` ponderado pelos ovos produzidos; conferir se esse STD se refere ao aproveitamento na granja ou no incubatório |
| Ovos de cama e categorias de perdas | granja | `100 × soma(quantidade da categoria) / soma(ovos_produzidos)`; categorias do print: trincado, vazado, sujo, duas_gemas, deformado, pequeno. `sujoni` não é somado automaticamente a sujo: confirmar a relação entre esses campos |
| Eclosão semanal, mensal, anual e por idade | eclosao | `100 × soma(nascidos) / soma(quantid)`; `eclosao_std` ponderado por `quantid` |
| Descarte de pintos | eclosao | `100 × soma(descarte) / soma(nascidos)`, consistente com `coluna_4` no exemplo recebido |
| Faixas etárias | eclosao | Até 35 semanas; 36–50; a partir de 51. Cada faixa usa suas próprias quantidades |
| Incubação | incubacao | Soma de `quantidade` por semana de `data_incubacao`; `perdidos` não é descontado sem confirmação da regra |
| Estoque mínimo / máximo | incubacao | Extremos dos dias explícitos em `dias_estoque`, incluindo listas como `04-03-02-` |
| Estoque médio | incubacao | Ponderado por `quantidade` apenas se cada linha do grupo trouxer um único dia de estoque. Indisponível quando há múltiplos dias ou dias ausentes, pois não existe a quantidade por dia |
| Não eclodidos / eclosão | embrio | Quantidades `nao_eclodidos` / `nascidos`, divididas por `incubados` |
| Infertilidade | embrio | `100 × soma(qtde) / soma(total_analisado)`; STD `std` ponderado pela amostra |
| Mortalidade inicial / intermediária / final | embrio | `qtde_2` / `qtde_3` / `qtde_4` divididas por `total_analisado`; STD `std_2` / `std_3` / `std_4` ponderados pela mesma amostra |
| Trincados incubadora / transferência | embrio | `qtde_7` / `qtde_8` divididas por `total_analisado` |
| Contaminados | embrio | `(qtde_9 + qtde_10) / total_analisado × 100`, bacterianos + fúngicos; STD `std_9 + std_10`, ponderado pela amostra |

Diferenças de produção, viabilidade e eclosão são apresentadas em pontos percentuais. Diferença de peso é percentual relativo ao STD. Denominadores zero/ausentes geram ausência de medição, não zero. Em pesagem, uniformidade e CV, o zero dos exemplos é tratado como ausência de medição. Os zeros das contagens são mantidos como quantidades válidas.

Datas brasileiras com dois ou quatro dígitos de ano e datas ISO são aceitas. Semanas usam calendário ISO e incluem o ano no agrupamento. Confirmar se a reunião semanal utiliza outro calendário. Datas da incubação e da eclosão são filtradas pela etapa de cada tela, não pelas datas de extração da carga.

## Identidade e cargas

Acerto: última carga para a mesma empresa/unidade/fazenda/lote/galpão/lado/data/sexo/granularidade. Demais fontes: eliminar apenas fatos exatamente iguais desconsiderando metadados de carga. Sem identificador de remessa/batelada, não é seguro tratar fatos com quantidades diferentes como atualização da mesma linha. Confirmar como a API substitui cargas que se sobrepõem.

Para compartilhar os filtros de Produção, o lote do Acerto no formato numérico `399.08P` é exibido como lote `399`, mantendo o galpão em campo próprio. Galpões numéricos `08` e `8` usam a mesma chave. A identidade original do relatório é preservada no registro bruto e no controle de cargas. Lotes alfanuméricos como `PL3306-26` não são alterados.

Linhas sem data real, sem lote ou com lote Total/Subtotal não entram nos indicadores. Os totais de registros exibidos são os detalhes válidos após esse tratamento; a contagem bruta retornada pela API é verificada ao concluir o carregamento.

## Pendências em standby

- Conferência das medidas com o Excel, incluindo ponderação de Recria, limites das faixas etárias e calendário de semanas.
- Meta de descarte e meta de incubação: não existem nas respostas fornecidas. Permanecem sem linha de meta até configurar valores confirmados em `assets/js/matrizes-settings.js`.
- Estágio da incubadora e origem nas fontes sem esses campos: são filtros opcionais. As telas mostram somente os filtros com dados disponíveis. Não inferir a origem pelo prefixo do lote nem o estágio pelo número da máquina. Há pontos de extensão para cadastros explícitos nas configurações.
- Distribuição de ovos por dia de estoque para calcular a média onde `dias_estoque` contém listas.
- Relatório de Monitoria Sanitária: aparece no menu da planilha, mas não há print próprio nem tabela correspondente nas sete respostas. Não foi criado um relatório com dados presumidos.
- Acesso autenticado real ao Worker para validar resposta completa, permissões e comportamento em produção. A sessão da CENTRAL não estava disponível aos testes; testes de integração usam respostas simuladas com o mesmo contrato e os exemplos fornecidos.

## Aparência e publicação

`assets/css/zootecnico-base.css` é uma cópia integral da folha de estilos do projeto irmão `bi-zootecnico` em 05/10/2026. `assets/css/matrizes.css` define os componentes específicos sobre as mesmas variáveis. A fonte local é Geist Variable; chave de tema: `bi-zootecnico-theme`.

Entradas ativas: `index.html`, `producao.html`, `incubatorio.html`, `embrio.html`. As seções de curvas, idade/histórico e incubação/estoque estão reunidas nas telas principais. Os três endereços antigos redirecionam para essas seções. Os arquivos antigos de diagnóstico/detalhes/fórmulas e as cópias antigas dentro de `assets/` não fazem parte da navegação nova. Publicar a raiz do projeto; não publicar `assets/` como raiz.

O gráfico anual consulta todos os períodos mantendo as dimensões selecionadas; os demais gráficos usam o período dos filtros. Em incubação/estoque, dimensões ausentes na tabela `incubacao` (como origem ou linhagem sem cadastro) não são aplicadas e essa limitação é informada no cabeçalho do gráfico quando o filtro é selecionado.

Validação local: `node --test tests/matrizes-data.test.cjs`; verificação de integração/layout: `node tests/matrizes-browser.mjs` com Playwright instalado. Os exemplos reais são lidos dos anexos locais somente para testes e não são incluídos no site.

## Carregamento e filtros

O frontend consulta a primeira e a última página e depois as intermediárias em grupos de três. O início automático continua no primeiro dia de dois meses antes do mês corrente; o fim acompanha a data de evento mais recente das fontes da página. Fora de Incubatório, uma prévia parcial é apresentada durante o carregamento; Incubatório aguarda suas três fontes completas. A mensagem de histórico completo só aparece após validar todos os registros. A rota existente aceita apenas paginação, sem filtros de data: o período só tem cobertura garantida ao terminar a consulta. Filtrar datas e excluir 2025 no servidor exigem suporte adicional no backend; por enquanto 2025 é removido dos indicadores, das opções e das curvas de Produção no frontend.

As opções dos filtros respeitam os demais filtros ativos. Gráficos usam SVG para preservar nitidez na ampliação. GAD: referência técnica https://pt.engormix.com/avicultura/manejo-pintinhos/manejo-recria-matrizes-com_a38190/.

## Período inicial e seleção de meses

O período inicial mantém o começo no primeiro dia de dois meses antes do mês corrente (em outubro de 2026: 01/08/2026), mas a Data final automática usa o maior evento válido das fontes da tela, ou hoje quando não há eventos válidos. Datas de carga e competências de metas não definem esse fim. Limpar filtros ativa esse período dinâmico. Selecionar meses remove a restrição das datas e das semanas anteriores, mantendo os demais filtros de negócio. A sessão distingue fim automático de seleção manual; intervalos antigos sem essa indicação são preservados para não apagar consultas históricas. Para adotar o novo padrão em uma tela com intervalo antigo salvo, basta clicar Limpar filtros uma vez. Detalhes e evidências em CORRECAO_PERIODO_DINAMICO.md.

Gráficos agrupados por semana do calendário usam os oito últimos grupos reais do período filtrado. Recria mantém todas as semanas de vida disponíveis no período filtrado, sem limite de oito, conforme a planilha de referência. Não inventam valores quando há menos de oito semanas. Gráficos diários, mensais, anuais e curvas por idade mantêm sua granularidade própria. As funções de período e agrupamento estão centralizadas em matrizes-data.js.

O botão Mostrar Todas as Semanas retira o limite de oito grupos sem alterar o período nem os filtros de negócio; o mesmo botão permite voltar ao limite.

Os quatro gráficos de Recria têm domínio explícito de semanas de vida 1 a 22. Semanas sem medições nos filtros ficam sem valores (não são convertidas em zero). Curvas de Produção e Incubatório por idade mantêm os domínios próprios da planilha, sem serem forçadas para 1 a 22.

Os quatro cards de Recria consolidam todas as linhas que atendem aos filtros. Viabilidade é ponderada pelas aves alojadas; Uniformidade, Peso Médio e GAD pelo saldo de aves, usando apenas medições válidas para cada indicador. Não usam apenas a última semana de vida.

Atualização: os cards usam média aritmética simples dos valores válidos por registro filtrado (soma ÷ contagem), exceto Produção de Ovos e STD, que usam média ponderada pelo saldo de fêmeas conforme a atualização de 18/12/2026. Esta regra substitui a ponderação dos cards descrita acima; os gráficos continuam com suas regras próprias. O botão ƒx em cada card exibe campo/fórmula por registro, fonte, quantidade de valores válidos e cálculo do contexto atual. Implementação isolada em simpleIndicators e matrizes-formulas.js, sem dependência das contas do Zootécnico.

A apresentação é centralizada em matrizes-chart-style.js: rótulos acima de colunas simples, internos nos segmentos empilhados, rótulos em linhas puras, sem rótulos nas linhas de gráficos mistos. Linhas mistas usam espessura 3,5 e paleta de contraste por tema. A seleção de rótulos relevantes é controlada por matrizes-chart-labels.js; valores completos permanecem na consulta Dados e nos tooltips.

## Rótulos responsivos por tipo de gráfico

As páginas usam ECharts com SVG. `matrizes-chart-labels.js` trata barras e linhas separadamente: todos os valores válidos de barras (inclusive STD constante) são candidatos; nas linhas puras, extremos, mudanças e intermediários têm seleção proporcional à área real e ao intervalo visível. Em gráficos mistos não há rótulos permanentes nas linhas.

`matrizes-chart-layout.js` mede os textos em Geist pelo renderizador, usa as coordenadas atuais dos pontos e os retângulos atuais das barras e resolve colisões. A largura útil do plot, as categorias visíveis e os grupos de barras definem a largura por barra. O texto fica horizontal acima quando cabe, com duas alturas auxiliares se o par de barras continuar próximo por causa de barMaxWidth; caso contrário, a camada SVG aplica rotação de 90° em torno do centro do rótulo. Cada barra continua sendo candidata: a omissão só ocorre se não houver espaço legível.

Nas empilhadas, segmentos grandes tentam texto interno. Segmentos pequenos tentam posições externas laterais/acima, com guia fina na cor da série. As posições externas evitam outras barras e rótulos. Linhas puras tentam acima, abaixo e deslocamentos adicionais, usando guias quando necessário; o fundo neutro do tema impede que a série atravesse o texto.

A camada silenciosa usa identificadores estáveis para cada texto, fundo e guia, sem interceptar mouse/toque ou substituir tooltip. O `ResizeObserver` de cada `.mz-chart` agenda em animation frame o resize e o recálculo. A expansão espera o container assumir seu tamanho; o zoom usa a extensão real do eixo do ECharts e mantém índices originais, pois callbacks nativos usam índices internos após filtrar. Não se altera o array de valores. A assinatura da geometria evita ciclos de finished/setOption/graphic.

Clicar num ponto/coluna aplica uma seleção temporária pela dimensão do gráfico (semana de vida, semana do calendário, data, mês ou ano) a todos os gráficos e cards da tela. Clicar numa área vazia ou em Limpar seleção restaura os filtros anteriores. A seleção não modifica os dados nem substitui os filtros persistidos da sessão.

Aproveitamento na Granja usa a convenção visual solicitada de barras 70/30 para destacar os dois segmentos. Esta proporção é declarada no subtítulo e não representa os percentuais reais. Os rótulos, tooltip e tabela Dados preservam aproveitamento e perdas calculados; a linha de meta continua com seu valor real. O tooltip mantém todas as séries e as unidades configuradas, independentemente dos rótulos permanentes.

A coluna de filtros mantém 215 px (190 px no breakpoint intermediário).

Tipos de apresentação: percentuais usam % nos eixos, rótulos, tooltip e tabela. Peso médio e STD de peso usam duas casas decimais (g); diferença de peso permanece percentual. GAD e STD de GAD são exibidos sem casas decimais (g/ave/dia). Incubação e estoque usam duas casas decimais, preservando ovos/dias como unidades; seguem a política de seu tipo de gráfico. O arredondamento é apenas visual, sem mudar valores ou cálculos. Aproveitamento mantém a proporção visual 70/30.



## Fluxo mobile do relatório

Até 780 px (e no telefone em paisagem até 1024 px com altura até 600 px), `.mz-layout` usa fluxo de blocos na própria área de rolagem. O painel de filtros cresce pela altura do conteúdo, sem rolagem interna nem compressão de tracks de grid. A margem de 24 px separa filtros e relatório; expandir um seletor empurra o restante para baixo. Em telas até 480 px, o cabeçalho organiza identificação e ações em duas linhas e os cards ficam em uma coluna. O cabeçalho continua fixo e sua altura é medida. A regra aplica-se às quatro telas e também ao iframe da CENTRAL. Cálculos e filtros mantêm seu comportamento.

O teste de navegador verifica retângulos (fim dos filtros antes do início do relatório), abertura de seletores, filtros mensais, limpeza, menu, ampliação, rolagem e cortes de cabeçalho em 320, 360, 390, 430, 768 px e 844 px em paisagem. Também verifica as quatro páginas no iframe mobile.


## Controles de filtros

Os dropdowns são gerados por `filterChoice` em `matrizes-app.js`. Todas as listas têm pesquisa compartilhada, seguida da caixa Selecionar tudo; os dois controles ficam fixos no topo da área de opções com fundo do tema. A busca ignora caixa e acentos, preserva marcações e oferece X e Nenhum resultado. O atributo hidden prevalece sobre o display das opções, garantindo que a busca também as oculte visualmente. A caixa alterna seleção/desmarcação e informa o estado parcial nativo (`indeterminate` e `aria-checked=mixed`). Sua ação se aplica apenas às opções visíveis e mantém as seleções fora da pesquisa. Nenhum resultado deixa o controle desabilitado.

Meses mantém suas caixas atuais, sem Selecionar tudo. Sexo continua selecionando exclusivamente Fêmeas ou Machos, conforme autorizado. Datas são controles de intervalo, sem seleção em massa.

Linhagem e Lote ficam consecutivos, em linhas próprias no mobile. Como os demais seletores, permanecem abertos ao marcar ou desmarcar opções, inclusive Selecionar tudo, sem abrir outro filtro automaticamente. A cascata de opções e a posição de rolagem são preservadas. O título abre ou fecha a lista e Escape a fecha. Carregar o relatório e limpar filtros não abrem seletores.

Limpar filtros faz parte do cabeçalho fixo à direita e mantém o estilo do Zootécnico. Em largura até 480 px, aparece como ícone com nome acessível. O reset mantém a rotina de dados existente (filtros, seleção temporária dos gráficos e período padrão); os seletores são fechados, a busca é esvaziada e os estados de seleção total/parcial recalculados. Sexo mantém sua escolha, como antes.


## Meta / STD de ovos de cama

A tela de Produção carrega `matrizes.metas` pelo Worker em `/api/portal/matrizes/dados/metas`, com Bearer da sessão e tamanho solicitado de 25. Reutiliza a paginação validada das demais tabelas, carregando todas as páginas. Os registros ativos ficam no estado compartilhado `metas`; esse carregamento não ocorre na função de desenho.

Somente a série Meta / STD do gráfico Ovos de cama consulta `indicador_codigo = ovos_cama`, associando o mês/ano da primeira data real disponível da semana no histórico completo a `referencia_mes` e lendo `valor_meta`. Essa referência também resolve semanas que atravessam meses e permanece estável ao filtrar fazenda, lote, linhagem ou parte das datas. Não se interpreta o mês pela label da semana e não se pondera a meta por quantidades.

Mês sem meta ativa, valor inválido ou cadastros conflitantes gera `null`, sem zero, repetição do último valor ou fallback fixo. Falha ao consultar metas mantém as séries reais e informa a indisponibilidade. A série real de ovos de cama e os demais indicadores permanecem inalterados. Os testes usam valores sintéticos distintos entre outubro e novembro, além de dezembro sem cadastro, para verificar a ausência de hardcode.


## Produção e STD — atualização de 18/12/2026

Produção de Ovos e STD são exceções à regra de média simples dos cards: em cards, gráficos, Dados e Lote, usar `SUM(percentual × saldo de fêmeas) / SUM(saldo de fêmeas válido)`, equivalente a SOMARPRODUTO / SOMA. Na fonte granja, usar prod_real_pct e prod_std_pct com saldo_femeas. Nas curvas, producao e producao_std com saldo_femea. Sem saldo positivo ou percentual válido, retornar ausência; zero percentual com saldo positivo é válido. Arredondar somente na apresentação. A regra de ovos/saldo citada acima foi substituída para Produção. Os demais indicadores mantêm suas regras.
