import type { Metadata } from 'next';
import { Suspense } from 'react';
import '@fontsource-variable/noto-sans-thai';
import './globals.css';
export const metadata: Metadata = {title:'FUTURE · ระบบบริหารโรงเรียน', description:'ระบบบริหารโรงเรียน FUTURE'};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="th"><body><Suspense fallback={<main>กำลังโหลด…</main>}>{children}</Suspense></body></html>;
}
