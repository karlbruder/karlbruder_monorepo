import { useTranslation } from "react-i18next";
import { useEffect } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { BracketHero } from "@/features/brackets/components/bracket-hero";
import { DisciplinePicker } from "@/features/brackets/components/discipline-picker";
import { useBracketOverview } from "@/features/brackets/hooks/use-bracket";
import { BracketManage } from "@/features/brackets/staff/components/bracket-manage";
import { StaffTournamentMatch } from "@/features/brackets/staff/components/staff-tournament-match";
import { useBracketActions, usePenaltyActions, useStaffBracket } from "@/features/brackets/staff/hooks/use-staff-bracket";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import type { Selection } from "@/features/brackets/utils/bracket-view";
import "@/features/brackets/styles/tournament-bracket.css";
import "@/features/brackets/styles/match-athlete.css";
import { routes } from "@/routes";
import { confirmUnsavedNavigation } from "@/hooks/use-unsaved-form-guard";

function StaffBracketPanel({ id, discipline, admin, viewerKey }: { id: number; discipline: string; admin: string; viewerKey: string }) {
  const { t: tr } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const navigate = useNavigate();
  const location = useLocation();
  const openMatch = (selection: Selection) => {
    if (!confirmUnsavedNavigation()) return;
    const params = new URLSearchParams(location.search);
    params.set("discipline", discipline);
    params.set("phase", selection.phase);
    params.set("round", String(selection.round));
    try { sessionStorage.setItem(`staff-bracket-return:${id}`, params.toString()); } catch { /* Browser storage can be unavailable. */ }
    navigate(routes.staffTournamentMatchHref(id, selection.match), { state: { bracketPath: routes.staffTournamentBracketHref(id) } });
  };
  const query = useStaffBracket(id, discipline, viewerKey, admin);
  const mutation = useBracketActions(id, discipline, viewerKey, admin);
  const penaltyMutation = usePenaltyActions(id, discipline, viewerKey, admin);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const phase = params.get("phase");
    const round = params.get("round");
    if (!query.data || !phase || !round || !/^\d+$/.test(round)) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(`round-${phase}-${round}`)?.scrollIntoView?.());
    return () => window.cancelAnimationFrame(frame);
  }, [location.search, query.data]);

  if (query.isLoading) return <p role="status">{tr("loadingBracket")}</p>;
  if (query.isError || !query.data) {
    return (
      <div role="alert" className="bc-panel">
        <p>{tErrors(bracketErrorKey(query.error))}</p>
        <button onClick={() => void query.refetch()}>{tr("tryAgain")}</button>
      </div>
    );
  }

  return (
    <>
      {(mutation.isError || penaltyMutation.isError) && <p role="alert" className="bc-error">{tErrors(bracketErrorKey(mutation.error ?? penaltyMutation.error))}</p>}
      <BracketManage
        key={`${id}-${discipline}-${admin}`}
        id={id}
        admin={admin}
        data={query.data}
        actions={mutation.actions}
        busy={mutation.isPending}
        openMatch={openMatch}
        penaltyActions={penaltyMutation.actions}
        penaltyBusy={penaltyMutation.isPending}
      />
    </>
  );
}

function StaffBracketOverview({ id, admin, viewerKey }: { id: number; admin: string; viewerKey: string }) {
  const { t: tr } = useTranslation("bracket");
  const [params, setParams] = useSearchParams();
  const overview = useBracketOverview(id, viewerKey);
  useEffect(() => {
    try {
      const key = `staff-bracket-return:${id}`;
      const saved = sessionStorage.getItem(key);
      if (!saved) return;
      sessionStorage.removeItem(key);
      setParams(saved, { replace: true });
    } catch { /* Direct links remain usable without browser storage. */ }
  }, [id, setParams]);
  const backPath = routes.staffTournamentHref(id);
  const choose = (discipline: string) => {
    const next = new URLSearchParams(params);
    next.delete("view");
    next.set("discipline", discipline);
    setParams(next);
  };

  if (overview.isLoading) return <section className="bc-page"><p role="status">{tr("loadingTournament")}</p></section>;
  if (!overview.data || overview.isError) return <section className="bc-page"><p role="alert">{tr("tournamentUnavailable")}</p><Link to={backPath}>{tr("back")}</Link></section>;

  const tournament = overview.data;
  const selected = params.get("discipline");
  const current = tournament.disciplines.find(discipline => discipline.discipline === selected)?.discipline ?? tournament.disciplines[0]?.discipline;
  return (
    <section className="bc-page bc-staff-page">
      <Link className="bc-back-link" to={backPath}>← {tr("manageTournament")}</Link>
      <BracketHero tournament={tournament} eyebrow={tr("administration")} compact />
      <div className="bc-row bc-section-heading">
        <div className="bc-heading-group">
          <span className="bc-kicker">{tr("bracketTitle")}</span>
          <h2>{tr("manageMatches")}</h2>
        </div>
        <Link to={routes.tournamentHref(id)}>{tr("viewPublicPage")}</Link>
      </div>
      {!current ? (
        <section className="bc-panel">
          <p>{tr("disciplinesHaveNotBeenConfiguredYet")}</p>
          <Link to={backPath}>{tr("configureTournament")}</Link>
        </section>
      ) : (
        <>
          <DisciplinePicker disciplines={tournament.disciplines} current={current} onChange={choose}>
            <span className="bc-chip">{tr("administratorMode")}</span>
          </DisciplinePicker>
          <StaffBracketPanel key={`${id}-${current}-${viewerKey}`} id={id} discipline={current} admin={admin} viewerKey={viewerKey} />
        </>
      )}
    </section>
  );
}

export function StaffBracket({ id, admin, viewerKey, matchId }: { id: number; admin: string; viewerKey: string; matchId?: number }) {
  if (matchId === undefined) return <StaffBracketOverview id={id} admin={admin} viewerKey={viewerKey} />;
  return <section className="bc-page bc-staff-page bc-match-screen">
    <StaffTournamentMatch id={id} matchId={matchId} admin={admin} viewerKey={viewerKey} />
  </section>;
}
