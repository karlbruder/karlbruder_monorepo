import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import {
  applicationRoles,
  StaffAccountError,
  useStaffAccounts,
  useUpdateStaffAccountRole,
  type ApplicationRole,
  type StaffAccount,
} from "@/features/staff-accounts/api/staff-accounts";
import "@/features/staff-accounts/components/staff-accounts.css";

const pageSize = 25;

const roleLabelKeys = {
  regular_user: "regularUser",
  guild_member: "guildMember",
  admin: "admin",
} as const;

function roleLabelKey(role: ApplicationRole) {
  return roleLabelKeys[role];
}

type PanelProps = { actorId: string };

function AccountRoleForm({ account, actorId }: PanelProps & { account: StaffAccount }) {
  const { t } = useTranslation("staffAccounts");
  const [draft, setDraft] = useState<ApplicationRole | null>(null);
  const update = useUpdateStaffAccountRole(actorId, account.id);
  const role = draft ?? account.role;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (update.isPending || role === account.role) return;
    update.mutate(role, { onSuccess: () => setDraft(null) });
  }

  const errorStatus = update.error instanceof StaffAccountError ? update.error.status : null;
  const errorMessage = errorStatus === 404 ? t("missing")
    : errorStatus === 403 ? t("forbidden")
    : t("saveError");

  return (
    <li className="staff-account-card">
      <h2>{account.email ?? t("noEmail")}</h2>
      <p>{account.id}</p>
      <p>{t("currentRole")}: {t(roleLabelKey(account.role))}</p>
      <form className="staff-role-form" onSubmit={submit}>
        <label>
          {t("role")}{" "}
          <select
            value={role}
            disabled={update.isPending}
            onChange={(event) => {
              setDraft(event.target.value as ApplicationRole);
              update.reset();
            }}
          >
            {applicationRoles.map((option) => <option key={option} value={option}>{t(roleLabelKey(option))}</option>)}
          </select>
        </label>{" "}
        <button type="submit" disabled={update.isPending || role === account.role}>
          {update.isPending ? t("saving") : t("save")}
        </button>
        {update.isSuccess && <p role="status">{t("saved")}</p>}
        {update.isError && <p role="alert">{errorMessage}</p>}
      </form>
    </li>
  );
}

export function StaffAccountPanel({ actorId }: PanelProps) {
  const { t } = useTranslation("staffAccounts");
  const { t: tCommon } = useTranslation("common");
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
      <h1>{t("title")}</h1>
      <p>{t("sessionNote")}</p>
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
