import type { Metadata } from "next";
import { instance } from "@/lib/instance";

import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: instance.name,
  description: "Gestión de tareas, proyectos y paneles del equipo.",
  icons: {
    icon: [
      { url: "/sav3-clickup-amber.svg", type: "image/svg+xml", sizes: "any" },
      { url: "/sav3-clickup-amber-32.png", type: "image/png", sizes: "32x32" },
    ],
    shortcut: "/sav3-clickup-amber.svg",
    apple: "/sav3-clickup-amber-180.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('cu-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
      </head>
      <body className="h-full antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
