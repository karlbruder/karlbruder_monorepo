import type { Meta, StoryObj } from '@storybook/react-vite'
import { PageHeader } from '@/components/page-header'

const meta = { title: 'Components/Page header', component: PageHeader,
  parameters: { docs: { description: { component: 'Shared page title and optional breadcrumb navigation. Parent crumbs are links. KBUI-026 governs alignment and navigation.' } } },
  args: { title: 'Torneios', eyebrow: 'Karlbrüder' },
} satisfies Meta<typeof PageHeader>
export default meta
type Story = StoryObj<typeof meta>
export const Root: Story = {}
export const Nested: Story = { args: { title: 'Uma seção com um título longo', breadcrumbs: [{ href: '/tournaments', label: 'Torneios' }] } }
