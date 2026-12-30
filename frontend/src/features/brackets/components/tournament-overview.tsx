import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { getBracket } from "@/features/brackets/api/bracket";
import { getPolicyDocuments, getAdditionalDocuments, getDocumentBlob } from "@/features/brackets/api/documents";
import type { Overview, TournamentDocument } from "@/features/brackets/api/schemas";
import { bracketAreas, disciplineLabels } from "@/features/brackets/utils/bracket-view";
import { PUBLIC_BRACKET_REFRESH_INTERVAL_MS } from "@/features/brackets/hooks/use-bracket";
import { useOpenFetchedBlob } from "@/hooks/use-open-fetched-blob";
import { routes } from "@/routes";

function DocumentLink({ id, doc, account }: { id: number; doc: TournamentDocument; account?: string }) {
  const { t: tr } = useTranslation("bracket");
  const document = useOpenFetchedBlob();

  return (
    <div className="bc-doc-item">
      <button
        type="button"
        className="bc-doc-link"
        disabled={document.opening}
        onClick={() => void document.open(() => getDocumentBlob(id, doc, undefined, account))}
      >
        <span className="bc-doc-type">{doc.content_type === "application/pdf" ? "PDF" : "IMG"}</span>
        <span>
          <strong>{doc.purpose === "rules" ? tr("technicalRules") : doc.title}</strong>
          <small>{document.opening ? tr("opening") : doc.original_file_name}</small>
        </span>
        <span aria-hidden="true">↗</span>
      </button>
      {document.failed && <small role="alert">{tr("couldNotOpenPleaseTryAgain")}</small>}
    </div>
  );
}

export function TournamentOverview({
  t,
  account,
  viewerKey,
  competitionOpen = true,
  canManage = false,
  discipline,
  renderCover,
  registrationNumber,
  registrationStatus,
  registrationUnknown = false,
}: {
  t: Overview;
  account?: string;
  viewerKey: string;
  competitionOpen?: boolean;
  canManage?: boolean;
  discipline?: string;
  renderCover?: (tournament: Overview) => ReactNode;
  registrationNumber?: string;
  registrationStatus?: ReactNode;
  registrationUnknown?: boolean;
}) {
  const { t: tr } = useTranslation("bracket");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const description = t.description || tr("descriptionNotYetAvailable");
  const isLongDescription = description.length > 400;
  const expanded = expandedId === t.id;
  const preview = isLongDescription && !expanded ? `${description.slice(0, 400).trimEnd()}…` : description;
  const policy = useQuery({
    queryKey: ["bc-policy-documents", t.id, viewerKey],
    queryFn: ({ signal }) => getPolicyDocuments(t.id, signal),
  });
  const additional = useQuery({
    queryKey: ["bc-additional-documents", t.id, viewerKey],
    queryFn: ({ signal }) => getAdditionalDocuments(t.id, account!, signal),
    enabled: !!account,
  });
  const results = useQueries({
    queries: t.disciplines.map(discipline => ({
      queryKey: ["bracket", t.id, discipline.discipline, viewerKey, "public"],
      queryFn: ({ signal }: { signal: AbortSignal }) => getBracket(t.id, discipline.discipline, signal),
      enabled: competitionOpen,
      refetchInterval: PUBLIC_BRACKET_REFRESH_INTERVAL_MS,
    })),
  });
  const registrationParams = new URLSearchParams();
  if (registrationNumber) registrationParams.set("registration_number", registrationNumber);
  if (discipline) registrationParams.set("discipline", discipline);
  const docs = [
    ...Object.entries(policy.data ?? {}).filter(([purpose]) => purpose === "rules").map(([, doc]) => ({ ...doc, purpose: "rules" as const })),
    ...(additional.data ?? []),
  ];
  const published = t.disciplines.flatMap((discipline, index) => {
    const data = results[index]?.data;
    return data?.state.completed
      ? [{ label: disciplineLabels[discipline.discipline] ? tr(disciplineLabels[discipline.discipline]) : discipline.discipline, rows: data.final_standings.slice(0, 3) }]
      : [];
  });

  return (
    <div className="bc-home-grid">
      <div className="bc-stack">
        <section className="bc-panel bc-overview-info">
          <div className="bc-heading-group">
            <span className="bc-kicker">{tr("generalInformation")}</span>
            <h2>{tr("aboutTheTournament")}</h2>
          </div>
          {renderCover?.(t)}
          <p className="bc-description">{preview}</p>
          {isLongDescription && <button type="button" className="bc-description-toggle" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : t.id)}>{tr(expanded ? "showLess" : "showMore")}</button>}
          {t.location && <p className="bc-muted">{tr("location")}: {t.location}</p>}
          <h3 className="bc-doc-heading">{tr("tournamentDocuments")}</h3>
          {docs.map(doc => <DocumentLink key={`${doc.purpose ?? "additional"}:${doc.id}`} id={t.id} doc={doc} account={account} />)}
          {(policy.isLoading || !!account && additional.isLoading) && <p className="bc-muted" role="status">{tr("loadingDocuments")}</p>}
          {(policy.isError || !!account && additional.isError) && <p role="alert" className="bc-error">{tr("someDocumentsCouldNotBeLoaded")}</p>}
          {!account && <p className="bc-muted"><Link to={routes.signIn}>{tr("signIn")}</Link> {tr("signInForScheduleAndDocuments")}</p>}
          {!!account && !docs.length && !policy.isLoading && !additional.isLoading && !policy.isError && !additional.isError && <p className="bc-muted">{tr("noDocumentsPublished")}</p>}
        </section>
        <section className="bc-panel bc-home-results">
          <div className="bc-heading-group">
            <span className="bc-kicker">{tr("hallOfChampions")}</span>
            <h2>{tr("podiumsByDiscipline")}</h2>
          </div>
          {published.map(podium => (
            <div className="bc-home-podium" key={podium.label}>
              <h3>{podium.label}</h3>
              <ol>
                {podium.rows.map((row, index) => (
                  <li key={row.id}>
                    <span className={`bc-medal bc-medal-${index + 1}`}>{index + 1}º</span>
                    <span>
                      <strong>{row.name}</strong>
                      <small>{row.club}</small>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {!published.length && (
            <p className="bc-muted">
              {results.some(query => query.isLoading)
                ? tr("loadingResults")
                : results.some(query => query.isError)
                  ? tr("couldNotLoadAllResults")
                  : tr("podiumPublicationNotice")}
            </p>
          )}
        </section>
      </div>
      <aside className="bc-stack bc-home-actions" aria-label={tr("brackets")}>
        <h2>{tr("brackets")}</h2>
        {!competitionOpen && <div className="bc-panel bc-competition-pending"><p>{tr("competitionNotYetOpen")}</p></div>}
        {competitionOpen && bracketAreas.filter(area => area.id !== "manage" || canManage).map(area => {
          const params = new URLSearchParams();
          if (area.id !== "manage") params.set("view", area.id);
          if (discipline) params.set("discipline", discipline);
          const base = area.id === "manage" ? routes.staffTournamentBracketHref(t.id) : routes.tournamentHref(t.id);
          return <Link className={`bc-area bc-area-${area.id}`} key={area.id} to={`${base}${params.size ? `?${params}` : ""}`}>
            <span className="bc-area-symbol" aria-hidden="true">{area.symbol}</span>
            <span><strong>{tr(area.title)}</strong><small>{tr(area.description)}</small></span>
            <span aria-hidden="true">→</span>
          </Link>;
        })}
        {registrationStatus && <div className="bc-registration-status"><span>{tr("yourRegistration")}</span>{registrationStatus}</div>}
        <Link className="bc-registration-link" to={`${routes.tournamentRegistrationHref(t.id)}${registrationParams.size ? `?${registrationParams}` : ""}`}>
          {tr(registrationNumber ? "followRegistration" : registrationUnknown ? "registrationLabel" : "registrationAction")} <span aria-hidden="true">→</span>
        </Link>
      </aside>
    </div>
  );
}
