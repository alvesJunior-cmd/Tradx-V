import { ImageResponse } from "next/og";

// Imagem que aparece ao partilhar o link (WhatsApp, X, LinkedIn…): preto e prata, como a marca.
export const alt = "TRADX VAELOR — Diário de trading com IA";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(circle at 50% 30%, #262626 0%, #0a0a0a 55%, #000 100%)",
          color: "#E5E5E5",
        }}
      >
        {/* T em faixas, inspirado no logótipo */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ width: 200, height: 14, borderRadius: 4, background: i === 1 ? "#A3A3A3" : "#E5E5E5" }} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ width: 14, height: 110, borderRadius: 4, background: i === 1 ? "#A3A3A3" : "#E5E5E5" }} />
            ))}
          </div>
        </div>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: 36, paddingLeft: 36 }}>TRADX</div>
        <div style={{ fontSize: 36, color: "#A3A3A3", marginTop: 20 }}>Diário de trading com IA · Vaelor Score · Prop firms</div>
      </div>
    ),
    size,
  );
}
