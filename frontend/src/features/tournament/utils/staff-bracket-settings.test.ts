import { expect, it } from "vitest";
import { emptyBracketSettings, preserveDisciplineSettings } from "@/features/tournament/utils/staff-bracket-settings";

it("keeps the surviving discipline's capacity and control points when switching forms", () => {
  const points = { limbs: 1, torso: 2, head: 3 };
  const longsword = { modality: "longsword" as const, points };
  const sabre = { modality: "sabre" as const, points, competitor_capacity: 0, control_points: 2 };
  const single = { ...emptyBracketSettings(), modalities: [longsword] };
  const multi = preserveDisciplineSettings(single, { ...single, modalities: [longsword, sabre] }, "60");
  expect(multi.settings.modalities.map(item => item.competitor_capacity)).toEqual([60, 0]);
  const remaining = preserveDisciplineSettings(multi.settings, { ...single, modalities: [sabre] }, multi.capacity);
  expect(remaining.capacity).toBe("0");
  expect(remaining.settings.scoring?.control_points?.value).toBe(2);
});
