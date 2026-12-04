import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Be_Vietnam_Pro, Chakra_Petch } from "next/font/google";
import "./globals.css";
import { THEME_COLORS, themeInitScript } from "@/lib/theme";

const body = Be_Vietnam_Pro({
  variable: "--font-body",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

const display = Chakra_Petch({
  variable: "--font-heading",
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: { default: "SINNOFootball", template: "%s · SINNOFootball" },
  description: "Quản lý đội bóng CLB SINNO – SoICT Innovation Club",
  applicationName: "SINNOFootball",
  appleWebApp: { capable: true, title: "SINNO FC", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: THEME_COLORS.light,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full font-sans">
        {/* Áp chế độ sáng/tối trước khi hiển thị để tránh chớp màn hình */}
        <Script id="theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        {children}
      </body>
    </html>
  );
}
