// Kinds of work for the leaderboard. Each groups one or more job types;
// "Overall" counts everything.
export const WORK: { id: string; label: string; types: string[] }[] = [
  { id: 'roofing', label: 'Roofing', types: ['Roof replacement', 'Roof repair', 'Flat / rubber roof'] },
  { id: 'siding', label: 'Siding', types: ['Siding'] },
  { id: 'lighting', label: 'Permanent lighting', types: ['Permanent lighting'] },
  { id: 'gutters', label: 'Gutters', types: ['Gutters'] },
  { id: 'windows', label: 'Windows', types: ['Windows'] },
]
export const ALWAYS_SHOWN = ['roofing', 'siding', 'lighting']
