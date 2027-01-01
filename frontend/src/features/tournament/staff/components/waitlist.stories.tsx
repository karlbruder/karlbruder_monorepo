import type { Meta, StoryObj } from "@storybook/react-vite";
import { Waitlist } from "@/features/tournament/staff/components/waitlist";
import { CatalogQueryProvider } from "@/testing/catalog-query-provider";
import "@/features/tournament/staff/components/payment-reviews.css";

const meta = { title: "Tournament staff/Waitlist", component: Waitlist,
  parameters: { docs: { description: { component: "Paid participants awaiting a staff decision. Fixture requests are isolated and changes are disabled. CAP-005 and KBUI-029 apply." } } },
  decorators: [Story => <CatalogQueryProvider><Story /></CatalogQueryProvider>],
  args: { userId: "catalog", tournamentId: "1" },
} satisfies Meta<typeof Waitlist>;
export default meta;
type Story = StoryObj<typeof meta>;
export const WithParticipant: Story = {};
export const Empty: Story = { args: { userId: "catalog-empty" } };
export const Error: Story = { args: { userId: "catalog-error" } };
