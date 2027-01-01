import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from '@storybook/react-vite'
import { PageHeader } from '@/components/page-header'

const meta = { title: 'Components/Page header', component: PageHeader,
  parameters: { docs: { description: { component: 'Shared page title and optional breadcrumb navigation. Parent crumbs are links. KBUI-026 governs alignment and navigation.' } } },
  args: { title: '', eyebrow: 'Karlbrüder' },
  render: args => <LocalizedHeader {...args} />,
} satisfies Meta<typeof PageHeader>
export default meta
type Story = StoryObj<typeof meta>
export const Root: Story = {}
export const Nested: Story = { args: { title: '', breadcrumbs: [{ href: '/tournaments', label: '' }] } }

function LocalizedHeader(args: React.ComponentProps<typeof PageHeader>) {
  const { t } = useTranslation("navigation");
  return <PageHeader {...args} title={args.breadcrumbs ? t("registration") : t("tournaments")} breadcrumbs={args.breadcrumbs?.map(crumb => ({ ...crumb, label: t("tournaments") }))} />;
}
