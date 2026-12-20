import '@testing-library/jest-dom/vitest'
import { beforeEach } from 'vitest'
import { i18n } from '@/lib/i18n'

beforeEach(() => {
  void i18n.changeLanguage('pt')
})

// jsdom has dialog elements but does not implement their native opening methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };
