export function fillCatalogInput(canvasElement: HTMLElement, id: string, value: string) {
  const input = canvasElement.querySelector(`#${id}`);
  if (!(input instanceof HTMLInputElement)) throw new Error(`Missing catalog input ${id}`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

export function submitCatalogForm(canvasElement: HTMLElement, selector = "form") {
  const form = canvasElement.querySelector(selector);
  if (!(form instanceof HTMLFormElement)) throw new Error("Missing catalog form");
  form.requestSubmit();
}
