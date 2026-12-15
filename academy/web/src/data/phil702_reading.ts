// PHIL 702 — Required Reading (data seed)
// Transcribed from PHIL_701_704_Required_Reading.docx and shown on each session
// through curriculum.ts. Keyed by session number (1–11).
//
// Chapter numbers were checked on 2026-12-15 against the publishers' contents
// pages for The Inner Citadel (Harvard, 1998: ten chapters), Philosophy as a
// Way of Life (Blackwell, 1995) and Sellars, The Art of Living (2nd ed.), and
// corrected where the number did not match the topic in the note. Sessions 6
// and 7 pointed at Inner Citadel chapters that do not cover the topic (there is
// no chapter 11), so they now point at the matching essays in Philosophy as a
// Way of Life. Meditations ranges follow Long's chapter counts (V has 37
// chapters, VI has 59).

export interface ReadingItem {
  source: string;
  passage: string;
  note: string;
}

export const PHIL702_READING: Record<number, ReadingItem[]> = {
  "1": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations I.1–17 (complete — the acknowledgements)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations II (complete)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 1",
      "passage": "as assigned",
      "note": "Already assigned PHIL 701 Session 1."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 2",
      "passage": "as assigned",
      "note": "How to read Marcus — as practice not philosophy. PHIL 702 Session 1."
    },
    {
      "source": "Sellars, The Art of Living (2003)",
      "passage": "Ch. 7 — \"Exercises in the Meditations of Marcus Aurelius\"",
      "note": "The Meditations as the art of living put into daily practice. PHIL 702 Session 1."
    }
  ],
  "2": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations III (complete); IV.1–10",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 3",
      "passage": "as assigned",
      "note": "The three topoi as the skeleton of Marcusian practice."
    }
  ],
  "3": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations IV.11–51; V.1–8",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 7",
      "passage": "\"The Discipline of Desire, or Amor Fati\"",
      "note": "Extended Hadot treatment of the first discipline."
    }
  ],
  "4": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations V.9–37; VI.1–20",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 8",
      "passage": "\"The Discipline of Action, or Action in the Service of Mankind\"",
      "note": "Extended Hadot treatment of the second discipline."
    }
  ],
  "5": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations VI.21–59; VII.1–20",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 6",
      "passage": "as assigned",
      "note": "Extended Hadot treatment of the third discipline."
    }
  ],
  "6": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations VII.21–75; VIII.1–20",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, PhWoL Ch. 9",
      "passage": "\"The View from Above\"",
      "note": "The view from above and cosmic consciousness."
    }
  ],
  "7": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations VIII.21–61; IX (selected)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, PhWoL Ch. 3",
      "passage": "\"Spiritual Exercises\" (the part on learning to die)",
      "note": "Meditating on death as transformation of perception."
    }
  ],
  "8": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations X–XI (selected passages)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 7",
      "passage": "\"The Discipline of Desire, or Amor Fati\" (reread from Session 3)",
      "note": "Amor fati and concentration on the now as core Stoic exercise."
    },
    {
      "source": "Hadot, Inner Citadel Ch. 6",
      "passage": "\"The Inner Citadel, or the Discipline of Assent\" (reread from Session 5)",
      "note": "The hēgemonikon as the inviolable inner space."
    }
  ],
  "9": [
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations XI.18 (the ten heads against anger)",
      "note": "Primary text — required reading. Note which arguments depend on the claim that wrongdoers err unwillingly; PHIL 706 develops this in full."
    },
    {
      "source": "Marcus Aurelius",
      "passage": "Meditations XII (complete — the final book)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Sellars, Marcus Aurelius (2020)",
      "passage": "as assigned",
      "note": "Focused treatment of the Meditations as philosophical text. PHIL 702 companion spine."
    }
  ],
  "10": [
    {
      "source": "Selected passages across all 12 books — student's own selection of 5 most important passages",
      "passage": "see text",
      "note": "Primary text — required reading."
    },
    {
      "source": "Sellars, Marcus Aurelius (2020)",
      "passage": "as assigned",
      "note": "Focused treatment of the Meditations as philosophical text. PHIL 702 companion spine."
    }
  ],
  "11": [
    {
      "source": "Review: student-selected passages",
      "passage": "see text",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, PhWoL Ch. 6",
      "passage": "\"Marcus Aurelius\"",
      "note": "The Meditations as spiritual exercise. Essential for PHIL 702."
    },
    {
      "source": "Sellars, Marcus Aurelius (2020)",
      "passage": "as assigned",
      "note": "Focused treatment of the Meditations as philosophical text. PHIL 702 companion spine."
    }
  ]
};
