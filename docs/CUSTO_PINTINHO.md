# Custo Pintinho

Tela `custo-pintinho.html`, no menu de Matrizes e Incubatório.

Fonte: Custo Incubatório, programa `wsc017d5` (relatório `wsc017r5`), menu 20321, módulo 20121. Empresa 2, sessão unidade 1, unidade do relatório 12, custo G e lista de gastos yes. O código do processo é obtido a cada disparo, nunca fixado.

Banco: `matrizes.custo_pintinho` (linhas oficiais), `matrizes.custo_pintinho_cargas` (auditoria), `matrizes.custo_pintinho_mensal` (uma linha por mês com os dados da tela).

API de leitura existente: `/api/portal/matrizes/dados/custo_pintinho_mensal?tamanho=500`. Mesma autenticação e permissões de Matrizes. Não há credenciais no frontend.

O robô valida período, unidade, conclusão do HTML, saldo de ovos em processo, estoque inicial e entradas de pintos e custo unitário do total. Substitui atomicamente apenas o mês, empresa e unidade correspondentes. Falhas mantêm a última importação. Retomadas reutilizam o processo confirmado e o HTML baixado.

O comparativo conserva as descrições e acrescenta os meses selecionados nas colunas. Quantidade, Valor e Valor Unit. são oficiais. Ausência é —, não zero. Custo Total Pintinho usa o Valor Unit. de CUSTO PINTOS VIAVEIS PRODUZIDOS. Eclosão calculada usa pintos viáveis / ovos transferidos × 100. Custo Taxa de Eclosão é o valor de ovos referente à eclosão / pintos viáveis menos o mesmo valor / quantidade de ovos referente à eclosão. A tela explica as fórmulas e abre todas as linhas de origem ao clicar no valor.

DOP: o valor do gasto consta no relatório. O Custo/Pinto dessas linhas não é informado na fonte e não foi inventado. Os custos atuais podem divergir da planilha de exemplo; nenhuma célula foi preenchida com números fixos da imagem.

Automação: uma etapa na rodada diária de Matrizes. Reconsulta o mês anterior e o precedente, para manter o último fechamento disponível enquanto o mais recente aguarda fechamento. Apenas contas gerais 1–3; conta 4 permanece exclusiva do monitoramento. A periodicidade geral dos outros setores não foi alterada.
