import { useCallback, useEffect, useRef, useState } from "react";
import { EditDialog } from "@/components/edit-dialog";
import "../styles/esgriminho-game.css";

const gameSeconds = 20;
const mascot = "/images/esgriminho_dancing.gif";
const stillMascot = "/images/esgriminho_still.png";

type Position = { x: number; y: number };
type Phase = "ready" | "playing" | "finished";

function nextPosition(previous: Position): Position {
  // Pick another cell so consecutive hits always move the target visibly.
  const cells = [15, 38, 62, 85].flatMap(x => [20, 50, 80].map(y => ({ x, y })));
  const alternatives = cells.filter(p => p.x !== previous.x || p.y !== previous.y);
  return alternatives[Math.floor(Math.random() * alternatives.length)];
}

export function EsgriminhoGame({ en, onClose }: { en: boolean; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [seconds, setSeconds] = useState(gameSeconds);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [position, setPosition] = useState<Position>({ x: 50, y: 50 });
  const deadline = useRef(0);
  const scoreRef = useRef(0);
  const target = useRef<HTMLButtonElement>(null);
  const restart = useRef<HTMLButtonElement>(null);

  const finish = useCallback(() => {
    deadline.current = 0;
    setSeconds(0);
    setBest(previous => Math.max(previous, scoreRef.current));
    setPhase("finished");
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    target.current?.focus();
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) {
        window.clearInterval(timer);
        finish();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase, finish]);

  useEffect(() => {
    if (phase === "finished") restart.current?.focus();
  }, [phase]);

  function start() {
    deadline.current = Date.now() + gameSeconds * 1000;
    scoreRef.current = 0;
    setScore(0);
    setSeconds(gameSeconds);
    setPosition(nextPosition({ x: 50, y: 50 }));
    setPhase("playing");
  }

  function hit() {
    if (phase !== "playing" || !deadline.current) return;
    if (Date.now() >= deadline.current) { finish(); return; }
    scoreRef.current += 1;
    setScore(scoreRef.current);
    setPosition(nextPosition(position));
  }

  return (
    <EditDialog title={en ? "Esgriminho challenge" : "Desafio do Esgriminho"} closeLabel={en ? "Close game" : "Fechar jogo"} onClose={onClose}>
      <section className="esgriminho-game" aria-label={en ? "Secret minigame" : "Minigame secreto"}>
        <p className="eg-kicker">{en ? "Secret unlocked!" : "Segredo desbloqueado!"}</p>
        <p>{en ? "Catch Esgriminho as many times as you can in 20 seconds." : "Capture o Esgriminho o máximo de vezes que conseguir em 20 segundos."}</p>
        <div className="eg-stats">
          <div><span>{en ? "Score" : "Pontos"}</span><strong>{score}</strong></div>
          <div><span>{en ? "Time" : "Tempo"}</span><strong>{seconds}s</strong></div>
          <div><span>{en ? "Best" : "Recorde"}</span><strong>{Math.max(score, best)}</strong></div>
        </div>
        <progress value={seconds} max={gameSeconds} aria-label={en ? "Time remaining" : "Tempo restante"} />
        <div className="eg-arena">
          {phase === "playing" ? (
            <button ref={target} type="button" className="eg-target" style={{ left: `${position.x}%`, top: `${position.y}%` }} onClick={hit} aria-label={en ? "Catch Esgriminho" : "Capturar Esgriminho"}>
              <picture><source media="(prefers-reduced-motion: reduce)" srcSet={stillMascot} /><img src={mascot} alt="" draggable={false} /></picture>
            </button>
          ) : (
            <div className="eg-message">
              <picture><source media="(prefers-reduced-motion: reduce)" srcSet={stillMascot} /><img src={mascot} alt="" draggable={false} /></picture>
              <strong role="status">{phase === "finished" ? (en ? `Time's up! ${score} points.` : `Tempo esgotado! ${score} pontos.`) : (en ? "Ready to play?" : "Pronto para jogar?")}</strong>
              <button ref={restart} type="button" className="eg-primary" onClick={start}>{phase === "finished" ? (en ? "Play again" : "Jogar novamente") : (en ? "Start" : "Começar")}</button>
            </div>
          )}
        </div>
        <p className="eg-hint">{en ? "Click or tap the mascot. Keyboard: Tab, then Enter or Space." : "Clique ou toque no mascote. Teclado: Tab, depois Enter ou Espaço."}</p>
      </section>
    </EditDialog>
  );
}
