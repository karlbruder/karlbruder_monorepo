import { useEffect, useState } from "react";
import { getMessageFile } from "@/features/messaging/api/messages";
import type { MessageFile } from "@/features/messaging/api/messages";

const noFiles: MessageFile[] = [];
const supportedElements = new Set(["p", "span", "br", "strong", "b", "em", "i",
  "u", "s", "ul", "ol", "li", "blockquote", "code", "pre", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6", "table", "thead", "tbody", "tr", "td", "th", "caption", "sup"]);

function safeMessageMarkup(html: string, imageUrls: ReadonlyMap<string, string>) {
  const template = document.createElement("template");
  const container = document.createElement("div");
  template.innerHTML = html;
  function append(target: HTMLElement, node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      target.append(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    const tag = element.localName;
    if (tag === "img") {
      const src = imageUrls.get(element.getAttribute("src") ?? "");
      const alt = element.getAttribute("alt") ?? "";
      if (!src) {
        if (alt) target.append(alt);
        return;
      }
      const image = document.createElement("img");
      image.src = src;
      image.alt = alt;
      for (const name of ["width", "height"]) {
        const value = element.getAttribute(name);
        if (value && /^[0-9]{1,4}%?$/.test(value)) image.setAttribute(name, value);
      }
      target.append(image);
      return;
    }
    if (!supportedElements.has(tag) && tag !== "a") {
      if (tag === "div") element.childNodes.forEach(child => append(target, child));
      return;
    }
    const safe = document.createElement(tag);
    const styles: Record<string, RegExp> = {
      "font-family": /^[a-z0-9 ,'"-]{1,120}$/i,
      "font-size": /^(?:[0-9.]+(?:px|pt|em|rem|%)|small|medium|large)$/,
      "line-height": /^(?:[0-9.]+(?:px|pt|em|rem|%)?|normal)$/,
      "font-weight": /^(?:normal|bold|[1-9]00)$/,
      "font-style": /^(?:normal|italic)$/,
      "text-align": /^(?:left|center|right)$/,
      "text-decoration": /^(?:none|underline|line-through)$/,
      "max-width": /^(?:[1-9][0-9]{0,2}px|100%)$/,
      "color": /^(?:#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\))$/i,
      "background-color": /^(?:#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\))$/i,
      "display": /^(?:block|inline|inline-block|table|table-cell|none)$/,
      "vertical-align": /^(?:top|middle|bottom|baseline)$/,
      "border-collapse": /^(?:collapse|separate)$/,
      "text-transform": /^(?:none|uppercase|lowercase|capitalize)$/,
      "list-style-type": /^(?:disc|circle|square|decimal|lower-alpha|upper-alpha|lower-roman|upper-roman|none)$/,
    };
    for (const name of ["width", "height", "min-width", "margin", "margin-top", "margin-right", "margin-bottom", "margin-left", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left", "border-radius", "letter-spacing"]) {
      styles[name] = /^(?:0|auto|[0-9.]+(?:px|pt|em|rem|%))(?:\s+(?:0|auto|[0-9.]+(?:px|pt|em|rem|%))){0,3}$/;
    }
    for (const name of ["border", "border-top", "border-right", "border-bottom", "border-left"]) {
      styles[name] = /^(?:0|none|[0-9.]+px\s+(?:solid|dashed|dotted)\s+(?:#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\)))$/i;
    }
    for (const declaration of (element.getAttribute("style") ?? "").split(";")) {
      const [property, ...rest] = declaration.split(":");
      const name = property.trim().toLowerCase();
      const value = rest.join(":").trim().toLowerCase();
      if (styles[name]?.test(value)) safe.style.setProperty(name, value);
    }
    if (tag === "a") {
      const href = element.getAttribute("href");
      if (href && /^(https:\/\/|mailto:)/i.test(href)) {
        safe.setAttribute("href", href);
        safe.setAttribute("target", "_blank");
        safe.setAttribute("rel", "noopener noreferrer");
      }
    }
    for (const name of ["width", "height", "colspan", "rowspan", "cellpadding", "cellspacing", "border", "align", "valign"]) {
      const value = element.getAttribute(name);
      if (value && /^(?:[0-9]{1,4}%?|left|right|center|top|middle|bottom)$/.test(value)) safe.setAttribute(name, value);
    }
    element.childNodes.forEach(child => append(safe, child));
    target.append(safe);
  }
  template.content.childNodes.forEach(node => append(container, node));
  return container.innerHTML;
}

export function MessageRendered({ userId, html, files = noFiles, en, showDownloads = false }: {
  userId: string;
  html: string;
  files?: MessageFile[];
  en: boolean;
  showDownloads?: boolean;
}) {
  const [imageState, setImageState] = useState<{
    userId: string;
    files: MessageFile[];
    urls: Map<string, string>;
    failed: boolean;
  } | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const urls = new Map<string, string>();
    const inline = files.filter(file => file.kind === "inline" && file.cid);
    if (!inline.length) return;
    void Promise.all(inline.map(async file => {
      try {
        const blob = await getMessageFile(userId, file.id, controller.signal);
        if (!controller.signal.aborted) urls.set(`cid:${file.cid}`, URL.createObjectURL(blob));
        return true;
      } catch { return false; }
    })).then(results => {
      if (!controller.signal.aborted) setImageState({ userId, files, urls, failed: results.includes(false) });
    });
    return () => {
      controller.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [userId, files]);

  async function download(file: MessageFile) {
    setDownloading(file.id); setDownloadError("");
    try {
      const blob = await getMessageFile(userId, file.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.file_name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch {
      setDownloadError(en ? "Could not download the file. Try again." : "Não foi possível baixar o arquivo. Tente novamente.");
    } finally { setDownloading(null); }
  }

  const visibleImages = imageState?.userId === userId && imageState.files === files ? imageState : null;
  const attachments = files.filter(file => file.kind === "attachment");
  return <>
    <div className="message-rendered" dangerouslySetInnerHTML={{ __html: safeMessageMarkup(html, visibleImages?.urls ?? new Map()) }} />
    {visibleImages?.failed && <p role="status">{en ? "Some inline images could not be loaded." : "Não foi possível carregar algumas imagens."}</p>}
    {attachments.length > 0 && <div className="message-files">
      <h3>{en ? "Attachments" : "Anexos"}</h3>
      <ul>{attachments.map(file => <li key={file.id}>
        {showDownloads ? <button type="button" disabled={downloading !== null} onClick={() => void download(file)}>
          {en ? "Download" : "Baixar"} {file.file_name}
        </button> : <span>{file.file_name}</span>}
      </li>)}</ul>
      {downloadError && <p role="alert">{downloadError}</p>}
    </div>}
  </>;
}
