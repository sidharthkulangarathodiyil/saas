import type { Metadata } from 'next';
import { Poppins } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-poppins', display: 'swap' });

export const metadata: Metadata = { title: 'Keyline', description: 'Home value reports for REALTORS® and their clients.' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={poppins.variable}>
      <body>
        {children}
        <Toaster position="bottom-center" toastOptions={{ className: 'font-sans rounded-md' }} />
      </body>
    </html>
  );
}
