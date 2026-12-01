import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

def exportar_ranking_excel(dados_ranking, file_path):
    """
    Gera uma planilha Excel (.xlsx) elegante com os resultados do ranking.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Ranking Karlbrüder"

    # Estilos Visuais
    header_fill = PatternFill(start_color="1E1E1E", end_color="1E1E1E", fill_type="solid")
    header_font = Font(name="Calibri", size=12, bold=True, color="E2B714")
    
    row_fill_even = PatternFill(start_color="F9F9F9", end_color="F9F9F9", fill_type="solid")
    row_fill_odd = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")
    cell_font = Font(name="Calibri", size=11, color="000000")
    
    thin_border = Border(
        left=Side(style='thin', color='D3D3D3'),
        right=Side(style='thin', color='D3D3D3'),
        top=Side(style='thin', color='D3D3D3'),
        bottom=Side(style='thin', color='D3D3D3')
    )

    headers = ["Posição", "Lutador", "Clube", "Pontos Totais"]
    ws.append(headers)

    # Formatar Cabeçalho
    for col_num, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col_num)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")

    # Inserir Dados
    for row_idx, item in enumerate(dados_ranking, start=2):
        row_data = [
            item.get("posicao", ""),
            item.get("nome", ""),
            item.get("clube", ""),
            item.get("pontos", 0)
        ]
        ws.append(row_data)

        fill = row_fill_even if row_idx % 2 == 0 else row_fill_odd
        
        for col_num in range(1, len(row_data) + 1):
            cell = ws.cell(row=row_idx, column=col_num)
            cell.fill = fill
            cell.font = cell_font
            cell.border = thin_border
            if col_num in [1, 4]:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")

    # Ajustar a largura automática das colunas
    for col in ws.columns:
        max_len = max(len(str(cell.value or '')) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 5, 15)

    wb.save(file_path)
    return True