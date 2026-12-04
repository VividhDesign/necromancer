import bookJson from '../data/book.json';

export interface BookEntry { name: string; kind: 'deprecated' | 'legacy'; with: string | null; guide: string }
export const BOOK: { version: number; entries: BookEntry[] } = bookJson as { version: number; entries: BookEntry[] };
const byName = new Map(BOOK.entries.map((e) => [e.name, e]));
export const bookEntry = (name: string): BookEntry | undefined => byName.get(name);
