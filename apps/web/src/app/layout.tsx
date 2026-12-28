import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { PwaRegister } from '@/components/pwa/PwaRegister';
import './globals.css';

// Fuente hospedada en el repositorio para no depender de Google Fonts durante el build
const redHatDisplay = localFont({
  src: './fonts/RedHatDisplay-Variable.woff2',
  variable: '--font-red-hat',
  weight: '400 800',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#a3161a',
};

export const metadata: Metadata = {
  title: 'BECATRACK · CUC Universidad de la Costa',
  description:
    'SaaS de gestión de becarios en Next.js 15: CRM de becarios, horas sociales, dependencias, staff de eventos y tareas en semáforo.',
  appleWebApp: {
    capable: true,
    title: 'BecaTrack',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/logo-opcion-atlantico.png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/logo-opcion-atlantico.png',
    apple: '/icons/icon-192.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className={`${redHatDisplay.variable} font-sans antialiased`}>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
