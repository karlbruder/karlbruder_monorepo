import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrimaryButton } from '@/components/primary-button'

const meta = { title: 'Components/Primary button', component: PrimaryButton,
  parameters: { docs: { description: { component: 'Full-width account form action. Use a native button type and communicate pending state in its label. KBUI controls and KBWD focus rules apply.' } } },
  args: { children: 'Entrar', type: 'button' },
} satisfies Meta<typeof PrimaryButton>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Pending: Story = { args: { children: 'Entrando…', disabled: true } }
export const LongLabel: Story = { args: { children: 'Continue with a long translated action label' } }
