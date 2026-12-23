// บรรทัดแสดงระยะเวลาสะสมแต้มและนับถอยหลัง (ใช้ทั้งหน้าลูกค้าและหน้าแอดมิน)
import type { CrmCampaign } from '@/lib/crm';
import { thaiDate } from '@/lib/thaiDate';

export default function CampaignLine({ c }: { c?: CrmCampaign }) {
  if (!c) return null;
  const range = `${thaiDate(c.start)} – ${thaiDate(c.end)}`;
  let note = `เหลืออีก ${c.daysLeft} วัน`;
  let color = '#4a18c4';
  if (!c.started) { note = `เริ่มสะสมวันที่ ${thaiDate(c.start)}`; color = '#5d6b6a'; }
  else if (c.daysLeft < 0) { note = 'หมดเวลาสะสมแต้มแล้ว'; color = '#c0392b'; }
  else if (c.daysLeft === 0) { note = 'วันนี้เป็นวันสุดท้ายของการสะสมแต้ม'; color = '#c0392b'; }
  else if (c.daysLeft <= 30) color = '#c0392b';
  return (
    <div className="sm" style={{ marginTop: 8 }}>
      <div className="muted">ระยะเวลาสะสมแต้ม {range}</div>
      <b style={{ color }}>⏳ {note}</b>
    </div>
  );
}
