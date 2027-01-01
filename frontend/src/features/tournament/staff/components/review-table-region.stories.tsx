import { useTranslation } from "react-i18next";
import { useId } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";

const meta = {
  title: "Tournament staff/Review table region",
  component: ReviewTableRegion,
  parameters: { docs: { description: { component: "A named, focusable horizontal scroll region for staff review tables. Keep semantic table headings and provide an accessible name. The region uses the existing review table presentation. KBUI-029 applies." } } },
  args: { label: "", children: null },
  render: () => <TableExample />,
} satisfies Meta<typeof ReviewTableRegion>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

export const LabelledByHeading: Story = { render: () => <HeadingExample /> };
function HeadingExample() {
  const id = useId();
  const { t } = useTranslation(["registration", "common"]);
  return <><h2 id={id}>{t("participantsOnWaitlist")}</h2><ReviewTableRegion labelledBy={id}><table className="review-table"><thead><tr><th scope="col">{t("registration", { ns: "common" })}</th></tr></thead><tbody><tr><th scope="row">T1-000001-1</th></tr></tbody></table></ReviewTableRegion></>;
}

function TableExample() {
  const { t } = useTranslation(["registration", "common"]);
  return <ReviewTableRegion label={t("pendingRequests")}><table className="review-table"><thead><tr><th scope="col">{t("registration", { ns: "common" })}</th><th scope="col">{t("status", { ns: "common" })}</th></tr></thead><tbody><tr><th scope="row">T1-000001-1</th><td>{t("underReview")}</td></tr></tbody></table></ReviewTableRegion>;
}
