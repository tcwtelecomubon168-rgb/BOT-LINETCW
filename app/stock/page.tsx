import type { Metadata, Viewport } from "next";
import StockCheck from "./StockCheck";

export const metadata: Metadata = {
  title: "เช็กสต๊อกร้าน",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function Page() {
  return <StockCheck />;
}
