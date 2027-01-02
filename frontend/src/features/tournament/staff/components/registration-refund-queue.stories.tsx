import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationRefundQueue } from "@/features/tournament/staff/components/registration-refund-queue";
import { CatalogQueryProvider } from "@/testing/catalog-query-provider";
import "@/features/tournament/staff/components/payment-reviews.css";

const meta = { title: "Tournament staff/Refund queue", component: RegistrationRefundQueue,
  parameters: { docs: { description: { component: "Staff queue for outstanding refunds. Fixture data is synthetic and mutations are disabled. PAY-012 and KBUI-029 apply." } } },
  decorators: [Story => <CatalogQueryProvider><Story /></CatalogQueryProvider>], args: { userId: "catalog" },
} satisfies Meta<typeof RegistrationRefundQueue>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pending: Story = {};
export const Empty: Story = { args: { userId: "catalog-empty" } };
export const Error: Story = { args: { userId: "catalog-error" } };
