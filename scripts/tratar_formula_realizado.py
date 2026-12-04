"""Transforma blocos wfr100r2 em registros de ingredientes com os dados da ordem.

Não altera o Excel de origem. Totais são conferidos antes da publicação da saída.
"""
import argparse
import csv
import gzip
import hashlib
import json
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

HEADERS = ['Empresa', 'Unidade', 'Data Produção', 'Ordem Produção', 'Código Fórmula Ordem',
           'Seq. Ordem', 'Produto Produzido', 'Arquivo Produção', 'Batches',
           'Peso Bruto Ordem', 'Peso Líquido Ordem', '% Quebra Ordem', '% Quebra Real Ordem',
           'Diferença Ordem', 'Código Fórmula Item', 'Seq. Item', 'Código Item', 'Ingrediente',
           'Fórmula Item', 'Cálculo Item', 'Uso Item (kg)', '% Uso Item', 'Diferença Item',
           'Diferença Item (%)', 'Linha Ordem Origem', 'Linha Item Origem']
ORDER_HEADER = ['Data#Fecha', 'Ordem#Orden', 'Formula', 'Seq.#Sec', 'Descricao#Descripción',
                'Arquivo#Arquivo', 'Batchs#Lotes', 'Peso Bruto', 'Peso Liquido#Peso Neto',
                '% Quebra#% Quiebra', '% Quebra Real#% Quiebra Real', 'Diferenca#Diferencia']
ITEM_HEADER = {0: 'Formula', 2: 'Seq.#Sec', 4: 'Item#Artículo', 5: 'Descricao#Descripción',
               6: 'Fórmula', 7: 'Cálculo', 8: 'Uso (kg', 9: '% Uso',
               10: 'Diferença#Diferencia', 11: 'Dif %', 12: '-'}


def number(v):
    if v is None or isinstance(v, bool):
        raise ValueError('Valor numérico ausente ou inválido')
    n = Decimal(str(v))
    if not n.is_finite():
        raise ValueError('Número não finito')
    return n


def code(v):
    if isinstance(v, (int, float, Decimal)):
        n = number(v)
        if n != n.to_integral_value():
            raise ValueError('Código numérico fracionário')
        return str(int(n))
    if v is None:
        raise ValueError('Código ausente')
    return str(v).strip()


def transform(source, destination, empresa='1', unidade='53'):
    from openpyxl import load_workbook
    destination.mkdir(parents=True, exist_ok=True)
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
    csv_final = destination / 'producao_formula_realizado_tratado.csv.gz'
    csv_temp = destination / 'producao_formula_realizado_tratado.csv.gz.part'
    json_final = destination / 'dados.jsonl'
    json_temp = destination / 'dados.jsonl.part'
    workbook = load_workbook(source, read_only=True, data_only=True)
    report = {'origem': source.name, 'sha256_origem': source_hash, 'empresa': str(empresa), 'unidade': str(unidade),
              'ordens': 0, 'ingredientes': 0, 'blocos_conferidos': 0,
              'diferencas_formula_peso_bruto': 0, 'diferencas_calculo_peso_bruto': 0,
              'diferencas_uso_peso_liquido': 0,
              'maior_diferenca_uso_peso_liquido': Decimal(0),
              'amostras_diferencas_uso_peso_liquido': [],
              'ordens_fora_periodo_consulta': 0,
              'amostras_ordens_fora_periodo_consulta': [],
              'menor_data_ordem': None, 'maior_data_ordem': None,
              'peso_bruto_ordens': Decimal(0), 'peso_liquido_ordens': Decimal(0),
              'uso_itens_kg': Decimal(0), 'maior_diferenca_soma_total': Decimal(0),
              'linhas_descartadas': 0}
    current, buffer, current_line = None, [], None
    seen = set()
    metadata = {}
    expected_items_header = False
    order_header_seen = False
    try:
        with gzip.open(csv_temp, 'wt', encoding='utf-8-sig', newline='') as output, json_temp.open('w', encoding='utf-8') as json_output:
            writer = csv.writer(output, delimiter=';')
            writer.writerow(HEADERS)
            for lineno, row in enumerate(workbook.active.iter_rows(values_only=True), 1):
                if lineno <= 8:
                    if lineno == 2 and 'wfr100r2' not in str(row[1] or ''):
                        raise ValueError('Relatório diferente de wfr100r2')
                    if lineno == 6:
                        if not all(isinstance(row[i], (date, datetime)) for i in (0, 1)):
                            raise ValueError('Período do relatório ausente')
                        metadata = {'inicio': row[0].date() if isinstance(row[0], datetime) else row[0],
                                    'fim': row[1].date() if isinstance(row[1], datetime) else row[1]}
                    report['linhas_descartadas'] += 1
                    continue
                if not any(v is not None for v in row):
                    report['linhas_descartadas'] += 1
                    continue
                first = row[0]
                if first == ORDER_HEADER[0]:
                    if current is not None or [str(v or '').strip() for v in row[:12]] != ORDER_HEADER:
                        raise ValueError(f'Cabeçalho da ordem inesperado na linha {lineno}')
                    order_header_seen = True
                    report['linhas_descartadas'] += 1
                    continue
                if isinstance(first, (date, datetime)):
                    if current is not None or not order_header_seen:
                        raise ValueError(f'Nova ordem sem fechamento/cabeçalho na linha {lineno}')
                    dt = first.date() if isinstance(first, datetime) else first
                    # A janela consultada pode incluir ordens datadas do mês anterior.
                    # Preservar a data da ordem e registrar a diferença, sem filtrá-la.
                    iso = dt.isoformat()
                    report['menor_data_ordem'] = min(report['menor_data_ordem'] or iso, iso)
                    report['maior_data_ordem'] = max(report['maior_data_ordem'] or iso, iso)
                    if not metadata['inicio'] <= dt <= metadata['fim']:
                        report['ordens_fora_periodo_consulta'] += 1
                        if len(report['amostras_ordens_fora_periodo_consulta']) < 20:
                            report['amostras_ordens_fora_periodo_consulta'].append({
                                'ordem': code(row[1]), 'data': iso, 'linha_ordem': lineno,
                                'codigo_formula': code(row[2]), 'sequencia_ordem': code(row[3])})
                    current_line = lineno
                    current = [str(empresa), str(unidade), dt.isoformat(), code(row[1]), code(row[2]), code(row[3]),
                               row[4], row[5], *row[6:12]]
                    key = tuple(current[:6])
                    if key in seen:
                        raise ValueError('Identificação de ordem repetida')
                    seen.add(key)
                    for value in row[6:12]:number(value)
                    buffer = []
                    expected_items_header = True
                    order_header_seen = False
                    report['ordens'] += 1
                    report['linhas_descartadas'] += 1
                    continue
                if first == 'Formula':
                    if not current or not expected_items_header or any(str(row[i] or '').strip() != label for i, label in ITEM_HEADER.items()):
                        raise ValueError(f'Cabeçalho dos ingredientes inesperado na linha {lineno}')
                    expected_items_header = False
                    report['linhas_descartadas'] += 1
                    continue
                if isinstance(first, (int, float)):
                    if current is None or expected_items_header:
                        raise ValueError('Ingrediente sem ordem identificada')
                    if any(row[i] is not None for i in (1, 3, 12)):
                        raise ValueError('Dados em colunas sem cabeçalho de ingrediente')
                    if code(first) != current[4]:
                        raise ValueError('Código da fórmula do ingrediente diverge da ordem')
                    for value in row[6:12]:number(value)
                    buffer.append([*current, code(row[0]), code(row[2]), code(row[4]), row[5], *row[6:12], current_line, lineno])
                    continue
                if isinstance(first, str) and first.startswith('Total'):
                    if current is None or not buffer or expected_items_header:
                        raise ValueError('Total sem ingredientes ou ordem')
                    sums = [sum((number(v[i]) for v in buffer), Decimal(0)) for i in (18, 19, 20)]
                    for actual, expected in zip(sums, row[6:9]):
                        difference = abs(actual - number(expected))
                        report['maior_diferenca_soma_total'] = max(report['maior_diferenca_soma_total'], difference)
                        if difference > Decimal('.01'):
                            raise ValueError(f'Soma dos ingredientes diverge do total na linha {lineno}')
                    # O histórico tem uso de insumos diferente do peso líquido produzido.
                    # A integridade da extração é conferida contra o rodapé do próprio bloco.
                    # Não transformar uma diferença presente na origem em erro de importação.
                    delta_uso = sums[2] - number(current[10])
                    report['maior_diferenca_uso_peso_liquido'] = max(
                        report['maior_diferenca_uso_peso_liquido'], abs(delta_uso))
                    if abs(delta_uso) > Decimal('.01'):
                        report['diferencas_uso_peso_liquido'] += 1
                        if len(report['amostras_diferencas_uso_peso_liquido']) < 20:
                            report['amostras_diferencas_uso_peso_liquido'].append({
                                'ordem': current[3], 'data': current[2],
                                'codigo_formula': current[4], 'sequencia_ordem': current[5],
                                'linha_ordem': current_line, 'peso_liquido': str(current[10]),
                                'uso_ingredientes_kg': str(sums[2]), 'diferenca_kg': str(delta_uso)})
                    report['diferencas_formula_peso_bruto'] += abs(sums[0] - number(current[9])) > Decimal('.01')
                    report['diferencas_calculo_peso_bruto'] += abs(sums[1] - number(current[9])) > Decimal('.01')
                    report['peso_bruto_ordens'] += number(current[9])
                    report['peso_liquido_ordens'] += number(current[10])
                    report['uso_itens_kg'] += sums[2]
                    for values in buffer:
                        if len(values) != len(HEADERS):raise ValueError('Número de colunas inconsistente')
                        writer.writerow(values)
                        json_output.write(json.dumps(values, ensure_ascii=False) + '\n')
                    report['ingredientes'] += len(buffer)
                    report['blocos_conferidos'] += 1
                    report['linhas_descartadas'] += 1
                    current, buffer = None, []
                    continue
                raise ValueError(f'Linha não reconhecida: {lineno}')
        if current is not None or not report['ingredientes']:
            raise ValueError('Relatório incompleto ou sem ingredientes')
        if hashlib.sha256(source.read_bytes()).hexdigest() != source_hash:
            raise ValueError('Arquivo original mudou durante o processamento')
        report.update(inicio=metadata['inicio'].isoformat(), fim=metadata['fim'].isoformat(), colunas=HEADERS,
                      observacao='Pesos e percentuais da ordem são repetidos em cada ingrediente; agregar esses campos uma vez por ordem. Somas dos ingredientes conferidas contra os totais do bloco. Uso dos ingredientes e peso líquido da ordem podem diferir na origem; os dois valores foram preservados.')
        csv_temp.replace(csv_final)
        json_temp.replace(json_final)
        (destination / 'conferencia.json').write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding='utf-8')
        return report
    finally:
        workbook.close()


def export_excel(destination, report):
    """Grava em fluxo, evitando carregar as 81 mil linhas na memória."""
    from openpyxl import Workbook
    from openpyxl.cell import WriteOnlyCell
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.table import Table, TableStyleInfo

    workbook = Workbook(write_only=True)
    sheet = workbook.create_sheet('Ingredientes')
    sheet.freeze_panes = 'E2'
    for i in range(1, len(HEADERS) + 1):
        sheet.column_dimensions[get_column_letter(i)].width = 19
    for col, width in [('G', 30), ('H', 96), ('R', 38)]:
        sheet.column_dimensions[col].width = width
    sheet.row_dimensions[1].height = 42
    header = []
    for value in HEADERS:
        cell = WriteOnlyCell(sheet, value)
        cell.font = Font(name='Calibri', bold=True, color='FFFFFF', size=11)
        cell.fill = PatternFill('solid', fgColor='173F50')
        cell.alignment = Alignment(wrap_text=True, vertical='center')
        header.append(cell)
    sheet.append(header)
    count = 0
    with (destination / 'dados.jsonl').open(encoding='utf-8') as source:
        for line in source:
            values = json.loads(line)
            cells = []
            for index, value in enumerate(values):
                cell = WriteOnlyCell(sheet, datetime.fromisoformat(value) if index == 2 else value)
                # Textos da origem permanecem textos, mesmo se começarem com '='.
                if isinstance(value, str) and index != 2:
                    cell.data_type = 's'
                if index == 2:
                    cell.number_format = 'dd/mm/yyyy'
                elif index in (8, 24, 25):
                    cell.number_format = '0'
                elif 9 <= index <= 13 or 18 <= index <= 23:
                    # Percentuais da origem já estão em pontos percentuais.
                    cell.number_format = '#,##0.00'
                cells.append(cell)
            sheet.append(cells)
            count += 1
    if count != report['ingredientes']:
        raise ValueError('Quantidade de linhas diferente da conferência')
    table = Table(displayName='Ingredientes', ref=f'A1:Z{count + 1}')
    table._initialise_columns()
    for column, name in zip(table.tableColumns, HEADERS):
        column.name = name
    table.tableStyleInfo = TableStyleInfo(name='TableStyleMedium2', showRowStripes=True)
    sheet.add_table(table)

    checks = workbook.create_sheet('Conferência')
    checks.column_dimensions['A'].width = 50
    checks.column_dimensions['B'].width = 100
    for key, value in report.items():
        if key == 'colunas':
            continue
        if isinstance(value, (date, datetime, Decimal)):
            value = str(value)
        elif isinstance(value, (list, dict)):
            value = json.dumps(value, ensure_ascii=False, default=str)
        elif isinstance(value, (list, dict)):
            value = json.dumps(value, ensure_ascii=False, default=str)
        checks.append([key, value])
    checks.append(['empresa_unidade_origem', 'Informadas na execução, conforme a solicitação do Agrosys.'])
    checks.append(['tolerancia_kg', 0.01])
    checks.append(['percentuais', 'Valores originais em pontos percentuais; não foram recalculados.'])
    checks.append(['arredondamentos', 'Diferenças de até 0,01 kg por bloco são aceitas, sem alterar os valores originais.'])
    temp = destination / 'producao_formula_realizado_tratado.part.xlsx'
    workbook.save(temp)
    # Conferir o pacote final antes de publicá-lo.
    from zipfile import ZipFile
    with ZipFile(temp) as archive:
        if archive.testzip() is not None:
            raise ValueError('Falha na integridade do Excel gerado')
    final = destination / 'producao_formula_realizado_tratado.xlsx'
    temp.replace(final)
    return final


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('arquivo', type=Path)
    p.add_argument('--saida', type=Path, required=True)
    p.add_argument('--empresa', default='1', help='Empresa da solicitação do Agrosys (padrão: 1)')
    p.add_argument('--unidade', default='53', help='Unidade da solicitação do Agrosys (padrão: 53)')
    p.add_argument('--somente-csv', action='store_true', help='Gera apenas CSV compactado e conferência')
    a = p.parse_args()
    r = transform(a.arquivo, a.saida, a.empresa, a.unidade)
    if not a.somente_csv:
        print('Gerando Excel tratado...')
        print(f'Excel: {export_excel(a.saida, r).resolve()}')
    (a.saida / 'dados.jsonl').unlink()
    print(f'CSV compactado: {(a.saida / "producao_formula_realizado_tratado.csv.gz").resolve()}')
    print(json.dumps({k: v for k, v in r.items() if k != 'colunas'}, ensure_ascii=False, default=str))
