import { jetbrains } from '@/fonts/jetbrains-mono';
import { cormorant } from '@/fonts/cormorant';

// Share pages for single Observatory pieces. Same house type as the Library
// so a shared tension or dream reads as the thing itself, not a stub.

export default function ObservatoryShareLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${cormorant.variable} ${jetbrains.variable}`}
      style={{ minHeight: '100vh', background: '#0a1020' }}
    >
      {children}
    </div>
  );
}
