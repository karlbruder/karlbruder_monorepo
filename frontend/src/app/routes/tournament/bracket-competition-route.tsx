import { useContext } from "react";
import { LanguageContext } from "@/hooks/use-language";
import { useParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth/hooks/use-auth-session";
import { ApplicationFooter } from "@/components/application-footer";
import { BracketCompetition } from "@/features/brackets/components/bracket-competition";

export default function BracketCompetitionRoute() {
  const en = useContext(LanguageContext)?.language === "en";
  const { tournamentId } = useParams();
  const { session, authReady } = useAuthSession();
  const id = Number(tournamentId);
  const role = session?.user.app_metadata?.karlbruder_role;
  const viewerKey = `${session?.user.id ?? "guest"}:${role ?? "guest"}`;

  return (
    <div className="application-page">
      {!authReady ? (
        <p role="status">{en ? "Loading..." : "Carregando..."}</p>
      ) : Number.isSafeInteger(id) && id > 0 ? (
        <BracketCompetition
          key={`${id}:${viewerKey}`}
          id={id}
          account={session?.user.id}
          viewerKey={viewerKey}
          canManage={role === "admin"}
        />
      ) : (
        <p role="alert">{en ? "Invalid tournament." : "Torneio inválido."}</p>
      )}
      <ApplicationFooter />
    </div>
  );
}

// Mounted inside AuthenticatedLayout and StaffLayout; no second footer.
export function StaffBracketCompetitionRoute() {
  const en = useContext(LanguageContext)?.language === "en";
  const { tournamentId } = useParams();
  const { session, authReady } = useAuthSession();
  const id = Number(tournamentId);
  if (!authReady) return <p role="status">{en ? "Loading..." : "Carregando..."}</p>;
  if (session?.user.app_metadata?.karlbruder_role !== "admin") {
    return <p role="alert">{en ? "Access is restricted to staff." : "Acesso restrito à administração."}</p>;
  }
  if (!Number.isSafeInteger(id) || id <= 0) return <p role="alert">{en ? "Invalid tournament." : "Torneio inválido."}</p>;
  const account = session.user.id;
  return <BracketCompetition key={`${id}:${account}:staff`} id={id} admin={account} account={account} viewerKey={`${account}:admin`} />;
}
