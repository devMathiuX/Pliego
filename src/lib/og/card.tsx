import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

const fontDir = join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans");

/** The 1200×630 social card shared by the home page, tools and info pages (rendered at build time). */
export async function ogCard({ title, subtitle, badge }: { title: string; subtitle: string; badge: string }) {
  const [regular, bold] = await Promise.all([
    readFile(join(fontDir, "Geist-Regular.ttf")),
    readFile(join(fontDir, "Geist-Bold.ttf")),
  ]);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#FAFAF9",
          color: "#0C0A09",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <path d="M9 3h10l8 8v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="#10B981" />
            <path d="M19 3v6a2 2 0 0 0 2 2h6Z" fill="#059669" />
            <path d="M12 17h10M12 21.5h7" stroke="#0C0A09" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span style={{ fontSize: 44, fontWeight: 700 }}>Pliego</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <span style={{ fontSize: title.length > 40 ? 64 : 80, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>{title}</span>
          <span style={{ fontSize: 34, color: "#57534E", lineHeight: 1.3 }}>{subtitle}</span>
        </div>
        <div style={{ display: "flex" }}>
          <span
            style={{
              display: "flex",
              fontSize: 28,
              color: "#047857",
              border: "2px solid #A7F3D0",
              borderRadius: 999,
              padding: "10px 24px",
            }}
          >
            {badge}
          </span>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
