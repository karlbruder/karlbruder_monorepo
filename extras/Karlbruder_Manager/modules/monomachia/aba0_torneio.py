"""Aba Torneio: painel geral, regras configuráveis, arquivo e transmissão."""
from __future__ import annotations

import os
import random
import sys

from PySide6.QtCore import Qt, QTimer, Signal
from PySide6.QtWidgets import (QCheckBox, QComboBox, QDoubleSpinBox, QFileDialog, QFormLayout, QGridLayout,
                               QGroupBox, QHBoxLayout, QLabel, QLineEdit, QListWidget, QSpinBox,
                               QVBoxLayout, QWidget)

from . import exports, storage
from .rede_host import ips_locais
from .rules import RegraErro, rodadas_necessarias
from .theme import COR, FAM_TITULO, fonte
from .torneio import Torneio
from .widgets import aviso, botao, cartao, confirmar, executar, rolavel, rotulo


class AbaTorneio(QWidget):
    abrir_transmissao = Signal(str)          # "ranking" | "placar"

    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        self._montar()
        ctrl.mudou.connect(self.atualizar)
        ctrl.modo_mudou.connect(self._aplicar_modo)
        ctrl.rede_status.connect(lambda txt: self.lbl_rede.setText(txt))
        self._relogio_rede = QTimer(self)
        self._relogio_rede.setInterval(2000)
        self._relogio_rede.timeout.connect(self._atualizar_rede)
        self._relogio_rede.start()
        self.atualizar()

    # ------------------------------------------------------------------
    def _kpi(self, titulo: str):
        c = cartao()
        v = QVBoxLayout(c)
        lt = rotulo(titulo, "mudo")
        lv = QLabel("—")
        lv.setFont(fonte(FAM_TITULO, 34, True))
        lv.setStyleSheet(f"color:{COR['ouro']};")
        ls = rotulo("", "mudo")
        v.addWidget(lt)
        v.addWidget(lv)
        v.addWidget(ls)
        return c, lv, ls

    def _montar(self):
        corpo = QWidget()
        ext = QVBoxLayout(self)
        ext.setContentsMargins(0, 0, 0, 0)
        ext.addWidget(rolavel(corpo))
        raiz = QVBoxLayout(corpo)
        raiz.setSpacing(14)

        topo = QHBoxLayout()
        topo.addWidget(rotulo("Nome do torneio:", "titulo"))
        self.ed_nome = QLineEdit()
        self.ed_nome.editingFinished.connect(self._renomear)
        topo.addWidget(self.ed_nome, 1)
        raiz.addLayout(topo)

        grade = QGridLayout()
        c1, self.k_atletas, self.k_atletas_s = self._kpi("Atletas ativos")
        c2, self.k_rodadas, self.k_rodadas_s = self._kpi("Rodadas da fase principal")
        c3, self.k_rodada, self.k_rodada_s = self._kpi("Rodada atual")
        c4, self.k_lutas, self.k_lutas_s = self._kpi("Lutas em aberto")
        for i, c in enumerate((c1, c2, c3, c4)):
            grade.addWidget(c, 0, i)
        raiz.addLayout(grade)

        meio = QHBoxLayout()
        meio.setSpacing(14)

        # ---- regras --------------------------------------------------------
        gb = QGroupBox("Regras do torneio (regulamento v.19.11.26)")
        form = QFormLayout(gb)
        self.sp_dur = QSpinBox(); self.sp_dur.setRange(30, 600); self.sp_dur.setSuffix(" s")
        self.sp_ass = QSpinBox(); self.sp_ass.setRange(1, 15)
        self.sp_mesas = QSpinBox(); self.sp_mesas.setRange(1, 12)
        self.sp_rod = QSpinBox(); self.sp_rod.setRange(0, 15)
        self.sp_rod.setSpecialValueText("automático ⌈log₂ N⌉")
        self.cb_bye = QComboBox()
        self.cb_bye.addItem("Sorteio entre elegíveis (regulamento)", "sorteio")
        self.cb_bye.addItem("Menor pontuação elegível", "menor_pontuacao")
        self.ck_escola = QCheckBox("Evitar mesma escola antes de aproximar pontuação")
        self.ck_zero = QCheckBox("Empate 0×0 vale 0 ponto (como na planilha)")
        self.ck_incl = QCheckBox("“Sem resolução” conta como assalto")
        self.sp_wo = QDoubleSpinBox(); self.sp_wo.setRange(0, 3); self.sp_wo.setSingleStep(0.5)
        self.sp_wo.setToolTip("Pontos do adversário em W.O. — NÃO consta no regulamento; defina com a organização.")
        form.addRow("Duração do combate:", self.sp_dur)
        form.addRow("Máx. de assaltos válidos:", self.sp_ass)
        form.addRow("Mesas / arenas:", self.sp_mesas)
        form.addRow("Rodadas (0 = automático):", self.sp_rod)
        form.addRow("Escolha do BYE:", self.cb_bye)
        form.addRow("Pontos do W.O. (pendente):", self.sp_wo)
        form.addRow(self.ck_escola)
        form.addRow(self.ck_zero)
        form.addRow(self.ck_incl)
        bt = botao("Aplicar regras", "primario", ao_clicar=self._aplicar_regras)
        form.addRow(bt)
        self.gb_regras = gb
        meio.addWidget(gb, 3)

        # ---- pendências + arquivo ---------------------------------------------
        col = QVBoxLayout()
        gp = QGroupBox("Pendências")
        vp = QVBoxLayout(gp)
        self.lista_pend = QListWidget()
        self.lista_pend.setStyleSheet("QListWidget{border:none;background:transparent;}")
        vp.addWidget(self.lista_pend)
        col.addWidget(gp, 2)

        ga = QGroupBox("Arquivo e transmissão")
        va = QVBoxLayout(ga)
        linha1 = QHBoxLayout()
        linha1.addWidget(botao("Novo torneio", ao_clicar=self._novo))
        linha1.addWidget(botao("Abrir…", ao_clicar=self._abrir))
        linha1.addWidget(botao("Salvar cópia…", ao_clicar=self._salvar_como))
        va.addLayout(linha1)
        linha2 = QHBoxLayout()
        linha2.addWidget(botao("Exportar Excel", "ok", ao_clicar=self._excel))
        linha2.addWidget(botao("Backup agora", ao_clicar=lambda: self._backup()))
        va.addLayout(linha2)
        linha3 = QHBoxLayout()
        linha3.addWidget(botao("Janela: Ranking ao vivo", "ouro", ao_clicar=lambda: self.abrir_transmissao.emit("ranking")))
        linha3.addWidget(botao("Janela: Placar da luta", "ouro", ao_clicar=lambda: self.abrir_transmissao.emit("placar")))
        va.addLayout(linha3)
        self.lbl_obs = rotulo("", "mudo")
        self.lbl_obs.setWordWrap(True)
        self.lbl_obs.setMinimumHeight(90)
        va.addWidget(self.lbl_obs)
        va.addWidget(botao("Abrir pasta de dados / OBS", ao_clicar=self._abrir_pasta))
        self.gb_arquivo = ga
        col.addWidget(ga, 3)
        meio.addLayout(col, 2)
        raiz.addLayout(meio, 1)
        raiz.addWidget(self._grupo_rede())

    # ---- rede (duas arenas) -----------------------------------------------------------
    def _grupo_rede(self):
        cfg = storage.ler_config_rede()
        g = QGroupBox("Rede · duas arenas (Central + Arenas)")
        v = QVBoxLayout(g)
        linha = QHBoxLayout()
        linha.addWidget(rotulo("Este PC é:", "titulo"))
        self.cb_modo = QComboBox()
        self.cb_modo.addItem("Independente (um PC só)", "independente")
        self.cb_modo.addItem("Central (organizador · pareamento · telão)", "central")
        self.cb_modo.addItem("Arena (juiz de mesa)", "arena")
        self.cb_modo.currentIndexChanged.connect(self._trocou_modo)
        linha.addWidget(self.cb_modo, 1)
        v.addLayout(linha)

        self.w_central = QWidget()
        fc = QFormLayout(self.w_central)
        self.sp_porta = QSpinBox(); self.sp_porta.setRange(1024, 65535); self.sp_porta.setValue(int(cfg.get("porta", 8765)))
        self.ed_pin_c = QLineEdit(cfg.get("pin_central") or f"{random.randrange(10000):04d}")
        self.ed_pin_c.setToolTip("Código do evento: as arenas precisam dele para conectar.")
        self.bt_central = botao("Iniciar Central", "primario", ao_clicar=self._alternar_central)
        self.lbl_urls = QLabel("")
        self.lbl_urls.setTextFormat(Qt.TextFormat.RichText)
        self.lbl_urls.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        self.lbl_urls.setWordWrap(True)
        self.lbl_arenas = QLabel("")
        self.lbl_arenas.setWordWrap(True)
        fc.addRow("Porta:", self.sp_porta)
        fc.addRow("PIN do evento:", self.ed_pin_c)
        fc.addRow(self.bt_central)
        fc.addRow(self.lbl_urls)
        fc.addRow(self.lbl_arenas)
        v.addWidget(self.w_central)

        self.w_arena = QWidget()
        fa = QFormLayout(self.w_arena)
        self.ed_url = QLineEdit(cfg.get("url", ""))
        self.ed_url.setPlaceholderText("IP do Central e porta, ex.: 192.168.0.10:8765")
        self.ed_pin_a = QLineEdit(cfg.get("pin_arena", ""))
        self.ed_pin_a.setPlaceholderText("PIN que aparece no Central")
        self.cb_mesa = QComboBox()
        for i in range(1, 7):
            self.cb_mesa.addItem(f"Mesa {i}", f"Mesa {i}")
        self.cb_mesa.setCurrentIndex(max(0, self.cb_mesa.findData(cfg.get("mesa", "Mesa 1"))))
        self.bt_arena = botao("Conectar ao Central", "primario", ao_clicar=self._alternar_arena)
        self.lbl_rede = QLabel("")
        self.lbl_rede.setWordWrap(True)
        fa.addRow("Endereço do Central:", self.ed_url)
        fa.addRow("PIN do evento:", self.ed_pin_a)
        fa.addRow("Esta arena é a:", self.cb_mesa)
        fa.addRow(self.bt_arena)
        fa.addRow(self.lbl_rede)
        v.addWidget(self.w_arena)
        self.cb_modo.setCurrentIndex(max(0, self.cb_modo.findData(self.ctrl.modo)))
        self.w_central.setVisible(self.ctrl.modo == "central")
        self.w_arena.setVisible(self.ctrl.modo == "arena")
        return g

    def _trocou_modo(self):
        modo = self.cb_modo.currentData()
        conectado = self.ctrl.modo != "independente"
        self.w_central.setVisible(modo == "central")
        self.w_arena.setVisible(modo == "arena")
        if conectado and modo != self.ctrl.modo:
            # mudar o seletor com a rede ligada desliga a rede (evita estado confuso)
            self.ctrl.parar_rede()

    def _alternar_central(self):
        if self.ctrl.modo == "central":
            self.ctrl.parar_rede()
            return
        try:
            self.ctrl.iniciar_central(self.sp_porta.value(), self.ed_pin_c.text().strip() or "0000")
        except OSError as e:
            aviso(self, "Não foi possível iniciar o Central",
                  f"A porta {self.sp_porta.value()} está em uso ou bloqueada.\n\n{e}", True)
            return
        cfg = storage.ler_config_rede()
        cfg.update(porta=self.sp_porta.value(), pin_central=self.ed_pin_c.text().strip())
        storage.salvar_config_rede(cfg)

    def _alternar_arena(self):
        if self.ctrl.modo == "arena":
            self.ctrl.parar_rede()
            return
        url, pin = self.ed_url.text().strip(), self.ed_pin_a.text().strip()
        if not url or not pin:
            aviso(self, "Arena", "Informe o endereço do Central e o PIN do evento.", True)
            return
        if not confirmar(self, "Conectar como arena",
                         f"Este PC passará a operar só as lutas da {self.cb_mesa.currentData()} e a copiar o "
                         "torneio do Central. O torneio próprio deste PC fica guardado. Continuar?"):
            return
        cfg = storage.ler_config_rede()
        cfg.update(url=url, pin_arena=pin, mesa=self.cb_mesa.currentData())
        storage.salvar_config_rede(cfg)
        self.ctrl.iniciar_arena(url, pin, self.cb_mesa.currentData())

    def _aplicar_modo(self, modo: str):
        self.cb_modo.blockSignals(True)
        self.cb_modo.setCurrentIndex(max(0, self.cb_modo.findData(modo)))
        self.cb_modo.blockSignals(False)
        self.w_central.setVisible(modo == "central")
        self.w_arena.setVisible(modo == "arena")
        arena = modo == "arena"
        # na arena o torneio é uma réplica: regras/arquivos só no Central
        self.gb_regras.setEnabled(not arena)
        self.gb_arquivo.setEnabled(not arena)
        self.bt_central.setText("Parar Central" if modo == "central" else "Iniciar Central")
        self.bt_arena.setText("Desconectar" if arena else "Conectar ao Central")
        for w in (self.sp_porta, self.ed_pin_c):
            w.setEnabled(modo != "central")
        for w in (self.ed_url, self.ed_pin_a, self.cb_mesa):
            w.setEnabled(not arena)
        self._atualizar_rede()

    def _atualizar_rede(self):
        if self.ctrl.modo == "central" and self.ctrl.servidor:
            porta = self.ctrl.servidor.porta
            ips = ips_locais()
            urls = "<br>".join(f"<b>http://{ip}:{porta}/telao</b>" for ip in ips)
            self.lbl_urls.setText(f"Telão (abra em qualquer TV/navegador da rede):<br>{urls}<br>"
                                  f"Arenas conectam em: <b>{ips[0]}:{porta}</b> · PIN: <b>{self.ctrl.nucleo.pin}</b>")
            arenas = self.ctrl.nucleo.lista_arenas()
            self.lbl_arenas.setText("Arenas: " + ("  ·  ".join(
                f"{'●' if a['online'] else '○'} {a['mesa']} ({a['ip']}" + ("" if a['online'] else f", há {a['segundos']}s") + ")"
                for a in arenas) if arenas else "nenhuma conectada ainda"))
        elif self.ctrl.modo != "central":
            self.lbl_urls.setText("")
            self.lbl_arenas.setText("")

    # ------------------------------------------------------------------
    def atualizar(self):
        t = self.ctrl.t
        if not self.ed_nome.hasFocus():
            self.ed_nome.setText(t.nome)
        ativos, total = len(t.ativos()), len(t.atletas)
        self.k_atletas.setText(str(ativos))
        self.k_atletas_s.setText(f"{total} inscritos")
        try:
            n_nec = rodadas_necessarias(max(2, len([a for a in t.atletas if a.status != "desqualificado"])))
            rt = t.rodadas_total() if total >= 2 else n_nec
        except RegraErro:
            rt, n_nec = 0, 0
        self.k_rodadas.setText(str(rt))
        self.k_rodadas_s.setText("R = ⌈log₂ N⌉" + (" (ajustada)" if rt != n_nec else ""))
        ra = t.rodada_atual()
        self.k_rodada.setText(f"{ra}/{rt}" if ra else "—")
        self.k_rodada_s.setText("Fase final gerada" if t.fase("final") else
                                ("Fase principal concluída" if t.principal_concluida() else ""))
        abertas = sum(1 for l in t.todas_lutas() if l.status in ("agendada", "em_andamento", "pausada", "aguardando_confirmacao"))
        self.k_lutas.setText(str(abertas))
        self.k_lutas_s.setText("")
        if not self.sp_dur.hasFocus():
            r = t.regras
            for sp, v in ((self.sp_dur, r.duracao_s), (self.sp_ass, r.max_assaltos),
                          (self.sp_mesas, r.n_mesas), (self.sp_rod, r.rodadas_override)):
                if not sp.hasFocus():
                    sp.blockSignals(True); sp.setValue(int(v)); sp.blockSignals(False)
            self.sp_wo.setValue(float(r.wo_pontos))
            self.cb_bye.setCurrentIndex(max(0, self.cb_bye.findData(r.bye_politica)))
            self.ck_escola.setChecked(r.escola_prioridade)
            self.ck_zero.setChecked(r.empate_zero_a_zero_vale_zero)
            self.ck_incl.setChecked(r.inconclusivo_conta_assalto)
        self.lista_pend.clear()
        pend = t.pendencias()
        self.lista_pend.addItems(pend or ["Nenhuma pendência."])
        self.lbl_obs.setText(f"Salvamento automático em:\n{self.ctrl.arquivo}\n"
                             f"Páginas para OBS (Fonte > Navegador > arquivo local):\n"
                             f"{storage.pasta_dados() / 'transmissao'}")

    def _renomear(self):
        nome = self.ed_nome.text().strip()
        if nome and nome != self.ctrl.t.nome:
            self.ctrl.t.nome = nome
            self.ctrl.notificar()

    def _aplicar_regras(self):
        t = self.ctrl.t
        if any(l.assaltos or l.status not in ("rascunho", "agendada") for l in t.todas_lutas()):
            if not confirmar(self, "Regras em uso",
                             "Já existem lutas iniciadas/finalizadas. Mudar regras recalcula placares e "
                             "ranking com as novas regras. Continuar?"):
                return
        r = t.regras
        r.duracao_s, r.max_assaltos = self.sp_dur.value(), self.sp_ass.value()
        r.n_mesas, r.rodadas_override = self.sp_mesas.value(), self.sp_rod.value()
        r.bye_politica = self.cb_bye.currentData()
        r.escola_prioridade = self.ck_escola.isChecked()
        r.empate_zero_a_zero_vale_zero = self.ck_zero.isChecked()
        r.inconclusivo_conta_assalto = self.ck_incl.isChecked()
        r.wo_pontos = self.sp_wo.value()
        for l in t.todas_lutas():
            if l.status in ("rascunho", "agendada") and not l.assaltos:
                l.restante_ms = r.duracao_ms
        t._audit("regras_alteradas", "", str(r.to_dict()))
        self.ctrl.notificar()
        aviso(self, "Regras", "Regras aplicadas.")

    def _novo(self):
        if confirmar(self, "Novo torneio", "Começar um torneio novo? O atual continua salvo em backup."):
            self.ctrl.checkpoint("antes_de_novo")
            self.ctrl.trocar_torneio(Torneio("Monomachia"))

    def _abrir(self):
        p, _ = QFileDialog.getOpenFileName(self, "Abrir torneio", str(storage.pasta_dados()), "Torneio (*.json)")
        if p:
            try:
                self.ctrl.checkpoint("antes_de_abrir")
                self.ctrl.trocar_torneio(storage.carregar(p), p)
            except Exception as e:
                aviso(self, "Erro ao abrir", str(e), True)

    def _salvar_como(self):
        p, _ = QFileDialog.getSaveFileName(self, "Salvar cópia", str(storage.pasta_dados() / "torneio.json"), "Torneio (*.json)")
        if p:
            storage.salvar(self.ctrl.t, p)
            aviso(self, "Salvo", p)

    def _excel(self):
        p, _ = QFileDialog.getSaveFileName(self, "Exportar Excel", "Monomachia_Resultados.xlsx", "Excel (*.xlsx)")
        if p:
            try:
                exports.exportar_excel(self.ctrl.t, p if p.endswith(".xlsx") else p + ".xlsx")
                aviso(self, "Exportado", p)
            except Exception as e:
                aviso(self, "Erro ao exportar", str(e), True)

    def _backup(self):
        self.ctrl.checkpoint("manual")
        aviso(self, "Backup", "Backup criado na pasta de dados.")

    def _abrir_pasta(self):
        pasta = str(storage.pasta_dados())
        try:
            if sys.platform.startswith("win"):
                os.startfile(pasta)             # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                os.system(f'open "{pasta}"')
            else:
                os.system(f'xdg-open "{pasta}"')
        except Exception:
            aviso(self, "Pasta de dados", pasta)
