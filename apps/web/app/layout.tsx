import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = { title: 'Keyline', description: 'Home value reports for REALTORS® and their clients.' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={inter.variable}>
      <body>
        {children}
        <Toaster position="bottom-center" toastOptions={{ className: 'font-sans rounded-md' }} />
      </body>
    </html>
  );
}
