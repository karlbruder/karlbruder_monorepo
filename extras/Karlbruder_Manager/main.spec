# -*- mode: python ; coding: utf-8 -*-
# GERADO AUTOMATICAMENTE por compilar.py. Para gerar de novo: python compilar.py

a = Analysis(
    ['main.py'],
    pathex=['.'],
    binaries=[],
    datas=[('assets', 'assets')],
    hiddenimports=['modules', 'modules.flores', 'modules.flores.aba1_floresinscricao', 'modules.flores.aba2_floreschaveamento', 'modules.flores.aba3_floresrodadas', 'modules.flores.aba4_floresranking', 'modules.flores.compilar', 'modules.flores.flores_models', 'modules.flores.flores_views', 'modules.flores.flowers_rules', 'modules.monomachia', 'modules.monomachia.aba0_torneio', 'modules.monomachia.aba1_inscricao', 'modules.monomachia.aba2_pareamento', 'modules.monomachia.aba3_mesa', 'modules.monomachia.aba4_ranking', 'modules.monomachia.aba5_final', 'modules.monomachia.aba6_auditoria', 'modules.monomachia.alvo', 'modules.monomachia.broadcast_html', 'modules.monomachia.controller', 'modules.monomachia.exports', 'modules.monomachia.monomachia_views', 'modules.monomachia.pairing', 'modules.monomachia.rede_arena', 'modules.monomachia.rede_host', 'modules.monomachia.rules', 'modules.monomachia.storage', 'modules.monomachia.theme', 'modules.monomachia.torneio', 'modules.monomachia.transmissao', 'modules.monomachia.widgets', 'modules.monomachia.zonas', 'modules.morte', 'modules.morte.death_rules', 'modules.swiss', 'modules.swiss.aba1_swissinscricao', 'modules.swiss.aba2_swissrodadas', 'modules.swiss.aba3_swissranking', 'modules.swiss.swiss_rules', 'modules.swiss.swiss_views', 'networkx', 'networkx.algorithms.matching', 'openpyxl', 'utils', 'utils.excel_handler', 'utils.path_helper'],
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
    icon=['assets/images/Icon.ico'],
)
