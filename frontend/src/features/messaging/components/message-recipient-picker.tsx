import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Recipient } from "@/features/messaging/api/messages";

export function MessageRecipientPicker({
  recipients,
  selected,
  onSelectedChange,
}: {
  recipients: Recipient[];
  selected: string[];
  onSelectedChange: (selected: string[]) => void;
}) {
  const { t } = useTranslation("messaging");
  const [search, setSearch] = useState("");
  const [recipientPickerOpen, setRecipientPickerOpen] = useState(false);
  const [activeRecipient, setActiveRecipient] = useState(0);
  const recipientInput = useRef<HTMLInputElement>(null);
  const recipientListId = useId();
  const selectedIds = new Set(selected);
  const selectedRows = recipients.filter(row => selectedIds.has(row.user_id));
  const matching = recipients.filter(row => !selectedIds.has(row.user_id) && `${row.name} ${row.email ?? ""}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const activeIndex = Math.max(0, Math.min(activeRecipient, matching.length - 1));

  function addRecipient(id: string) {
    onSelectedChange(selected.includes(id) ? selected : [...selected, id]);
    setSearch("");
    setActiveRecipient(0);
    setRecipientPickerOpen(true);
    recipientInput.current?.focus();
  }

  return (
    <div className="message-envelope-row message-to-row">
      <label className="message-envelope-label" htmlFor={`${recipientListId}-input`}>{t("to")}</label>
      <div className="message-recipient-field" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setRecipientPickerOpen(false); }}>
        <div className="message-recipient-input-wrap">
          {selectedRows.map(row => <span className="message-recipient-chip" key={row.user_id} title={row.email ? `${row.name} — ${row.email}` : row.name}>
            <span>{row.name}{row.email && <span className="message-chip-email"> &lt;{row.email}&gt;</span>}</span>
            <button type="button" aria-label={t("removeRecipientNamed", { name: row.name })} onClick={() => onSelectedChange(selected.filter(id => id !== row.user_id))}>×</button>
          </span>)}
          <input ref={recipientInput} id={`${recipientListId}-input`} role="combobox" aria-autocomplete="list" aria-controls={recipientListId} aria-expanded={recipientPickerOpen} aria-activedescendant={recipientPickerOpen && matching[activeIndex] ? `${recipientListId}-${activeIndex}` : undefined}
            value={search} placeholder={selected.length ? (t("addRecipient")) : (t("searchRecipients"))}
            onFocus={() => setRecipientPickerOpen(true)} onChange={event => { setSearch(event.target.value); setActiveRecipient(0); setRecipientPickerOpen(true); }}
            onKeyDown={event => {
              if (event.key === "Escape") { setRecipientPickerOpen(false); return; }
              if (event.key === "ArrowDown") { event.preventDefault(); setRecipientPickerOpen(true); setActiveRecipient(index => Math.min(index + 1, matching.length - 1)); }
              if (event.key === "ArrowUp") { event.preventDefault(); setActiveRecipient(index => Math.max(index - 1, 0)); }
              if (event.key === "Enter" && recipientPickerOpen && matching[activeIndex]) { event.preventDefault(); addRecipient(matching[activeIndex].user_id); }
            }} />
        </div>
        {recipientPickerOpen && <div className="message-recipient-menu">
          <div className="message-recipient-menu-actions"><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { onSelectedChange(recipients.map(row => row.user_id)); setSearch(""); setActiveRecipient(0); recipientInput.current?.focus(); }}>{t("selectAll")}</button>
            <button type="button" disabled={!selected.length} onMouseDown={event => event.preventDefault()} onClick={() => { onSelectedChange([]); recipientInput.current?.focus(); }}>{t("clearSelection")}</button></div>
          <div id={recipientListId} role="listbox" aria-label={t("availableRecipients")} className="message-recipient-options">
            {matching.map((row, index) => <div role="option" aria-selected="false" id={`${recipientListId}-${index}`} key={row.user_id} className={`message-recipient-option${index === activeIndex ? " message-recipient-option-active" : ""}`} onMouseEnter={() => setActiveRecipient(index)} onMouseDown={event => event.preventDefault()} onClick={() => addRecipient(row.user_id)}>
              <span className="message-recipient-name">{row.name}</span><span className="message-recipient-email">{row.email ?? (t("emailUnavailable"))}</span>
            </div>)}
            {!matching.length && <p className="message-recipient-empty">{selected.length === recipients.length && recipients.length ? (t("allRecipientsSelected")) : (t("noRecipientsFound"))}</p>}
          </div>
        </div>}
      </div>
    </div>
  );
}
