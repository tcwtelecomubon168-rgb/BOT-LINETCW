import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'แอดมิน ส่งสลิปค่าคอม', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
