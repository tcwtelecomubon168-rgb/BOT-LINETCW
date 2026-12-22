// คำสั่งสมาชิกในแชท LINE — เรียกจาก webhook ก่อนตรรกะเดิมของบอท
//
//   if (event.type === 'message' && event.message.type === 'text') {
//     if (await handleCrmText(event.message.text, event.source.userId, event.replyToken)) return;
//     ... ตรรกะถามราคา/สต๊อกเดิม ...
//   }
//
// ENV: LINE_CHANNEL_ACCESS_TOKEN (ตัวเดียวกับที่บอทใช้อยู่), NEXT_PUBLIC_LIFF_ID

import { getMember, type CrmMember } from './crm';

const KEYWORDS = /^(เช็คแต้ม|เช็กแต้ม|เช็คคะแนน|เช็กคะแนน|แต้ม|คะแนน|แต้มสะสม|บัตรสมาชิก|สมาชิก|สมัครสมาชิก|ลงทะเบียน|ลงทะเบียนสมาชิก)$/;

const TIER_COLOR: Record<string, string> = { Silver: '#6f7789', Gold: '#b8860b', Platinum: '#671cff' };

const n = (v: number) => Number(v || 0).toLocaleString('th-TH');

function liffUrl() {
  const id = process.env.NEXT_PUBLIC_LIFF_ID;
  return id ? `https://liff.line.me/${id}` : '';
}

async function reply(replyToken: string, messages: unknown[]) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const res = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ replyToken, messages }),
  });
  if (!res.ok) console.error('LINE reply failed', res.status, await res.text());
}

// ของรางวัล: แลกได้แล้ว ✅ / ยังขาดอีกกี่แต้ม
function rewardLines(m: CrmMember) {
  if (!m.rewards?.length) return [];
  return [
    { type: 'separator', margin: 'md' },
    { type: 'text', text: 'ของรางวัล', size: 'xs', color: '#888888', margin: 'md' },
    ...m.rewards.map(r => ({
      type: 'box', layout: 'horizontal', margin: 'sm',
      contents: [
        { type: 'text', text: r.name, size: 'sm', color: '#14111f', flex: 3, wrap: true },
        { type: 'text', text: r.need === 0 ? '✅ แลกได้' : `อีก ${n(r.need)} แต้ม`, size: 'sm', align: 'end', flex: 2,
          color: r.need === 0 ? '#16a06a' : '#671cff', weight: 'bold' },
      ],
    })),
  ];
}

function memberFlex(m: CrmMember) {
  const color = TIER_COLOR[m.tier] || '#671cff';
  const url = liffUrl();
  const progress = m.nextTier
    ? Math.max(3, Math.min(100, Math.round(((m.nextTier.target - m.nextTier.need) / (m.nextTier.target || 1)) * 100)))
    : 100;
  return {
    type: 'flex',
    altText: `แต้มคงเหลือ ${n(m.points)} แต้ม (${m.tier})`,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box', layout: 'vertical', backgroundColor: color, paddingAll: '18px',
        contents: [
          { type: 'text', text: 'TCW MEMBER', color: '#ffffffaa', size: 'xs', weight: 'bold' },
          { type: 'text', text: m.tier.toUpperCase(), color: '#ffffff', size: 'xl', weight: 'bold' },
          { type: 'text', text: m.name, color: '#ffffff', size: 'sm', margin: 'md', wrap: true },
          { type: 'text', text: m.id, color: '#ffffffaa', size: 'xs' },
        ],
      },
      body: {
        type: 'box', layout: 'vertical', spacing: 'md', paddingAll: '18px',
        contents: [
          { type: 'text', text: 'แต้มคงเหลือ', size: 'xs', color: '#888888' },
          { type: 'text', text: `${n(m.points)} แต้ม`, size: '3xl', weight: 'bold', color: '#14111f' },
          {
            type: 'box', layout: 'vertical', backgroundColor: '#ece6fb', height: '6px', cornerRadius: '3px', margin: 'md',
            contents: [{ type: 'box', layout: 'vertical', backgroundColor: '#8448ff', height: '6px', width: `${progress}%`, contents: [] }],
          },
          {
            type: 'text', size: 'xs', color: '#666666', wrap: true,
            text: m.nextTier ? `สะสมอีก ${n(m.nextTier.need)} แต้ม ขึ้นระดับ ${m.nextTier.name}` : 'ระดับสูงสุดแล้ว 🎉',
          },
          ...rewardLines(m),
        ],
      },
      ...(url && {
        footer: {
          type: 'box', layout: 'vertical',
          contents: [{ type: 'button', style: 'primary', color: '#671cff', height: 'sm', action: { type: 'uri', label: 'ดูบัตรสมาชิก / ประวัติ', uri: url } }],
        },
      }),
    },
  };
}

function registerFlex() {
  const url = liffUrl();
  return {
    type: 'flex',
    altText: 'ลงทะเบียนสมาชิก TCW รับแต้มทุกการซื้อ',
    contents: {
      type: 'bubble', size: 'kilo',
      body: {
        type: 'box', layout: 'vertical', spacing: 'sm', paddingAll: '18px',
        contents: [
          { type: 'text', text: 'สมาชิก TCW', weight: 'bold', size: 'lg', color: '#4a18c4' },
          { type: 'text', text: 'สะสมแต้มจากยอดสั่งซื้อของร้าน แลกของรางวัลได้ที่หน้าร้าน', size: 'sm', color: '#555555', wrap: true },
          { type: 'text', text: 'กรอกชื่อร้าน ที่อยู่ และชื่อ-เบอร์โทรเจ้าของร้าน เจ้าหน้าที่จะผูกคลังให้ แล้วแต้มจะขึ้นให้อัตโนมัติค่ะ', size: 'xs', color: '#888888', wrap: true, margin: 'md' },
        ],
      },
      footer: {
        type: 'box', layout: 'vertical',
        contents: [{ type: 'button', style: 'primary', color: '#06c755', height: 'sm', action: { type: 'uri', label: 'ลงทะเบียนสมาชิก', uri: url || 'https://line.me' } }],
      },
    },
  };
}

/** คืนค่า true ถ้าเป็นคำสั่งสมาชิกและตอบไปแล้ว */
export async function handleCrmText(text: string, userId: string | undefined, replyToken: string): Promise<boolean> {
  const t = String(text || '').replace(/\s+/g, '').trim();
  if (!KEYWORDS.test(t) || !userId) return false;
  try {
    const m = await getMember(userId);
    await reply(replyToken, [m ? memberFlex(m) : registerFlex()]);
  } catch (e) {
    console.error('CRM handler error', e);
    await reply(replyToken, [{ type: 'text', text: 'ขออภัยค่ะ ระบบสมาชิกขัดข้องชั่วคราว ลองใหม่อีกครั้งนะคะ 🙏' }]);
  }
  return true;
}
