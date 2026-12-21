import { ImageResponse } from "next/og";

// Built once (also for the static build, deploy/make-build.ps1).
export const dynamic = "force-static";

export const alt = "SkillSphere — Adaptive Online Mock Tests for Classes 1–12, NEET, JEE & BITSAT";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Dynamic 1200×630 Open Graph preview image for Google Discover, WhatsApp, LinkedIn and X. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #101726 0%, #1C2541 55%, #27376B 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                background: "#3B5BDB",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 800,
                color: "#FFFFFF",
                marginRight: "16px",
              }}
            >
              S
            </div>
            <div style={{ fontSize: "30px", fontWeight: 800, letterSpacing: "-0.02em" }}>SkillSphere</div>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(255, 255, 255, 0.12)",
              border: "1px solid rgba(255, 255, 255, 0.22)",
              fontSize: "18px",
              fontWeight: 600,
              color: "#E2E8F0",
            }}
          >
            India’s Adaptive Test Portal
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: "960px" }}>
          <div style={{ fontSize: "62px", fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.03em" }}>
            Practice Smarter. Perform Better.
          </div>
          <div style={{ marginTop: "22px", fontSize: "27px", lineHeight: 1.4, color: "#CBD5E1" }}>
            Free adaptive mock tests for Class 1–12 (CBSE, ICSE & State Boards) and NEET, JEE Main, JEE Advanced, BITSAT & CUET.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,0.14)", paddingTop: "24px" }}>
          <div style={{ display: "flex", fontSize: "20px", fontWeight: 600, color: "#93C5FD" }}>
            61,000+ Questions  ·  Step-by-Step Solutions  ·  Topic-Wise Analytics
          </div>
          <div style={{ fontSize: "19px", fontWeight: 700, color: "#FCD34D" }}>5 Free Tests Included</div>
        </div>
      </div>
    ),
    size,
  );
}
