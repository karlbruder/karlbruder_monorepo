export const applicationRoles = ["regular_user", "guild_member", "admin"] as const;

export type ApplicationRole = typeof applicationRoles[number];

export type StaffAccount = {
  id: string;
  email: string | null;
  role: ApplicationRole;
};

export type StaffAccountPage = {
  users: StaffAccount[];
  next_page: number | null;
};
