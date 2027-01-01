import type { Meta, StoryObj } from "@storybook/react-vite";
import { PaymentReviewQueue } from "@/features/tournament/staff/components/payment-review-queue";
import { CatalogQueryProvider } from "@/testing/catalog-query-provider";
import "@/features/tournament/staff/components/payment-reviews.css";

const meta = {
  title: "Tournament staff/Payment review queue",
  component: PaymentReviewQueue,
  parameters: { docs: { description: { component: "Queue for payment proof review. Records are synthetic and actions cannot reach live services. PAY and KBUI-029 apply." } } },
  decorators: [Story => <CatalogQueryProvider><Story /></CatalogQueryProvider>],
  args: { userId: "catalog", onReview: () => {} },
} satisfies Meta<typeof PaymentReviewQueue>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pending: Story = {};
export const Empty: Story = { args: { userId: "catalog-empty" } };
export const Error: Story = { args: { userId: "catalog-error" } };
