import '@testing-library/jest-dom/vitest';

globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
};

HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true;
};
HTMLDialogElement.prototype.close = function close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
};
