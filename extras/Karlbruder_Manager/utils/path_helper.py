import os
import sys

def get_asset_path(relative_path: str) -> str:
    """
    Retorna o caminho absoluto do asset, funcionando no desenvolvimento e pós-empacotamento.
    Assume que a pasta 'assets' está na raiz do projeto.
    """
    try:
        # PyInstaller cria uma pasta temporária e armazena o caminho em _MEIPASS
        base_path = sys._MEIPASS
    except AttributeError:
        base_path = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    
    return os.path.join(base_path, "assets", relative_path)