import sys
import os
import subprocess

RAIZ = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------------------
# MÓDULOS QT (Flores e Monomachia) - rodam em PROCESSO SEPARADO, porque o hub é
# Flet e o Qt exige o próprio laço de eventos. No .exe o hub se reabre com
# "--flores" / "--monomachia"; em desenvolvimento usa "python -m modulo".
# ---------------------------------------------------------------------------
def _modulo_qt_solicitado():
    if "--monomachia" in sys.argv:
        return "monomachia"
    if "--flores" in sys.argv:
        return "flores"
    return os.environ.get("ABRIR_MODULO")


def resolver_modulo(pasta: str, arquivo: str):
    """Acha modules/<pasta>/<arquivo>.py ignorando maiúsculas/minúsculas (no Windows, o Python
    NÃO encontra 'modules.monomachia' se a pasta se chamar 'Monomachia'). Retorna (pasta_real, arquivo_real)."""
    base = os.path.join(RAIZ, "modules")
    if not os.path.isdir(base):
        raise FileNotFoundError(f"A pasta 'modules' não existe em:\n{RAIZ}")
    pastas = [d for d in os.listdir(base) if os.path.isdir(os.path.join(base, d))]
    real = next((d for d in pastas if d.lower() == pasta.lower()), None)
    if real is None:
        raise FileNotFoundError(
            f"Não existe a pasta modules/{pasta}.\nPastas encontradas em modules: {', '.join(sorted(pastas)) or '(nenhuma)'}\n\n"
            f"Copie a pasta '{pasta}' do pacote para:\n{base}")
    arqs = os.listdir(os.path.join(base, real))
    arq = next((f[:-3] for f in arqs if f.lower() == arquivo.lower() + ".py"), None)
    if arq is None:
        raise FileNotFoundError(f"A pasta modules/{real} não contém {arquivo}.py.\nConteúdo: {', '.join(sorted(arqs))}")
    return real, arq


def _importar_view(pasta: str, arquivo: str):
    """Importa modules.<pasta>.<arquivo> mesmo que a pasta tenha outra grafia (ex.: 'Monomachia').
    Python e PyInstaller diferenciam maiúsculas de minúsculas nos nomes de pacote, o disco do Windows não."""
    import importlib
    tentativas = []
    if not getattr(sys, "frozen", False):          # em desenvolvimento: usa o nome REAL que está no disco
        try:
            real, arq = resolver_modulo(pasta, arquivo)
            tentativas.append((real, arq))
        except FileNotFoundError:
            pass
    for nome in (pasta, pasta.capitalize(), pasta.upper(), pasta.title()):
        for arq in (arquivo, arquivo.capitalize()):
            if (nome, arq) not in tentativas:
                tentativas.append((nome, arq))
    falhas = []
    for nome, arq in tentativas:
        try:
            return importlib.import_module(f"modules.{nome}.{arq}")
        except ModuleNotFoundError as e:
            falhas.append(f"modules.{nome}.{arq}: {e}")
    raise ImportError("Não foi possível carregar o módulo '" + pasta + "'.\n" + "\n".join(falhas) +
                      "\n\nSe você está gerando o .exe, rode 'python compilar.py' (ele inclui todos os módulos) "
                      "e confirme que a pasta modules/" + pasta + " existe.")


def _rodar_flores():
    import platform
    import ctypes
    from PySide6.QtWidgets import QApplication, QMainWindow
    from PySide6.QtGui import QIcon
    mod = _importar_view("flores", "flores_views")
    FloresView, carregar_icone_app = mod.FloresView, mod.carregar_icone_app
    aplicar_tema_escuro_forcado = mod.aplicar_tema_escuro_forcado

    if platform.system() == "Windows":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID('compagniadimarte.torneiodasflores.v1')
        except Exception:
            pass
    app = QApplication(sys.argv)
    aplicar_tema_escuro_forcado(app)          # antes só era aplicado fora do .exe
    icon_path = carregar_icone_app()
    if icon_path:
        app.setWindowIcon(QIcon(icon_path))
    window = QMainWindow()
    window.setWindowTitle("Torneio das Flores - Compagnia di Marte")
    if icon_path:
        window.setWindowIcon(QIcon(icon_path))
    window.resize(1300, 800)
    window.setCentralWidget(FloresView())
    window.show()
    sys.exit(app.exec())


def _rodar_monomachia():
    _importar_view("monomachia", "monomachia_views").main()


_modulo = _modulo_qt_solicitado()
if _modulo in ("flores", "monomachia"):
    os.environ.pop("ABRIR_MODULO", None)      # evita propagação a processos filhos
    if RAIZ not in sys.path:
        sys.path.insert(0, RAIZ)
    (_rodar_flores if _modulo == "flores" else _rodar_monomachia)()
    sys.exit(0)


# ---------------------------------------------------------------------------
# HUB PRINCIPAL (FLET)
# ---------------------------------------------------------------------------
import flet as ft
from utils.path_helper import get_asset_path
from modules.swiss.swiss_views import SwissView


def abrir_modulo_qt(nome: str, ao_falhar=None):
    """Abre um módulo Qt em processo separado (dev e .exe). Em caso de falha chama ao_falhar(titulo, texto)."""
    import tempfile
    import threading

    def falhou(titulo, texto):
        print(f"[{titulo}] {texto}")
        if ao_falhar:
            ao_falhar(titulo, texto)

    try:
        env = os.environ.copy()
        # PyInstaller (onefile) faz o processo filho reaproveitar a pasta temporária do pai:
        # se o hub fechar antes, o módulo quebra. Estas variáveis fazem o filho ser independente.
        for k in list(env):
            if k.startswith("_PYI") or k == "_MEIPASS2":
                env.pop(k, None)
        env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
        log_path = os.path.join(tempfile.gettempdir(), f"hema_{nome}.log")
        log = open(log_path, "w", encoding="utf-8", errors="replace")

        if getattr(sys, "frozen", False):
            cmd, cwd = [sys.executable, f"--{nome}"], None
        else:
            arquivo = {"flores": "flores_views", "monomachia": "monomachia_views"}[nome]
            real, arq = resolver_modulo(nome, arquivo)
            env["PYTHONPATH"] = RAIZ + os.pathsep + env.get("PYTHONPATH", "")
            env["ABRIR_MODULO"] = nome
            cmd, cwd = [sys.executable, "-m", f"modules.{real}.{arq}"], RAIZ
        proc = subprocess.Popen(cmd, env=env, cwd=cwd, stdout=log, stderr=subprocess.STDOUT)

        def verificar():
            if proc.poll() is not None and proc.returncode != 0:
                log.flush()
                try:
                    with open(log_path, "r", encoding="utf-8", errors="replace") as f:
                        cauda = "".join(f.readlines()[-14:])
                except OSError:
                    cauda = "(sem detalhes)"
                falhou(f"O módulo {nome} fechou com erro", cauda.strip() or "(sem detalhes)")

        threading.Timer(3.0, verificar).start()
    except Exception as err:
        falhou(f"Não foi possível abrir o módulo {nome}", str(err))


def get_medieval_title(texto_a=("T", "orneio "), texto_b=("K", "arlbrüder")):
    """Título com as iniciais em estilo gótico."""
    estilo_g = dict(size=52, weight=ft.FontWeight.BOLD, font_family="Old English Text MT", color="#e2b714")
    estilo_t = dict(size=38, weight=ft.FontWeight.BOLD, font_family="Times New Roman", color="#e2b714")
    return ft.Row(
        alignment=ft.MainAxisAlignment.CENTER,
        vertical_alignment=ft.CrossAxisAlignment.CENTER,
        controls=[
            ft.Text(
                spans=[
                    ft.TextSpan(texto_a[0], ft.TextStyle(**estilo_g)),
                    ft.TextSpan(texto_a[1], ft.TextStyle(**estilo_t)),
                    ft.TextSpan(texto_b[0], ft.TextStyle(**estilo_g)),
                    ft.TextSpan(texto_b[1], ft.TextStyle(**estilo_t)),
                ]
            ),
            ft.Container(width=15),
            ft.Image(src=get_asset_path("images/logo.png"), width=65, height=65, fit=ft.ImageFit.CONTAIN),
        ],
    )


def main(page: ft.Page):
    page.title = "Karlbrüder - HEMA Tournament Manager"
    page.window.width = 1200
    page.window.height = 800
    page.theme_mode = ft.ThemeMode.DARK
    page.padding = 0
    page.bgcolor = "#121212"

    try:
        page.window.icon = get_asset_path("images/icon.ico")
    except Exception as e:
        print(f"Aviso: Ícone da janela não carregado ({e}).")

    container_principal = ft.Container(expand=True)

    def mostrar_erro(titulo, texto):
        dlg = ft.AlertDialog(
            title=ft.Text(titulo, color="#e2b714", weight=ft.FontWeight.BOLD),
            content=ft.Text(texto, selectable=True, size=13),
            actions=[ft.TextButton("Fechar", on_click=lambda _: page.close(dlg))],
        )
        page.open(dlg)

    def abrir_qt(nome):
        return lambda e: abrir_modulo_qt(nome, mostrar_erro)

    def navegar_para_hub(e=None):
        container_principal.content = build_hub_view()
        page.update()

    def navegar_para_swiss(e=None):
        container_principal.content = ft.Column(
            controls=[
                ft.Container(
                    padding=ft.padding.symmetric(horizontal=20, vertical=12),
                    content=ft.Row(
                        alignment=ft.MainAxisAlignment.SPACE_BETWEEN,
                        controls=[
                            ft.ElevatedButton("← Voltar ao Menu", bgcolor="#333333", color="white",
                                              on_click=navegar_para_hub),
                            get_medieval_title(),
                            ft.Container(width=120),
                        ],
                    ),
                ),
                ft.Container(content=SwissView(), expand=True, padding=ft.padding.symmetric(horizontal=20, vertical=10)),
            ],
            expand=True,
        )
        page.update()

    def build_hub_view():
        header = ft.Container(padding=ft.padding.symmetric(vertical=35), content=get_medieval_title())

        def criar_card_modulo(titulo, imagem_asset, icone_fallback, ao_clicar, disponivel=True, monomachia=False):
            """Bloco compacto de tamanho fixo (não estica mais pela tela)."""
            fundo = "#F7E6C6" if monomachia else ("#1e1e1e" if disponivel else "#181818")
            cor_titulo = "#642226" if monomachia else ("#e2b714" if disponivel else "#666666")
            cor_sub = "#022430" if monomachia else "#888888"
            imagem = ft.Image(src=get_asset_path(f"images/{imagem_asset}"), width=96, height=96,
                              fit=ft.ImageFit.CONTAIN,
                              error_content=ft.Icon(icone_fallback, size=72, color=cor_titulo))
            return ft.Container(
                width=200, height=220,
                bgcolor=fundo,
                border_radius=10,
                border=ft.border.all(3, "#642226") if monomachia else ft.border.all(1, "#333333"),
                shadow=ft.BoxShadow(blur_radius=14, color="#66000000", offset=ft.Offset(0, 4)),
                on_click=ao_clicar if disponivel else None,
                ink=disponivel,
                padding=ft.padding.symmetric(horizontal=12, vertical=18),
                content=ft.Column(
                    [
                        imagem,
                        ft.Container(height=6),
                        ft.Text(titulo, size=16, weight=ft.FontWeight.BOLD, color=cor_titulo,
                                text_align=ft.TextAlign.CENTER, max_lines=2),
                        ft.Text("Disponível" if disponivel else "Em Breve", size=11, color=cor_sub),
                    ],
                    horizontal_alignment=ft.CrossAxisAlignment.CENTER,
                    alignment=ft.MainAxisAlignment.CENTER,
                ),
            )

        # "Jogo da Morte" permanece em testes: card desabilitado, módulo intocado.
        card_morte = criar_card_modulo("Jogo da Morte", "morte_icon.png", ft.Icons.DANGEROUS, None, False)
        card_monomachia = criar_card_modulo("Monomachia", "Monomachia_icon.png", ft.Icons.SHIELD,
                                            abrir_qt("monomachia"), True, monomachia=True)
        card_swiss = criar_card_modulo("Campeonato Suíço", "swiss_icon.png", ft.Icons.SPORTS_MARTIAL_ARTS,
                                       navegar_para_swiss, True)
        card_flores = criar_card_modulo("Torneio das Flores", "flores_icon.png", ft.Icons.LOCAL_FLORIST,
                                        abrir_qt("flores"), True)

        return ft.Container(
            expand=True,
            image_src=get_asset_path("images/fundo.png"),
            image_fit=ft.ImageFit.COVER,
            image_opacity=0.20,
            content=ft.Column(
                controls=[
                    header,
                    ft.Container(height=40),
                    ft.Row(alignment=ft.MainAxisAlignment.CENTER, spacing=24, run_spacing=24, wrap=True,
                           controls=[card_monomachia, card_swiss, card_flores, card_morte]),
                ],
                horizontal_alignment=ft.CrossAxisAlignment.CENTER,
                expand=True,
                scroll=ft.ScrollMode.AUTO,
            ),
        )

    container_principal.content = build_hub_view()
    page.add(container_principal)


if __name__ == "__main__":
    ft.app(target=main, assets_dir="assets")
