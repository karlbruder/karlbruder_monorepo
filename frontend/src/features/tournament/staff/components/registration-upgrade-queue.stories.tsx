import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationUpgradeQueue } from "@/features/tournament/staff/components/registration-upgrade-queue";
import { CatalogQueryProvider } from "@/testing/catalog-query-provider";
import "@/features/tournament/staff/components/payment-reviews.css";

const meta = { title: "Tournament staff/Upgrade queue", component: RegistrationUpgradeQueue,
  parameters: { docs: { description: { component: "Staff queue for pending upgrade requests. Fixture data is synthetic and isolated. REG-021 and KBUI-029 apply." } } },
  decorators: [Story => <CatalogQueryProvider><Story /></CatalogQueryProvider>], args: { userId: "catalog" },
} satisfies Meta<typeof RegistrationUpgradeQueue>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pending: Story = {};
export const Empty: Story = { args: { userId: "catalog-empty" } };
export const Error: Story = { args: { userId: "catalog-error" } };
