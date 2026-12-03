"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Download, ImagePlus, X } from "lucide-react";
import { Choice, Field, RangeField } from "@/components/image-tool/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadBlob } from "@/lib/download";
import { readImageBytes } from "@/lib/image/client";
import { ALL_IMAGES_ACCEPT } from "@/lib/image/formats";
import { shapeOf, usePref } from "@/lib/use-pref";
import {
  contactPayload,
  contrastRatio,
  urlPayload,
  wifiPayload,
  type ContactData,
  type QrKind,
  type WifiData,
} from "./payload";

interface Style {
  kind: QrKind;
  foreground: string;
  background: string;
  size: number;
  margin: number;
}
const DEFAULT_STYLE: Style = { kind: "url", foreground: "#1c1917", background: "#ffffff", size: 1024, margin: 2 };

/** Logo covers at most this fraction of the QR width; error correction "H" tolerates ~30 % damage. */
const LOGO_SCALE = 0.22;

type QrModule = typeof import("qrcode");

export default function QrGeneratorTool() {
  const t = useTranslations("qr");
  const [style, setStyle] = usePref("qr:style", DEFAULT_STYLE, shapeOf(DEFAULT_STYLE));
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [wifi, setWifi] = useState<WifiData>({ ssid: "", password: "", security: "WPA", hidden: false });
  const [contact, setContact] = useState<ContactData>({ name: "", phone: "", email: "", organization: "", url: "" });
  const [logo, setLogo] = useState<{ name: string; dataUrl: string } | null>(null);
  const [qr, setQr] = useState<QrModule | null>(null);
  const [tooLong, setTooLong] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    void import("qrcode").then(setQr);
  }, []);

  const payload = useMemo(() => {
    switch (style.kind) {
      case "url":
        return urlPayload(url);
      case "text":
        return text;
      case "wifi":
        return wifi.ssid.trim() ? wifiPayload(wifi) : "";
      case "contact":
        return Object.values(contact).some((v) => v.trim()) ? contactPayload(contact) : "";
    }
  }, [style.kind, url, text, wifi, contact]);

  const lowContrast = contrastRatio(style.foreground, style.background) < 3;
  const options = {
    errorCorrectionLevel: logo ? ("H" as const) : ("M" as const),
    margin: style.margin,
    color: { dark: style.foreground, light: style.background },
  };

  // Live preview.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!qr || !canvas || !payload) return;
    qr.toCanvas(canvas, payload, { ...options, width: 320 })
      .then(() => {
        setTooLong(false);
        if (logo) return drawLogo(canvas, logo.dataUrl, style.background);
      })
      .catch(() => setTooLong(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options is derived from the listed values
  }, [qr, payload, style.foreground, style.background, style.margin, logo]);

  async function downloadPng() {
    if (!qr || !payload) return;
    const canvas = document.createElement("canvas");
    await qr.toCanvas(canvas, payload, { ...options, width: style.size });
    if (logo) await drawLogo(canvas, logo.dataUrl, style.background);
    canvas.toBlob((blob) => blob && downloadBlob(blob, "qr.png"), "image/png");
  }

  async function downloadSvg() {
    if (!qr || !payload) return;
    let svg = await qr.toString(payload, { ...options, type: "svg", width: style.size });
    if (logo) svg = embedLogoInSvg(svg, logo.dataUrl, style.background);
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), "qr.svg");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section aria-label={t("content")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
        <Choice<QrKind>
          label={t("kind")}
          value={style.kind}
          onChange={(kind) => setStyle({ kind })}
          options={(["url", "text", "wifi", "contact"] as const).map((value) => ({ value, label: t(`kinds.${value}`) }))}
        />
        {style.kind === "url" && (
          <TextField label={t("url")} value={url} onChange={setUrl} type="url" placeholder="https://" />
        )}
        {style.kind === "text" && (
          <label className="block space-y-2">
            <span className="text-sm font-medium">{t("text")}</span>
            <textarea
              value={text}
              rows={4}
              maxLength={1500}
              onChange={(event) => setText(event.target.value)}
              className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base md:text-sm"
            />
          </label>
        )}
        {style.kind === "wifi" && (
          <div className="space-y-4">
            <TextField label={t("ssid")} value={wifi.ssid} onChange={(ssid) => setWifi({ ...wifi, ssid })} />
            <Choice<WifiData["security"]>
              label={t("security")}
              value={wifi.security}
              onChange={(security) => setWifi({ ...wifi, security })}
              options={[
                { value: "WPA", label: "WPA/WPA2/WPA3" },
                { value: "WEP", label: "WEP" },
                { value: "nopass", label: t("noPassword") },
              ]}
            />
            {wifi.security !== "nopass" && (
              <TextField label={t("password")} value={wifi.password} onChange={(password) => setWifi({ ...wifi, password })} />
            )}
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={wifi.hidden}
                onChange={(event) => setWifi({ ...wifi, hidden: event.target.checked })}
                className="size-5 accent-[var(--primary)]"
              />
              {t("hidden")}
            </label>
          </div>
        )}
        {style.kind === "contact" && (
          <div className="grid gap-4 sm:grid-cols-2">
            {(["name", "phone", "email", "organization", "url"] as const).map((key) => (
              <TextField
                key={key}
                label={t(`contact.${key}`)}
                value={contact[key]}
                type={key === "email" ? "email" : key === "phone" ? "tel" : key === "url" ? "url" : "text"}
                onChange={(value) => setContact({ ...contact, [key]: value })}
              />
            ))}
          </div>
        )}

        <div className="grid gap-5 border-t pt-5 sm:grid-cols-2">
          <ColorField label={t("foreground")} value={style.foreground} onChange={(foreground) => setStyle({ foreground })} />
          <ColorField label={t("background")} value={style.background} onChange={(background) => setStyle({ background })} />
          <RangeField label={t("size")} value={style.size} min={256} max={2048} step={64} display={`${style.size} px`} onChange={(size) => setStyle({ size })} />
          <RangeField label={t("margin")} value={style.margin} min={0} max={8} onChange={(margin) => setStyle({ margin })} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" asChild>
            <label className="cursor-pointer">
              <ImagePlus aria-hidden="true" />
              {logo ? t("changeLogo") : t("addLogo")}
              <input
                type="file"
                accept={ALL_IMAGES_ACCEPT}
                className="hidden"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  const bytes = await readImageBytes(file);
                  setLogo({ name: file.name, dataUrl: await toDataUrl(new Blob([bytes])) });
                }}
              />
            </label>
          </Button>
          {logo && (
            <Button variant="ghost" onClick={() => setLogo(null)}>
              <X aria-hidden="true" />
              {t("removeLogo")}
            </Button>
          )}
        </div>
        {lowContrast && (
          <p className="flex items-center gap-2 text-sm text-warning-text" role="status">
            <AlertTriangle className="size-4" aria-hidden="true" />
            {t("lowContrast")}
          </p>
        )}
      </section>

      <section aria-label={t("preview")} className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="flex aspect-square items-center justify-center rounded-xl border bg-surface p-4">
          {payload && !tooLong ? (
            <canvas ref={canvasRef} className="h-auto w-full max-w-80" role="img" aria-label={t("previewLabel")} />
          ) : (
            <p className="text-center text-sm text-muted-foreground">{tooLong ? t("tooLong") : t("empty")}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={downloadPng} disabled={!payload || tooLong}>
            <Download aria-hidden="true" />
            PNG
          </Button>
          <Button variant="outline" onClick={downloadSvg} disabled={!payload || tooLong}>
            <Download aria-hidden="true" />
            SVG
          </Button>
        </div>
      </section>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <Input type={type} value={value} placeholder={placeholder} maxLength={500} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = label.replace(/\s+/g, "-").toLowerCase();
  return (
    <Field label={label} id={`qr-${id}`}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-labelledby={`qr-${id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-16 cursor-pointer rounded-lg border bg-surface p-1"
        />
        <span className="font-mono text-sm text-muted-foreground">{value.toUpperCase()}</span>
      </div>
    </Field>
  );
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Draws the logo centered on a padded square of the background color. */
async function drawLogo(canvas: HTMLCanvasElement, dataUrl: string, background: string) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const context = canvas.getContext("2d");
  if (!context) return;
  const box = canvas.width * LOGO_SCALE;
  const pad = box * 0.12;
  const scale = Math.min((box - pad * 2) / img.width, (box - pad * 2) / img.height);
  const x = (canvas.width - box) / 2;
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(x, x, box, box, box * 0.18);
  context.fill();
  context.drawImage(img, (canvas.width - img.width * scale) / 2, (canvas.height - img.height * scale) / 2, img.width * scale, img.height * scale);
}

/** Adds the logo to the SVG produced by `qrcode`, using its viewBox units. */
function embedLogoInSvg(svg: string, dataUrl: string, background: string): string {
  const viewBox = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  const size = Number(viewBox?.[1] ?? 0);
  if (!size) return svg;
  const box = size * LOGO_SCALE;
  const at = (size - box) / 2;
  const pad = box * 0.12;
  const overlay =
    `<rect x="${at}" y="${at}" width="${box}" height="${box}" rx="${box * 0.18}" fill="${background}"/>` +
    `<image href="${dataUrl}" x="${at + pad}" y="${at + pad}" width="${box - pad * 2}" height="${box - pad * 2}" preserveAspectRatio="xMidYMid meet"/>`;
  return svg.replace("</svg>", `${overlay}</svg>`);
}
