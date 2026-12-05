import { forwardRef, useRef } from "react";
import type { ClipboardEvent } from "react";

export const MessageEditor = forwardRef<HTMLDivElement, { en: boolean }>(function MessageEditor({ en }, ref) {
  const selection = useRef<Range | null>(null);
  function rememberSelection() {
    const selected = window.getSelection();
    if (selected?.rangeCount) selection.current = selected.getRangeAt(0).cloneRange();
  }
  function format(command: string, value?: string) {
    if (selection.current) {
      const selected = window.getSelection();
      selected?.removeAllRanges();
      selected?.addRange(selection.current);
    }
    document.execCommand(command, false, value);
    rememberSelection();
  }
  function paste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
  }
  return <div className="message-editor">
    <div className="message-toolbar" role="toolbar" aria-label={en ? "Text formatting" : "Formatação do texto"}>
      <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => format("bold")}><strong>{en ? "Bold" : "Negrito"}</strong></button>
      <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => format("italic")}><em>{en ? "Italic" : "Itálico"}</em></button>
      <label>{en ? "Size" : "Tamanho"} <select defaultValue="3" onMouseDown={rememberSelection} onChange={event => format("fontSize", event.target.value)}>
        <option value="2">{en ? "Small" : "Pequeno"}</option><option value="3">{en ? "Normal" : "Normal"}</option><option value="5">{en ? "Large" : "Grande"}</option>
      </select></label>
    </div>
    <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-label={en ? "Message" : "Mensagem"} aria-multiline="true" onKeyUp={rememberSelection} onMouseUp={rememberSelection} onPaste={paste} className="message-body-input" />
  </div>;
});
