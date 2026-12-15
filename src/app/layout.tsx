import type { Metadata } from "next";
import "./globals.css";
import Shell from "@/components/Shell";
import ShopProfileProvider from "@/components/ShopProfileProvider";

export const metadata: Metadata = {
  // The title carries the shop's name, so ShopProfileProvider renders it.
  description: "Retail ERP & POS",
};

// Applies the saved theme before first paint so there's no light-mode flash.
const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.dataset.theme="dark";}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ShopProfileProvider>
          <Shell>{children}</Shell>
        </ShopProfileProvider>
      </body>
    </html>
  );
}
