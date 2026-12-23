// ภาพประกอบจางๆ ริมขวาของบัตร (วาดด้วย SVG ไม่ใช้ไฟล์ภาพ) · ตอนนี้ใช้เฉพาะบัตรระดับ Diamond
// ภาพยอดเขาน้ำแข็งกับประกายเพชรจางๆ ริมขวาของบัตรระดับ Diamond
function DiamondPano() {
  return (
    <svg className="pano" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <g fill="#fff" stroke="#fff">
        <path stroke="none" opacity=".5" d="M120 120L170 62L196 84L236 40L276 86L304 58L350 100L400 70L400 120Z" />
        <path stroke="none" d="M150 120L204 70L232 92L282 30L330 92L362 66L400 96L400 120Z" />
        <path stroke="none" opacity=".35" d="M282 30L262 66L282 58L300 72Z" />
        <path stroke="none" d="M330 18l5 12l12 5l-12 5l-5 12l-5-12l-12-5l12-5zM236 26l3 8l8 3l-8 3l-3 8l-3-8l-8-3l8-3zM370 44l2.5 6l6 2.5l-6 2.5l-2.5 6l-2.5-6l-6-2.5l6-2.5z" />
      </g>
    </svg>
  );
}

// เลือกภาพตามระดับ: เฉพาะ Diamond = ยอดเขาน้ำแข็ง (Silver/Gold/Platinum ไม่มีภาพ)
export function TierPano({ tier }: { tier: string }) {
  return tier.toLowerCase() === "diamond" ? <DiamondPano /> : null;
}

export const PANO_CSS = `
  .card>*{position:relative;z-index:2}
  .card>.pano{position:absolute;left:0;right:0;bottom:0;width:100%;height:120px;z-index:1;opacity:.38;-webkit-mask-image:linear-gradient(90deg,transparent 15%,#000 75%);mask-image:linear-gradient(90deg,transparent 15%,#000 75%);pointer-events:none}
`;
