import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { deleteMessageDraftFile, uploadMessageFile } from "@/features/messaging/api/messages";
import type { MessageFile, MessageFileKind } from "@/features/messaging/api/messages";
import type { MessageEditorHandle } from "@/features/messaging/components/message-editor";
import { captureSessionScope } from "@/lib/session-scope";
import type { AppLanguage } from "@/lib/i18n";
import { useTranslation } from "react-i18next";
import type { messagingTranslations } from "@/locales/messaging";

const maxFileBytes = 5 * 1024 * 1024;
const maxTotalBytes = 20 * 1024 * 1024;
const maxFiles = 10;
export const inlineTypes = "image/jpeg,image/png";
export const attachmentTypes = `${inlineTypes},application/pdf`;

export function useMessageDraftFiles(userId: string, language: AppLanguage, editor: RefObject<MessageEditorHandle | null>) {
  const { t } = useTranslation("messaging", { lng: language });
  const [attachments, setAttachments] = useState<MessageFile[]>([]);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [images, setImages] = useState(new Map<string, MessageFile>());
  const localUrls = useRef(new Set<string>());
  const mounted = useRef(false);
  const uploadInFlight = useRef(false);
  const uploadController = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<keyof typeof messagingTranslations.en | null>(null);
  const [failedFile, setFailedFile] = useState<{ file: File; kind: MessageFileKind } | null>(null);
  const activeImages = [...new Set(imageUrls)].flatMap(url => {
    const file = images.get(url);
    return file ? [{ url, file }] : [];
  });

  useEffect(() => {
    mounted.current = true;
    const urls = localUrls.current;
    return () => {
      mounted.current = false;
      uploadController.current?.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  async function addFile(file: File, kind: MessageFileKind, editorWillInsert = false): Promise<string | undefined> {
    if (uploadInFlight.current) return;
    setFileError(null);
    setFailedFile(null);
    const types = (kind === "inline" ? inlineTypes : attachmentTypes).split(",");
    if (!types.includes(file.type) || file.size === 0) {
      setFailedFile({ file, kind });
      setFileError(kind === "inline" ? "imageTypeRequired" : "attachmentTypeRequired");
      return;
    }
    const currentFiles = [...attachments, ...activeImages.map(({ file }) => file)];
    if (file.size > maxFileBytes) {
      setFailedFile({ file, kind });
      setFileError("fileSizeLimit");
      return;
    }
    if (currentFiles.length >= maxFiles || currentFiles.reduce((sum, item) => sum + item.size_bytes, file.size) > maxTotalBytes) {
      setFailedFile({ file, kind });
      setFileError("totalFileLimit");
      return;
    }
    uploadInFlight.current = true; setUploading(true);
    const controller = new AbortController();
    uploadController.current = controller;
    const scope = captureSessionScope();
    try {
      const uploaded = await uploadMessageFile(userId, file, kind, controller.signal);
      if (!mounted.current || !scope.isCurrent() || controller.signal.aborted) return;
      if (kind === "attachment") {
        setAttachments(current => [...current, uploaded]);
      } else {
        if (!uploaded.cid) throw new Error("Image reference unavailable");
        const url = URL.createObjectURL(file);
        if (!editorWillInsert && !editor.current?.insertImage(url, uploaded.file_name)) {
          URL.revokeObjectURL(url);
          throw new Error("Could not insert image");
        }
        localUrls.current.add(url);
        setImages(current => new Map(current).set(url, uploaded));
        return url;
      }
    } catch (caught) {
      if (!mounted.current || !scope.isCurrent() || controller.signal.aborted) return;
      setFailedFile({ file, kind });
      const status = caught instanceof Error ? caught.message : "";
      setFileError(status === "http-413" ? "serverFileSizeLimit"
        : status === "http-415" || status === "http-422"
          ? "fileValidationFailed"
          : "fileUploadFailed");
    } finally {
      uploadInFlight.current = false;
      uploadController.current = null;
      if (mounted.current) setUploading(false);
    }
  }

  function reset() {
    for (const [url, file] of images) {
      if (!imageUrls.includes(url)) discard(file.id);
    }
    localUrls.current.forEach(url => URL.revokeObjectURL(url));
    localUrls.current.clear();
    setAttachments([]); setImages(new Map()); setImageUrls([]); setFileError(null); setFailedFile(null);
  }

  const cidByUrl = new Map([...images].flatMap(([url, file]) => file.cid ? [[url, file.cid]] : []));
  function discard(id: number) {
    void deleteMessageDraftFile(userId, id).catch(() => {
      if (mounted.current) setFileError("discardedFileCleanupFailed");
    });
  }
  return {
    activeImages, attachments, uploading, fileError: fileError ? t(fileError) : "", failedFile, cidByUrl, setImageUrls, addFile, reset,
    isUploading: () => uploadInFlight.current,
    cancelUpload: () => uploadController.current?.abort(),
    clearFailure: () => { setFailedFile(null); setFileError(null); },
    removeAttachment: (id: number) => { setAttachments(current => current.filter(item => item.id !== id)); discard(id); },
    removeImage: (url: string) => { editor.current?.removeImage(url); },
  };
}
