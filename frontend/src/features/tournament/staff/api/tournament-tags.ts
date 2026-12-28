import type { TournamentTag } from "@/features/tournament/api/schemas";
import { readTags, registrationTagsPath, tagRequest, tournamentPath } from "@/features/tournament/api/tournament-tags";

export const getStaffSelection = (userId: string, id: number | string, number: string, signal?: AbortSignal) => readTags(userId, `/staff${registrationTagsPath(id, number)}`, signal);
export const saveStaffSelection = (userId: string, id: number | string, number: string, tagIds: number[]) => tagRequest<TournamentTag[]>(userId, `/staff${registrationTagsPath(id, number)}`, { method: "PATCH", body: JSON.stringify({ tag_ids: tagIds }) });
export const saveTag = (userId: string, id: number | string, values: { name: string; eligibility_description: string }, tagId?: number) => tagRequest<TournamentTag>(userId, `/staff${tournamentPath(id)}/tags${tagId ? `/${tagId}` : ""}`, { method: tagId ? "PATCH" : "POST", body: JSON.stringify(values) });
export const deleteTag = (userId: string, id: number | string, tagId: number) => tagRequest<void>(userId, `/staff${tournamentPath(id)}/tags/${tagId}`, { method: "DELETE" });
