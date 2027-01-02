import type { Meta, StoryObj } from "@storybook/react-vite";
import TournamentRegistration from "@/features/tournament/components/tournament-registration";
import { CatalogNoticeProvider } from "@/testing/catalog-notice-fixtures";

const meta = { title: "Tournament/Registration entry", component: TournamentRegistration,
  parameters: { docs: { description: { component: "Registration entry errors in isolation. The catalog uses no live services." } } },
  decorators: [Story => <CatalogNoticeProvider><Story /></CatalogNoticeProvider>],
  args: { user: null, authReady: true, authError: null, signInButton: null },
} satisfies Meta<typeof TournamentRegistration>;
export default meta;
type Story = StoryObj<typeof meta>;
export const InvalidLink: Story = { args: { invalidLink: true } };
export const UnavailableTournament: Story = { args: { tournamentId: 1 } };
