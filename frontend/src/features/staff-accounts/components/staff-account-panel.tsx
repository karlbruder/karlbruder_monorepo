import { PageHeader } from "@/components/page-header";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { StaffAccountError } from "@/features/staff-accounts/api/staff-accounts";
import { useStaffAccounts } from "@/features/staff-accounts/hooks/use-staff-accounts";
import { AccountRoleForm } from "@/features/staff-accounts/components/account-role-form";
import "@/features/staff-accounts/components/staff-accounts.css";

const pageSize = 25;

type PanelProps = { actorId: string };

export function StaffAccountPanel({ actorId }: PanelProps) {
  const { t } = useTranslation("staffAccounts");
  const { t: tCommon } = useTranslation("common");
  const { t: tNavigation } = useTranslation("navigation");
  const accounts = useStaffAccounts(actorId);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = search.trim().toLowerCase();
  const matches = (accounts.data ?? []).filter((account) =>
    account.id.toLowerCase().includes(term) || account.email?.toLowerCase().includes(term),
  );
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const status = accounts.error instanceof StaffAccountError ? accounts.error.status : null;
  const showResults = accounts.data !== undefined && status !== 401 && status !== 403;

  return (
    <section className="staff-accounts">
      <PageHeader eyebrow={tNavigation("administration")} title={t("title")}><p>{t("sessionNote")}</p></PageHeader>
      <label className="staff-account-search">
        {t("search")}{" "}
        <input type="search" value={search} onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }} />
      </label>
      {accounts.isPending && <p role="status">{t("loading")}</p>}
      {accounts.isError && (
        <p role="alert">
          {status === 403 ? t("forbidden") : t("loadError")}{" "}
          <button type="button" onClick={() => void accounts.refetch()}>{tCommon("retry")}</button>
        </p>
      )}
      {showResults && (matches.length === 0
        ? <div className="operational-empty"><p>{t("empty")}</p></div>
        : <ul className="staff-account-list">{matches.slice(start, start + pageSize).map((account) =>
            <AccountRoleForm key={account.id} account={account} actorId={actorId} />,
          )}</ul>)}
      {showResults && pageCount > 1 && (
        <nav aria-label={t("pages")}>
          <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
            {tCommon("previous")}
          </button>{" "}
          <span>{currentPage} / {pageCount}</span>{" "}
          <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
            {tCommon("next")}
          </button>
        </nav>
      )}
    </section>
  );
}
