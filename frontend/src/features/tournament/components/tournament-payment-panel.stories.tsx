import type { Meta, StoryObj } from "@storybook/react-vite";
import TournamentPaymentPanel from "@/features/tournament/components/tournament-payment-panel";
import { CatalogNoticeProvider } from "@/testing/catalog-notice-fixtures";
import { catalogNumber, catalogTournament, catalogUser } from "@/testing/catalog-notice-data";
import "@/features/tournament/components/tournament-registration.css";

const meta = { title: "Tournament/Payment panel", component: TournamentPaymentPanel,
  parameters: { docs: { description: { component: "Registration payment states with synthetic instructions. Catalog mutations are disabled." } } },
  decorators: [Story => <CatalogNoticeProvider><Story /></CatalogNoticeProvider>],
  args: { tournament: catalogTournament, user: catalogUser, registrationNumber: catalogNumber, registrationStatus: "waitlist", onProofSubmitted: () => {}, onRegistrationRefresh: async () => {} },
} satisfies Meta<typeof TournamentPaymentPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Waitlist: Story = {};
export const Cancelled: Story = { args: { registrationStatus: "cancelled" } };
export const AwaitingReview: Story = { args: { registrationStatus: "awaiting_payment_confirmation" } };
export const Error: Story = { args: { user: { ...catalogUser, id: "catalog-error" } } };
