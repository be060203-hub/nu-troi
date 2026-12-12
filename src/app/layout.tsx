import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Nụ Trối — Study Hub Ôn Thi BSNT ĐHYK PNT 2026",
  description:
    "Không gian học nhóm chuẩn y khoa cho thành viên ôn thi Bác sĩ Nội trú ĐHYK Phạm Ngọc Thạch (Khối Ngoại & Khối Nội).",
};

const DARK_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem("nu-troi-theme");
    if (t === "light") {
      document.documentElement.classList.remove("dark");
    } else {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {
    document.documentElement.classList.add("dark");
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DARK_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body className="font-sans imchpmu-mesh">
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
