import './globals.css';
import Navbar from '@/components/Navbar';
import Provider from '@/components/Provider';

export const metadata = {
  title: 'CVInsight',
  description: 'AI-powered resume analysis with hybrid ATS scoring, vector RAG, and mock interviews',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning className="bg-gray-50">
        <Provider>
          <Navbar />
          <main>{children}</main>
        </Provider>
      </body>
    </html>
  );
}
