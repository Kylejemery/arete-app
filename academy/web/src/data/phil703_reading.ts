// PHIL 703 — Required Reading (data seed)
// Transcribed from PHIL_701_704_Required_Reading.docx. Dec 11: notes on the Long
// chapters corrected against Long (2002) to say what each chapter covers.
// Not yet wired into any component — a data seed for the future PHIL 703 build.
// Keyed by session number (1–11).

export interface ReadingItem {
  source: string;
  passage: string;
  note: string;
}

export const PHIL703_READING: Record<number, ReadingItem[]> = {
  "1": [
    {
      "source": "Epictetus",
      "passage": "Discourses I.1–2 (complete)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Epictetus",
      "passage": "Encheiridion (complete — re-read from PHIL 701)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 1",
      "passage": "as assigned",
      "note": "Historical and biographical context."
    }
  ],
  "2": [
    {
      "source": "Epictetus",
      "passage": "Discourses I.4 (on progress); I.11 (on family affection)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 2",
      "passage": "as assigned",
      "note": "Long's Ch. 2 (The Discourses): Arrian's record, the scope and themes of the discourses, their three styles of teaching, and the theme of progress."
    }
  ],
  "3": [
    {
      "source": "Epictetus",
      "passage": "Discourses I.17–20 (on logic and life)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Epictetus",
      "passage": "Discourses I.28 (that we should not be angry with men)",
      "note": "With I.18, the intellectualism core — the foundation PHIL 706 develops in Year 2."
    },
    {
      "source": "Long, Epictetus Ch. 3",
      "passage": "as assigned",
      "note": "Long's Ch. 3 (The Socratic Paradigm): Socrates as Epictetus's model, the elenchus in his classroom, and the use and abuse of argument."
    }
  ],
  "4": [
    {
      "source": "Epictetus",
      "passage": "Discourses II.1–5 (on freedom and the good)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 4",
      "passage": "as assigned",
      "note": "Long's Ch. 4 (Philosophy and Pedagogy): what Epictetus asked of would-be Stoics, the three fields of study, and what his teaching aimed at. Long's 1.5 sets out freedom and the other unifying concepts."
    }
  ],
  "5": [
    {
      "source": "Epictetus",
      "passage": "Discourses II.8–10 (on character and roles)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 5",
      "passage": "as assigned",
      "note": "Long's Ch. 5 (Reading Epictetus): close readings of two whole discourses, 1.20 and 4.9. Long's 9.2 treats roles and professions, the theme of Discourses II.10."
    }
  ],
  "6": [
    {
      "source": "Epictetus",
      "passage": "Discourses II.14–18 (on learning philosophy, firmness, and training against habit)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 6",
      "passage": "as assigned",
      "note": "Long's Ch. 6 (Natures: Divine, Human, Animal): providence, kinship with God, and what sets rational beings apart. Long treats self-interest and society in 7.4."
    }
  ],
  "7": [
    {
      "source": "Epictetus",
      "passage": "Discourses III.1–5 (on the three fields of training and the good person's work)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 7",
      "passage": "as assigned",
      "note": "Long's Ch. 7 (From Theology to Ethics): living in agreement with nature and the theological basis of Epictetus's ethics. Long's Ch. 6 is the fuller account of providence."
    }
  ],
  "8": [
    {
      "source": "Epictetus",
      "passage": "Discourses III.22–24 (the Cynic and the philosopher)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 8",
      "passage": "as assigned",
      "note": "Long's Ch. 8 (Autonomy and Integrity): volition, the self, and freedom as integrity."
    }
  ],
  "9": [
    {
      "source": "Epictetus",
      "passage": "Discourses IV.1 (complete — on freedom; the longest discourse)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, PhWoL Ch. 5",
      "passage": "as assigned",
      "note": "Socrates as model for philosophical transformation. Best in PHIL 703 seminar."
    }
  ],
  "10": [
    {
      "source": "Epictetus",
      "passage": "Encheiridion (complete — read as a unified text, not passage by passage)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Epictetus",
      "passage": "Fragments (selected)",
      "note": "Primary text — required reading."
    },
    {
      "source": "Hadot, PhWoL Ch. 11",
      "passage": "as assigned",
      "note": "Argument vs. practice. Best in PHIL 703 with Epictetus's methodology."
    }
  ],
  "11": [
    {
      "source": "Student-selected passage from the Discourses (the one you most want to contest or defend)",
      "passage": "see text",
      "note": "Primary text — required reading."
    },
    {
      "source": "Long, Epictetus Ch. 9",
      "passage": "as assigned",
      "note": "Long's Ch. 9 (Appropriate Actions and Feelings): roles and professions, feelings and passions, and tolerance toward other people."
    },
    {
      "source": "Long, Epictetus Epilogue",
      "passage": "as assigned",
      "note": "Why Epictetus matters: his afterlife in Europe and America, and what we can make of him today."
    }
  ]
};
