import '@testing-library/jest-dom/vitest'


// jsdom has dialog elements but does not implement their native opening methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };
