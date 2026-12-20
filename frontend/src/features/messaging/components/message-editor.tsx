import { useTranslation } from "react-i18next";
import type { AppLanguage } from "@/lib/i18n";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import { EmailEditor, type EmailEditorRef } from "@react-email/editor";
import "@react-email/editor/extensions";
import "@tiptap/extensions";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import "@react-email/editor/themes/default.css";

export type MessageEditorHandle = {
  getHtml(): Promise<string>;
  insertImage(src: string, alt: string): boolean;
  removeImage(src: string): void;
};

type Props = {
  ref: Ref<MessageEditorHandle>;
  language: AppLanguage;
  onImagesChange: (urls: string[]) => void;
  onImageUpload: (file: File) => Promise<string>;
  children?: ReactNode;
};

export function MessageEditor({ ref, language, onImagesChange, onImageUpload, children }: Props) {
  const { t } = useTranslation("messaging", { lng: language });
  const emailEditor = useRef<EmailEditorRef>(null);
  const uploadRef = useRef(onImageUpload);
  const [editor, setEditor] = useState<Editor | null>(null);
  const formatting = useEditorState({ editor, selector: ({ editor: current }) => ({
    bold: current?.isActive("bold") ?? false,
    italic: current?.isActive("italic") ?? false,
    underline: current?.isActive("underline") ?? false,
    strike: current?.isActive("strike") ?? false,
    bulletList: current?.isActive("bulletList") ?? false,
    orderedList: current?.isActive("orderedList") ?? false,
    blockquote: current?.isActive("blockquote") ?? false,
  }) });
  useEffect(() => { uploadRef.current = onImageUpload; }, [onImageUpload]);
  const uploadImage = useCallback(async (file: File) => ({ url: await uploadRef.current(file) }), []);

  useImperativeHandle(ref, () => ({
    getHtml: () => emailEditor.current?.getEmailHTML() ?? Promise.resolve(""),
    insertImage(src, alt) {
      const active = emailEditor.current?.editor;
      return active?.chain().focus().setTextSelection(active.state.selection.to)
        .insertContent([{ type: "image", attrs: { src, alt } }, { type: "paragraph" }]).run() ?? false;
    },
    removeImage(src) {
      const active = emailEditor.current?.editor;
      if (!active) return;
      const positions: { from: number; to: number }[] = [];
      active.state.doc.descendants((node, pos) => {
        if (node.type.name === "image" && node.attrs.src === src) positions.push({ from: pos, to: pos + node.nodeSize });
      });
      const chain = active.chain();
      for (const range of positions.reverse()) chain.deleteRange(range);
      chain.run();
    },
  }), []);

  function toolbarButton(label: string, glyph: ReactNode, action: () => void, pressed?: boolean) {
    return <button type="button" title={label} aria-label={label} aria-pressed={pressed} disabled={!editor}
      onMouseDown={event => event.preventDefault()} onClick={action}>{glyph}</button>;
  }
  function setTextStyle(name: string, value: string) {
    if (!editor) return;
    const style = document.createElement("span").style;
    style.cssText = editor.getAttributes("preservedStyle").style ?? "";
    style.setProperty(name, value);
    editor.chain().focus().setMark("preservedStyle", { style: style.cssText }).run();
  }

  return <div className="message-editor">
    <div className="message-toolbar" role="toolbar" aria-label={t("textFormatting")}>
      <div className="message-tool-group">
        <select aria-label={t("font")} defaultValue="Arial, sans-serif" onChange={event => setTextStyle("font-family", event.target.value)}>
          <option value="Arial, sans-serif">Arial</option><option value="Georgia, serif">Georgia</option><option value="Verdana, sans-serif">Verdana</option><option value="Courier New, monospace">Courier</option>
        </select>
        <select aria-label={t("fontSize")} defaultValue="16px" onChange={event => setTextStyle("font-size", event.target.value)}>
          {[12, 14, 16, 18, 20, 24, 30, 36].map(size => <option key={size} value={`${size}px`}>{size}</option>)}
        </select>
        <label className="message-color-control" title={t("textColor")}><span aria-hidden="true">A</span><input type="color" aria-label={t("textColor")} defaultValue="#333333" onChange={event => setTextStyle("color", event.target.value)} /></label>
      </div>
      <div className="message-tool-group">
        {toolbarButton(t("undo"), <span aria-hidden="true">↶</span>, () => { editor?.chain().focus().undo().run(); })}
        {toolbarButton(t("redo"), <span aria-hidden="true">↷</span>, () => { editor?.chain().focus().redo().run(); })}
      </div>
      <div className="message-tool-group">
        <label className="message-format-select"><span className="visually-hidden">{t("textStyle")}</span><select aria-label={t("textStyle")} defaultValue="paragraph" onChange={event => {
          const chain = editor?.chain().focus();
          if (event.target.value === "paragraph") chain?.setParagraph().run();
          else chain?.toggleHeading({ level: Number(event.target.value) as 1 | 2 | 3 }).run();
        }}><option value="paragraph">{t("normalText")}</option><option value="1">{t("headingOne")}</option><option value="2">{t("headingTwo")}</option><option value="3">{t("headingThree")}</option></select></label>
        {toolbarButton(t("bold"), <strong aria-hidden="true">B</strong>, () => { editor?.chain().focus().toggleBold().run(); }, formatting?.bold)}
        {toolbarButton(t("italic"), <em aria-hidden="true">I</em>, () => { editor?.chain().focus().toggleItalic().run(); }, formatting?.italic)}
        {toolbarButton(t("underline"), <span aria-hidden="true" style={{ textDecoration: "underline" }}>U</span>, () => { editor?.chain().focus().toggleUnderline().run(); }, formatting?.underline)}
        {toolbarButton(t("strikethrough"), <span aria-hidden="true" style={{ textDecoration: "line-through" }}>S</span>, () => { editor?.chain().focus().toggleStrike().run(); }, formatting?.strike)}
      </div>
      <div className="message-tool-group">
        {toolbarButton(t("bulletedList"), <span aria-hidden="true">☷</span>, () => { editor?.chain().focus().toggleBulletList().run(); }, formatting?.bulletList)}
        {toolbarButton(t("numberedList"), <span aria-hidden="true">≡</span>, () => { editor?.chain().focus().toggleOrderedList().run(); }, formatting?.orderedList)}
        {toolbarButton(t("quote"), <span aria-hidden="true">❝</span>, () => { editor?.chain().focus().toggleBlockquote().run(); }, formatting?.blockquote)}
        {toolbarButton(t("divider"), <span aria-hidden="true">―</span>, () => { editor?.chain().focus().setHorizontalRule().run(); })}
        <select aria-label={t("alignment")} defaultValue="left" onChange={event => { editor?.chain().focus().setAlignment(event.target.value).run(); }}>
          <option value="left">{t("alignLeft")}</option><option value="center">{t("alignCenter")}</option><option value="right">{t("alignRight")}</option>
        </select>
      </div>
      <div className="message-tool-group message-media-tools">{children}</div>
    </div>
    <EmailEditor ref={emailEditor} className="message-email-editor" placeholder={t("messagePlaceholder")}
      onUploadImage={uploadImage}
      onReady={ready => {
        const active = ready.editor;
        if (!active) return;
        active.view.dom.setAttribute("role", "textbox");
        active.view.dom.setAttribute("aria-label", t("message"));
        active.view.dom.setAttribute("aria-multiline", "true");
        active.view.dom.classList.add("message-body-input");
        setEditor(active);
      }}
      onUpdate={current => {
        const urls: string[] = [];
        current.editor?.state.doc.descendants(node => {
          if (node.type.name === "image" && typeof node.attrs.src === "string") urls.push(node.attrs.src);
        });
        onImagesChange(urls);
      }} />
  </div>;
}
