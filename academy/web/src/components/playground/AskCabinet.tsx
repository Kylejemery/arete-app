'use client';

import { openAppCabinet } from '@/lib/inApp';

const WEB_APP = 'https://app.pursuearete.com';

/**
 * Hand an exhibit's Cabinet question to a counselor. Inside the phone app the
 * app opens the chat itself (openAppCabinet); on the web it opens the web
 * app's Cabinet with the question asked. Same handoff as the quiz result.
 */
export default function AskCabinet({ question, counselor }: { question: string; counselor: string }) {
  const ask = () => {
    if (openAppCabinet(counselor, question)) return;
    const url = `${WEB_APP}/cabinet?q=${encodeURIComponent(question)}&counselor=${encodeURIComponent(counselor)}`;
    window.open(url, '_blank', 'noopener');
  };
  return (
    <button type="button" className="pg-ex-ask" onClick={ask}>
      Ask your Cabinet
    </button>
  );
}
