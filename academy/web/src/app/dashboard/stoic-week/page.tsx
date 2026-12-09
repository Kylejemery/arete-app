'use client';

import StoicWeek from '@/components/stoic-week/StoicWeek';

// The member door to the Stoic life assessment: all 27 scenes, saved to
// stoic_week_results, with last time's scores beside the new ones and a 30
// day retake. Free standing (not in the layout's PREMIUM_ROUTES). The phone
// app opens this page through its signed-in Academy view.
export default function MemberStoicWeekPage() {
  return (
    <div className="max-w-2xl mx-auto py-6">
      <StoicWeek mode="member" />
    </div>
  );
}
