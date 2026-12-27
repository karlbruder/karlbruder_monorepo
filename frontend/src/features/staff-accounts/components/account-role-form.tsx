import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { StaffAccountError } from "@/features/staff-accounts/api/staff-accounts";
import { useUpdateStaffAccountRole } from "@/features/staff-accounts/hooks/use-staff-accounts";
import { applicationRoles, type ApplicationRole, type StaffAccount } from "@/features/staff-accounts/api/schemas";

const roleLabelKeys = {
  regular_user: "regularUser",
  guild_member: "guildMember",
  admin: "admin",
} as const;

function roleLabelKey(role: ApplicationRole) {
  return roleLabelKeys[role];
}

export function AccountRoleForm({ account, actorId }: { account: StaffAccount; actorId: string }) {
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
