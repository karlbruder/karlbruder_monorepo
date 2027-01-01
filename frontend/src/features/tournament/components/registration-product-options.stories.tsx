import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationProductOptions } from "@/features/tournament/components/registration-product-options";
import type { TournamentProduct } from "@/features/tournament/api/schemas";

const products: TournamentProduct[] = [
  { id: 1, product_id: 1, name: "Competidor", description: "Participação na competição", price_id: 1, amount: "120.00", currency: "BRL" },
  { id: 2, product_id: 2, name: "Apoiador", description: "Acesso ao evento", price_id: 2, amount: "60.00", currency: "BRL" },
  { id: 3, product_id: 3, name: "Inscrição sem preço disponível", description: "", price_id: null, amount: null, currency: "BRL" },
];
const meta = {
  title: "Tournament/Registration product options",
  component: RegistrationProductOptions,
  parameters: { docs: { description: { component: "Feature-owned registration options with radio selection. Prices and availability are synthetic. The workflow owns eligibility and validation. KBUI-028 and KBUI-033 apply." } } },
  args: { products, productsState: "ready", selectedProductId: null, errors: {}, onSelect: () => {}, onRetry: () => {} },
} satisfies Meta<typeof RegistrationProductOptions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Available: Story = {
  render: args => <InteractiveOptions {...args} />,
};
export const CapacityFull: Story = { args: { products: [{ ...products[0], consumes_capacity: true, capacity_full: true }], selectedProductId: 1 } };
export const Loading: Story = { args: { products: [], productsState: "loading" } };
export const Error: Story = { args: { products: [], productsState: "error" } };
export const Empty: Story = { args: { products: [] } };
function InteractiveOptions(args: React.ComponentProps<typeof RegistrationProductOptions>) {
  const [selectedProductId, setSelectedProductId] = useState<number | null>(args.selectedProductId);
  return <RegistrationProductOptions {...args} selectedProductId={selectedProductId} onSelect={setSelectedProductId} />;
}
