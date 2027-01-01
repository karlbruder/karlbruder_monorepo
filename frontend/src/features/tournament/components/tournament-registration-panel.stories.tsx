import type { Meta, StoryObj } from "@storybook/react-vite";
import TournamentRegistrationPanel from "@/features/tournament/components/tournament-registration-panel";
import { CatalogNoticeProvider } from "@/testing/catalog-notice-fixtures";
import { catalogNumber, catalogTournament, catalogUser } from "@/testing/catalog-notice-data";
import "@/features/tournament/components/tournament-registration.css";

const meta = { title: "Tournament/Registration panel", component: TournamentRegistrationPanel,
  parameters: { docs: { description: { component: "Owner registration with synthetic data. Catalog mutations are disabled." } } },
  decorators: [Story => <CatalogNoticeProvider><Story /></CatalogNoticeProvider>],
  args: { tournament: catalogTournament, user: catalogUser, registrationNumber: catalogNumber },
} satisfies Meta<typeof TournamentRegistrationPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Confirmed: Story = {};
export const Error: Story = { args: { user: { ...catalogUser, id: "catalog-error" } } };
