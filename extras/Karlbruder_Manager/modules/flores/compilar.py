import os
import subprocess
import sys

def gerar_executavel():
    script_principal = "main.py"  # Renomeie para o nome do seu arquivo principal
    nome_app = "TorneioDasFlores"
    
    # Define o separador de caminhos do PyInstaller (; no Windows, : no Linux/Mac)
    sep = ";" if sys.platform.startswith("win") else ":"
    
    comando = [
        "pyinstaller",
        "--noconsole",
        "--onedir",
        f"--name={nome_app}",
        f"--add-data=assets{sep}assets",  # Inclui a pasta de imagens
        script_principal
    ]

    print("Iniciando compilação com PyInstaller...")
    resultado = subprocess.run(comando)

    if resultado.returncode == 0:
        print("\n✅ Executável gerado com sucesso!")
        print(f"📁 O arquivo final está localizado na pasta: {os.path.abspath('dist')}")
    else:
        print("\n❌ Erro durante a compilação.")

if __name__ == "__main__":
    gerar_executavel()