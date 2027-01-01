import type { Meta, StoryObj } from '@storybook/react-vite'

function Foundations() {
  const tokens = ['ink', 'muted', 'paper', 'surface', 'line', 'accent', 'danger', 'green', 'blue', 'amber']
  return <section><h1>Typography and semantic colors</h1><p>Source Sans 3 · body text</p><p style={{ fontFamily: 'var(--font-display)' }}>Display typography</p><p style={{ fontFamily: 'var(--font-historical)' }}>Historical typography</p>{tokens.map(token => <p key={token}><span style={{ display: 'inline-block', width: 40, height: 24, verticalAlign: 'middle', background: `var(--${token})`, border: '1px solid var(--line)' }} /> --{token}</p>)}</section>
}
const meta = { title: 'Foundations/Tokens and typography', component: Foundations, parameters: { docs: { description: { component: 'Values and licensed fonts from the production global stylesheet. KBWD owns the foundations.' } } } } satisfies Meta<typeof Foundations>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
