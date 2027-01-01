import type { StorybookConfig } from '@storybook/react-vite'
import { fileURLToPath, URL } from 'node:url'

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.tsx'],
  addons: [...(process.env.CATALOG_BROWSER_TEST ? [] : ['@storybook/addon-a11y']), '@storybook/addon-docs'],
  framework: '@storybook/react-vite',
  viteFinal: async (config) => ({
    ...config,
    resolve: { ...config.resolve, alias: { ...config.resolve?.alias, '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  }),
}
export default config
