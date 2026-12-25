import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageContext } from "@/hooks/use-language";
import type { Penalty, Standing } from "@/features/brackets/api/competition";
import { formatRankingUnits } from "@/features/brackets/utils/competition-view";
import { competitorCardSummary } from "@/features/brackets/utils/penalty-effects";

export function CompetitionRanking({ rows, title, penalties = [] }: { rows: Standing[]; title: string; penalties?: Penalty[] }) {
  const { t: tr } = useTranslation("competition");
  const language = useContext(LanguageContext)?.language;
  const [sort, setSort] = useState("ranking");
  const sorted = sort === "balance" ? [...rows].sort((a, b) => b.balance - a.balance || b.units - a.units) : rows;
  // Disqualified athletes stay listed last and take no placement.
  const ordered = [...sorted.filter(row => !row.disqualified), ...sorted.filter(row => row.disqualified)];
  return <section className="bc-panel bc-ranking">
    <div className="bc-row"><div className="bc-heading-group"><span className="bc-kicker">{tr("performance")} · {rows.length} {tr("athlete", { count: rows.length })}</span><h2>{title}</h2></div><label className="bc-inline">{tr("sortBy")} <select value={sort} onChange={e => setSort(e.target.value)}><option value="ranking">{tr("officialRanking")}</option><option value="balance">{tr("pointDifference")}</option></select></label></div>
    <p className="bc-muted">{tr("rankingPointsExplanation")}</p>
    <div className="bc-table-wrap"><table><thead><tr><th scope="col">#</th><th scope="col">{tr("athleteLabel")}</th><th scope="col" title={tr("pointsScored")}>PF</th><th scope="col" title={tr("pointsAgainst")}>PT</th><th scope="col" title={tr("wins")}>{tr("winsShort")}</th><th scope="col" title={tr("losses")}>{tr("lossesShort")}</th><th scope="col" title={tr("draws")}>{tr("drawsShort")}</th><th scope="col">{tr("difference")}</th><th scope="col">{tr("yellowCards")}</th><th scope="col">{tr("redCards")}</th><th scope="col">{tr("blackCards")}</th><th scope="col">Ranking</th></tr></thead><tbody>{ordered.map((r, i) => {
      const cards = competitorCardSummary(penalties, r.id);
      return <tr key={r.id}><td><span className="bc-rank-position">{r.disqualified || sort === "ranking" && r.tie_needs_review ? "—" : sort === "ranking" ? (r.display_rank ?? i + 1) : i + 1}</span></td><td><strong>{r.name}</strong><small>{r.club}{!r.active ? ` · ${tr("inactive")}` : ""}{r.disqualified ? ` · ${tr("disqualified")}` : ""}{r.tie_needs_review ? ` · ${tr("tieReviewRequired")}` : ""}</small></td><td>{r.for}</td><td>{r.against}</td><td className="bc-stat-win">{r.wins}</td><td className="bc-stat-loss">{r.losses}</td><td>{r.draws}</td><td><span className={`bc-balance ${r.balance > 0 ? "positive" : r.balance < 0 ? "negative" : "neutral"}`}>{r.balance > 0 ? `+${r.balance}` : r.balance}</span></td><td>{tr("cardCountAndDeduction", { count: cards.yellow, deduction: cards.yellowDeduction })}</td><td>{tr("cardCountAndDeduction", { count: cards.red, deduction: cards.redDeduction })}</td><td>{cards.black ? tr("disqualified") : "0"}</td><td><b className="bc-rank-units">{formatRankingUnits(r.units, language)}</b></td></tr>;
    })}</tbody></table>{!rows.length && <p className="bc-empty">{tr("noParticipantsPublished")}</p>}</div>
    <small className="bc-muted">{tr("pfPointsScoredPtPointsAgainstWWins")}</small>
  </section>;
}
