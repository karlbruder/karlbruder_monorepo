import type { Preview } from '@storybook/react-vite'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { useLayoutEffect } from 'react'
import { i18n } from '@/lib/i18n'
import { applyAppearance } from '@/hooks/use-appearance'
import '@/app/global.css'
import '@/app/app.css'

const preview: Preview = {
  tags: ['autodocs'],
  globalTypes: {
    theme: { description: 'Appearance', toolbar: { items: ['light', 'dark'] } },
    language: { description: 'Language', toolbar: { items: ['pt', 'en'] } },
  },
  initialGlobals: { theme: 'light', language: 'pt' },
  decorators: [(Story, context) => {
    function Providers() {
      const language = context.globals.language === 'en' ? 'en' : 'pt'
      const theme = context.globals.theme === 'dark' ? 'dark' : 'light'
      useLayoutEffect(() => {
        applyAppearance(theme)
        void i18n.changeLanguage(language)
        document.documentElement.lang = language
      }, [language, theme])
      return <I18nextProvider i18n={i18n}><MemoryRouter><Story /></MemoryRouter></I18nextProvider>
    }
    return <Providers key={`${context.id}-${context.globals.theme}-${context.globals.language}`} />
  }],
}
export default preview
