import type { TextRun } from "@/features/messaging/api/messages";

export function readMessageEditor(root: HTMLElement): { runs: TextRun[] }[] {
  const paragraphs: { runs: TextRun[] }[] = [{ runs: [] }];
  const add = (text: string, style: Omit<TextRun, "text">) => {
    if (text) paragraphs[paragraphs.length - 1].runs.push({ text, ...style });
  };
  const walk = (node: Node, style: Omit<TextRun, "text">) => {
    if (node.nodeType === Node.TEXT_NODE) { add(node.textContent ?? "", style); return; }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") { add("\n", style); return; }
    const block = node.tagName === "DIV" || node.tagName === "P";
    if (block && paragraphs[paragraphs.length - 1].runs.length) paragraphs.push({ runs: [] });
    const fontSize = node.tagName === "FONT" ? node.getAttribute("size") : null;
    const next = { bold: style.bold || node.tagName === "B" || node.tagName === "STRONG",
      italic: style.italic || node.tagName === "I" || node.tagName === "EM",
      size: fontSize === "2" ? "small" as const : fontSize === "5" ? "large" as const : fontSize === "3" ? "normal" as const : style.size };
    node.childNodes.forEach(child => walk(child, next));
    if (block && paragraphs[paragraphs.length - 1].runs.length) paragraphs.push({ runs: [] });
  };
  root.childNodes.forEach(child => walk(child, { bold: false, italic: false, size: "normal" }));
  if (paragraphs.length > 1 && !paragraphs[paragraphs.length - 1].runs.length) paragraphs.pop();
  return paragraphs;
}
