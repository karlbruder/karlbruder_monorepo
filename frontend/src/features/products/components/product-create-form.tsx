import { useRef, useState, type FormEvent } from "react";
import { createProduct } from "@/features/products/api/staff-catalog";
import { catalogCopy } from "@/features/products/utils/catalog-copy";
import { captureSessionScope } from "@/lib/session-scope";
import type { AppLanguage } from "@/utils/app-copy";
import { isValidBrlAmount, normalizeBrlAmount } from "@/utils/brl-amount";

type Props = { userId: string; language: AppLanguage; onCreated: () => Promise<void>; onCancel: () => void };

export function ProductCreateForm({ userId, language, onCreated, onCancel }: Props) {
  const labels = catalogCopy(language);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    const valid = !!name.trim() && name.trim().length <= 255 && !!description.trim() && isValidBrlAmount(amount);
    setInvalid(!valid);
    if (!valid) return;
    const scope = captureSessionScope();
    inFlight.current = true; setPending(true); setFailed(false);
    try {
      await createProduct(userId, { name: name.trim(), description: description.trim(), amount: normalizeBrlAmount(amount) });
      if (scope.isCurrent()) await onCreated();
    } catch {
      if (scope.isCurrent()) setFailed(true);
    } finally {
      inFlight.current = false; setPending(false);
    }
  }

  return <form className="product-catalog-panel product-create-form" aria-labelledby="product-create-title" onSubmit={submit} noValidate>
    <h2 id="product-create-title">{labels.newProduct}</h2>
    <p>{labels.newProductHint}</p>
    <label>{labels.name} *<input value={name} maxLength={255} required aria-invalid={invalid && (!name.trim() || name.trim().length > 255)} onChange={event => setName(event.target.value)} /></label>
    <label>{labels.description} *<textarea value={description} required aria-invalid={invalid && !description.trim()} onChange={event => setDescription(event.target.value)} /></label>
    <label>{labels.initialPrice} *<input value={amount} inputMode="decimal" required aria-invalid={invalid && !isValidBrlAmount(amount)} onChange={event => setAmount(event.target.value)} /></label>
    {invalid && <p role="alert">{labels.invalidProduct}</p>}
    {failed && <p role="alert">{labels.createError}</p>}
    <div className="product-catalog-actions">
      <button className="staff-primary-button" disabled={pending}>{pending ? labels.creating : labels.create}</button>
      <button type="button" disabled={pending} onClick={onCancel}>{labels.cancel}</button>
    </div>
  </form>;
}
