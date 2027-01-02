import type { StorybookConfig } from '@storybook/react-vite'
import { fileURLToPath, URL } from 'node:url'

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.tsx'],
  addons: [...(process.env.CATALOG_BROWSER_TEST ? [] : ['@storybook/addon-a11y']), '@storybook/addon-docs'],
  framework: '@storybook/react-vite',
  viteFinal: async (config) => {
    const original = config.resolve?.alias ?? []
    const aliases = Array.isArray(original) ? original : Object.entries(original).map(([find, replacement]) => ({ find, replacement }))
    return {
      ...config,
      resolve: { ...config.resolve, alias: [
        { find: '@/lib/api-client', replacement: fileURLToPath(new URL('../src/testing/catalog-staff-api.ts', import.meta.url)) },
        { find: '@/features/auth/api/auth', replacement: fileURLToPath(new URL('../src/testing/catalog-auth-api.ts', import.meta.url)) },
        { find: '@', replacement: fileURLToPath(new URL('../src', import.meta.url)) },
        ...aliases,
      ] },
    }
  },
}
export default config
