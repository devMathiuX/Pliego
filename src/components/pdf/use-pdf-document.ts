"use client";

import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { openPdfJs } from "@/lib/pdf/pdfjs";

export type PdfDocumentState =
  | { status: "empty" }
  | { status: "loading" }
  | { status: "ready"; doc: PDFDocumentProxy }
  | { status: "error"; error: ErrorCode };

/** Opens a PDF with PDF.js for previews; the document is destroyed when the file changes. */
export function usePdfDocument(file: File | null): PdfDocumentState {
  const [state, setState] = useState<PdfDocumentState>({ status: "empty" });

  useEffect(() => {
    if (!file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the file is removed
      setState({ status: "empty" });
      return;
    }
    let active = true;
    let opened: PDFDocumentProxy | null = null;
    setState({ status: "loading" });
    openPdfJs(file)
      .then((doc) => {
        opened = doc;
        if (active) setState({ status: "ready", doc });
        else void doc.loadingTask.destroy();
      })
      .catch((error: unknown) => active && setState({ status: "error", error: toErrorCode(error) }));
    return () => {
      active = false;
      void opened?.loadingTask.destroy();
    };
  }, [file]);

  return state;
}
