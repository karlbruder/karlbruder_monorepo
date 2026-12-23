import { apiFetch } from "@/lib/api-client";

export const applicationRoles = ["regular_user", "guild_member", "admin"] as const;
export type ApplicationRole = typeof applicationRoles[number];

export type StaffAccount = {
  id: string;
  email: string | null;
  role: ApplicationRole;
};

type StaffAccountPage = {
  users: StaffAccount[];
  next_page: number | null;
};

export class StaffAccountError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Staff account request failed: ${status}`);
    this.status = status;
  }
}

async function request<T>(userId: string, path: string, init: RequestInit): Promise<T> {
  const response = await apiFetch(`/staff/users${path}`, init, { authentication: "required", expectedAccountId: userId });
  if (!response.ok) throw new StaffAccountError(response.status);
  return response.json();
}

export function staffAccountsKey(actorId: string) {
  return ["staff-accounts", actorId];
}

export async function listStaffAccounts(actorId: string, signal?: AbortSignal) {
  const accounts = new Map<string, StaffAccount>();
  let page: number | null = 1;
  while (page !== null) {
    const result: StaffAccountPage = await request(actorId, `?page=${page}&per_page=100`, { signal });
    for (const account of result.users) accounts.set(account.id, account);
    page = result.next_page;
  }
  return [...accounts.values()];
}

export function updateStaffAccountRole(actorId: string, accountId: string, role: ApplicationRole) {
  return request<StaffAccount>(
    actorId,
    `/${encodeURIComponent(accountId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    },
  );
}
