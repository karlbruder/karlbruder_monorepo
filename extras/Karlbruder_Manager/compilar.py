"""
Gera o executável do HEMA Manager (hub + Swiss + Flores + Monomachia).

    python compilar.py

Por que ele gera o main.spec sozinho: o PyInstaller só inclui no .exe o que consegue "enxergar".
Aqui varremos a pasta modules/ e listamos TODOS os módulos pelos nomes reais que estão no disco
(inclusive se a pasta se chamar "Monomachia" em vez de "monomachia"), então nada fica de fora.
"""
import os
import subprocess
import sys

SPEC = r'''# -*- mode: python ; coding: utf-8 -*-
# GERADO AUTOMATICAMENTE por compilar.py. Para gerar de novo: python compilar.py

a = Analysis(
    ['main.py'],
    pathex=['.'],
    binaries=[],
    datas=__DATAS__,
    hiddenimports=__HIDDEN__,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='HEMA_Manager_3_0',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    __ICON__
)
'''

EXTRAS = ["networkx", "networkx.algorithms.matching", "openpyxl", "utils", "utils.path_helper", "utils.excel_handler"]
IGNORAR_PASTAS = {"__pycache__", "tests", "venv", ".git"}


def descobrir_modulos(raiz: str):
    """Lista modules.* pelos nomes REAIS do disco e garante o __init__.py de cada pacote."""
    base = os.path.join(raiz, "modules")
    if not os.path.isdir(base):
        raise SystemExit(f"❌ A pasta 'modules' não foi encontrada em {raiz}")
    mods, criados = set(), []
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d not in IGNORAR_PASTAS]
        py = [f for f in filenames if f.endswith(".py")]
        rel = os.path.relpath(dirpath, raiz).replace(os.sep, ".")
        if py or dirnames:
            init = os.path.join(dirpath, "__init__.py")
            if not os.path.exists(init):
                open(init, "w", encoding="utf-8").close()   # pacote sem __init__ some do PyInstaller
                criados.append(init)
            mods.add(rel)
        for f in py:
            if f != "__init__.py":
                mods.add(f"{rel}.{f[:-3]}")
    return sorted(mods), criados


def achar_icone(raiz: str):
    pasta = os.path.join(raiz, "assets", "images")
    if os.path.isdir(pasta):
        for f in os.listdir(pasta):
            if f.lower() == "icon.ico":
                return "assets/images/" + f
    return None


def gerar_spec(raiz: str) -> list:
    mods, criados = descobrir_modulos(raiz)
    hidden = sorted(set(mods) | set(EXTRAS))
    icone = achar_icone(raiz)
    texto = (SPEC.replace("__HIDDEN__", repr(hidden))
                 .replace("__DATAS__", repr([("assets", "assets")] if os.path.isdir(os.path.join(raiz, "assets")) else []))
                 .replace("__ICON__", f"icon=[{icone!r}]," if icone else ""))
    with open(os.path.join(raiz, "main.spec"), "w", encoding="utf-8") as f:
        f.write(texto)
    for c in criados:
        print(f"ℹ️  Criado {os.path.relpath(c, raiz)} (necessário para o PyInstaller enxergar o pacote)")
    return mods


def checar_avisos(raiz: str, mods: list):
    """Lê o relatório do PyInstaller e avisa se algum módulo do projeto ficou de fora."""
    aviso = os.path.join(raiz, "build", "main", "warn-main.txt")
    if not os.path.exists(aviso):
        return
    ruins = []
    with open(aviso, "r", encoding="utf-8", errors="replace") as f:
        for linha in f:
            if "missing module named" in linha and ("modules." in linha or "utils." in linha):
                ruins.append(linha.strip())
    if ruins:
        print("\n⚠️  O PyInstaller não encontrou estes módulos do projeto:")
        for r in ruins[:15]:
            print("   ", r)
    mono = [m for m in mods if "monomachia" in m.lower()]
    print(f"\n📦 Módulos do Monomachia incluídos na lista: {len(mono)}")


def gerar_executavel():
    raiz = os.path.dirname(os.path.abspath(__file__))
    try:
        subprocess.run([sys.executable, "-c", "import PyInstaller"], check=True, capture_output=True)
    except subprocess.CalledProcessError:
        print("❌ PyInstaller não está instalado neste ambiente. Rode: pip install pyinstaller")
        return 1
    mods = gerar_spec(raiz)
    print(f"Spec gerado com {len(mods)} módulos. Iniciando compilação com PyInstaller...")
    resultado = subprocess.run([sys.executable, "-m", "PyInstaller", "main.spec", "--noconfirm", "--clean"], cwd=raiz)
    if resultado.returncode == 0:
        checar_avisos(raiz, mods)
        print("\n✅ Executável gerado com sucesso!")
        print(f"📁 Pasta: {os.path.join(raiz, 'dist')}")
    else:
        print("\n❌ Erro durante a compilação (veja as mensagens acima).")
    return resultado.returncode


if __name__ == "__main__":
    sys.exit(gerar_executavel())
