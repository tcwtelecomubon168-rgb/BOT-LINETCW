// ภาพวิวอ่าวฮาลองจางๆ ริมขวาของบัตรระดับ Gold (วาดด้วย SVG ไม่ใช้ไฟล์ภาพ)
export default function HalongPano() {
  return (
    <svg className="pano" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <g fill="#fff" stroke="#fff">
        <circle cx="300" cy="34" r="16" stroke="none" />
        <path stroke="none" d="M150 92C156 60 166 44 176 42C186 46 192 66 198 92Z" />
        <path stroke="none" d="M190 92C198 66 212 50 226 54C238 60 244 76 248 92Z" />
        <path stroke="none" d="M240 92C248 58 262 34 278 38C294 44 300 70 306 92Z" />
        <path stroke="none" d="M300 92C306 74 322 64 338 68C350 74 354 84 358 92Z" />
        <path stroke="none" d="M340 92C346 80 360 72 374 76C384 80 388 86 392 92Z" />
        <rect x="140" y="92" width="260" height="30" stroke="none" opacity=".28" />
        <path fill="none" strokeWidth="2.4" strokeLinecap="round" d="M150 100q8-5 16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0M170 110q8-5 16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0" />
        <path stroke="none" d="M236 98L276 98L268 108L244 108Z" />
        <path stroke="none" d="M256 96L256 70L272 94Z" />
        <path fill="none" strokeWidth="2" d="M256 98L256 66" />
      </g>
    </svg>
  );
}

// ภาพกำแพงเมืองจีนจางๆ ริมขวาของบัตรระดับ Platinum
function ChinaPano() {
  return (
    <svg className="pano" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <g fill="#fff" stroke="#fff">
        <circle cx="318" cy="30" r="15" stroke="none" />
        <path stroke="none" opacity=".45" d="M110 120L110 84C140 66 168 70 196 56C226 40 252 50 282 34C320 18 356 34 400 22L400 120Z" />
        <path stroke="none" d="M140 120L140 104L172 82L204 88L240 60L272 66L310 44L350 56L400 40L400 120Z" />
        <path fill="none" strokeWidth="3.4" strokeLinejoin="round" d="M140 104L172 82L204 88L240 60L272 66L310 44L350 56L400 40" />
        <g stroke="none">
          <rect x="165" y="70" width="14" height="12" /><rect x="233" y="48" width="14" height="12" /><rect x="303" y="32" width="14" height="12" /><rect x="343" y="44" width="14" height="12" />
          <path d="M163 70h18l-2-4h-14zM231 48h18l-2-4h-14zM301 32h18l-2-4h-14zM341 44h18l-2-4h-14z" />
        </g>
        <path fill="none" strokeWidth="1.6" strokeLinecap="round" opacity=".7" d="M150 24q10-6 20 0t20 0M214 14q8-5 16 0t16 0M96 52q8-5 16 0t16 0" />
      </g>
    </svg>
  );
}

// เลือกภาพตามระดับ: Gold = อ่าวฮาลอง · Platinum = กำแพงเมืองจีน
export function TierPano({ tier }: { tier: string }) {
  const t = tier.toLowerCase();
  if (t === "gold") return <HalongPano />;
  if (t === "platinum") return <ChinaPano />;
  return null;
}

export const PANO_CSS = `
  .card>*{position:relative;z-index:2}
  .card>.pano{position:absolute;left:0;right:0;bottom:0;width:100%;height:120px;z-index:1;opacity:.38;-webkit-mask-image:linear-gradient(90deg,transparent 15%,#000 75%);mask-image:linear-gradient(90deg,transparent 15%,#000 75%);pointer-events:none}
`;
