import type { Meta, StoryObj } from "@storybook/react-vite";
import { StaffRegistrationSummary } from "@/features/tournament/staff/components/staff-registration-summary";
import type { RegistrationSummary } from "@/features/tournament/api/schemas";
import "@/features/tournament/staff/components/payment-reviews.css";

const counts = { total: 12, confirmed: 8, cancelled: 1, occupied_seats: 8 };
const metric = { amount: "1200.00", complete: true, missing_registration_count: 0 };
const money = { currency: "BRL", registration_prices: metric, discounts: { ...metric, amount: "0.00" }, after_discounts: metric, received: metric } as const;
const summary: RegistrationSummary = {
  tournament_id: 1, generated_at: "2027-01-01T00:00:00Z", counts,
  disciplines: [{ id: 1, discipline: "longsword", capacity: 32, occupied: 8 }],
  money, products: [{ tournament_product_id: 1, name: "Competidor de exemplo", available_for_registration: true, consumes_capacity: true, counts, money }],
};
const meta = {
  title: "Tournament staff/Registration summary",
  component: StaffRegistrationSummary,
  parameters: { docs: { description: { component: "Staff registration counts and financial summary. Rows and amounts are synthetic. The keyboard-focusable region permits horizontal scrolling on narrow screens. KBUI-014 applies." } } },
  args: { summary },
} satisfies Meta<typeof StaffRegistrationSummary>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Summary: Story = {};
const zero = { ...metric, amount: "0.00" };
export const Empty: Story = { args: { summary: { ...summary, products: [], disciplines: [], counts: { total: 0, confirmed: 0, cancelled: 0, occupied_seats: 0 }, money: { currency: "BRL", registration_prices: zero, discounts: zero, after_discounts: zero, received: zero } } } };
