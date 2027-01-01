import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReviewTableRegion } from "@/features/tournament/staff/components/review-table-region";

const meta = {
  title: "Tournament staff/Review table region",
  component: ReviewTableRegion,
  parameters: { docs: { description: { component: "A named, focusable horizontal scroll region for staff review tables. Keep semantic table headings and provide an accessible name. The region uses the existing review table presentation. KBUI-014 applies." } } },
  args: { label: "Inscrições de exemplo", children: <table className="review-table"><thead><tr><th scope="col">Inscrição</th><th scope="col">Situação</th></tr></thead><tbody><tr><th scope="row">Exemplo 001</th><td>Em análise</td></tr></tbody></table> },
} satisfies Meta<typeof ReviewTableRegion>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
