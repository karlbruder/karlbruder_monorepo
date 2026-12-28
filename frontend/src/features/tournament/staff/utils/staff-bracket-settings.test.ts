import { expect, it } from "vitest";
import { emptyBracketSettings, preserveDisciplineSettings } from "@/features/tournament/staff/utils/staff-bracket-settings";

it("keeps the surviving discipline's capacity and control points when switching forms", () => {
  const points = { limbs: 1, torso: 2, head: 3 };
  const longsword = { discipline: "longsword" as const, points };
  const sabre = { discipline: "sabre" as const, points, competitor_capacity: 0, control_points: 2 };
  const single = { ...emptyBracketSettings(), disciplines: [longsword] };
  const multi = preserveDisciplineSettings(single, { ...single, disciplines: [longsword, sabre] }, "60");
  expect(multi.settings.disciplines.map(item => item.competitor_capacity)).toEqual([60, 0]);
  const remaining = preserveDisciplineSettings(multi.settings, { ...single, disciplines: [sabre] }, multi.capacity);
  expect(remaining.capacity).toBe("0");
  expect(remaining.settings.scoring?.control_points?.value).toBe(2);
});
