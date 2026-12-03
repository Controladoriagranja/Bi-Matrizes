# Custo Pintinho

Tela custo-pintinho.html, menu Matrizes e Incubatório. Os valores da tabela são textos, sem links nem abertura por clique.

## Fontes preservadas

- Agrosys wsc017d5 / wsc017r5, empresa 2, unidade de relatório 12, Gerencial, Lista Gastos Sim. As células originais continuam em matrizes.custo_pintinho, inclusive zeros originais.
- Fechamento consolidado do exemplo: Controladoria/Paulo/FechamentoCusto/Fechamento/05.CustoXIndicadorEconomico.xlsx, aba Custo Mensal. Entradas e fórmulas são guardadas em matrizes.custo_pintinho_fechamento. Os números exibidos do fechamento podem diferir da nova consulta do Agrosys.
- A view matrizes.custo_pintinho_mensal reúne as duas bases, com campos linhas (originais) e fechamento (entradas, fórmulas e resultados).
- API existente: /api/portal/matrizes/dados/custo_pintinho_mensal?tamanho=500. Sem credenciais no frontend.

## Regra do exemplo

As fórmulas de cada fechamento são reexecutadas em Decimal e conferidas com os resultados salvos no Excel antes de gravar. Os custos unitários das DOPs não usam divisão pelo número de pintos.

DOP 315 = gasto / (ovos classificados Granja Salomé + estoque inicial ovos + ovos comprados).

DOP 316 = gasto / (consumo de alimentos Matrizes + ovos comprados + ovos incubados).

DOP 317 = gasto / (gastos operacionais Matrizes + ovos incubados + ovos em processo).

As fórmulas 316 e 317 do arquivo somam valores monetários e quantidades no denominador. Foram reproduzidas por solicitação do usuário para obter o mesmo resultado do exemplo; a tela explica essa particularidade. Não são apresentadas como gasto dividido pela quantidade de pintos.

Custo médio ovo = valor de ovos incubados e em processo / quantidade de ovos incubados e em processo - custo unitário da DOP 315.

Custo eclosão = valor dos ovos transferidos / pintos viáveis - valor dos ovos transferidos / quantidade de ovos transferidos.

Custo total = custo médio ovo + três DOPs unitárias + custo eclosão.

Variação usa as mesmas grandezas da planilha. Em estoque com quantidade zero, o custo de comparação é zero, conforme IFERROR original. Ausências reais não viram zero.

## Rotina

O robô custo_pintinho_banco.py, na pasta Matrizes/Custo Pintinho, integra a tarefa diária de Matrizes. Sincroniza o fechamento e consulta os dois últimos meses encerrados no calendário pelo Agrosys, usando apenas contas 1–3. Valida período, saldos e custo unitário antes de substituir o mês atomicamente. Falhas preservam a base anterior. A periodicidade geral dos demais setores não foi alterada.

Quando uma célula de compras antiga vem zerada, o valor é recomposto apenas se os movimentos contábeis permitirem: total de ovos - estoque inicial - transferências - DOP classificação. A célula original é preservada e a regra registrada. Os valores recuperados de julho, agosto e setembro de 2026 conferem com o exemplo.

## Conferência em julho–outubro de 2026

DOP 315: 0,05 / 0,06 / 0,05 / 0,04.
DOP 316: 0,03 / 0,02 / 0,03 / 0,03.
DOP 317: 0,10 / 0,12 / 0,11 / 0,07.
Custo Total Pintinho: 1,98 / 1,88 / 1,81 / 1,81.
