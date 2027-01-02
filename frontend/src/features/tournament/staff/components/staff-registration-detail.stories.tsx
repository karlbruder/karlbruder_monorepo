import type { Meta, StoryObj } from "@storybook/react-vite";
import { StaffRegistrationDetail } from "@/features/tournament/staff/components/staff-registration-detail";
import { CatalogNoticeProvider } from "@/testing/catalog-notice-fixtures";
import { catalogNumber, catalogUser } from "@/testing/catalog-notice-data";
import "@/features/tournament/staff/components/staff-registration-detail.css";
import "@/features/tournament/components/tournament-registration.css";

const meta = { title: "Tournament staff/Registration detail", component: StaffRegistrationDetail,
  parameters: { docs: { description: { component: "Staff registration detail with synthetic data and a missing parental consent notice. Catalog mutations are disabled." } } },
  decorators: [Story => <CatalogNoticeProvider><Story /></CatalogNoticeProvider>],
  args: { user: catalogUser, tournamentId: "1", registrationNumber: catalogNumber },
} satisfies Meta<typeof StaffRegistrationDetail>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ConsentRequired: Story = {};
export const Error: Story = { args: { user: { ...catalogUser, id: "catalog-error" } } };
