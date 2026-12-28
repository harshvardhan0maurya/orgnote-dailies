import { expect, test } from 'bun:test';
import {
  createDailyNoteContent,
  DAILY_NOTES_DEFAULT_DIR,
  dailyNoteDateFromFileName,
  dailyNoteFileName,
  dailyNotePath,
  ensureDailyNotesDir,
  findAdjacentDailyNoteDate,
  isValidIsoDate,
  listDailyNoteDates,
  shiftIsoDate,
} from './daily-note-paths';

test('DAILY_NOTES_DEFAULT_DIR points to the journal directory', () => {
  expect(DAILY_NOTES_DEFAULT_DIR).toBe('/journal');
});

test('dailyNoteFileName appends the org extension to an iso date', () => {
  expect(dailyNoteFileName('2026-12-28')).toBe('2026-12-28.org');
});

test('dailyNotePath joins the directory with the dated file name', () => {
  expect(dailyNotePath('/journal', '2026-12-28')).toBe('/journal/2026-12-28.org');
});

test('isValidIsoDate accepts a real calendar date', () => {
  expect(isValidIsoDate('2026-12-28')).toBe(true);
});

test('isValidIsoDate rejects malformed or impossible dates', () => {
  expect(isValidIsoDate('2026-13-01')).toBe(false);
  expect(isValidIsoDate('2026-02-30')).toBe(false);
  expect(isValidIsoDate('not-a-date')).toBe(false);
});

test('shiftIsoDate moves forward by the given number of days', () => {
  expect(shiftIsoDate('2026-12-28', 1)).toBe('2026-12-29');
});

test('shiftIsoDate moves backward by the given number of days', () => {
  expect(shiftIsoDate('2026-12-28', -1)).toBe('2026-12-27');
});

test('createDailyNoteContent sets an id and a human readable title', () => {
  const content = createDailyNoteContent('2026-12-28');
  expect(content).toContain(':PROPERTIES:\n:ID: ');
  expect(content).toContain('#+TITLE: Monday, December 28, 2026\n');
});

test('dailyNoteDateFromFileName extracts the iso date from a daily note file name', () => {
  expect(dailyNoteDateFromFileName('2026-12-28.org')).toBe('2026-12-28');
});

test('dailyNoteDateFromFileName rejects file names that are not dated notes', () => {
  expect(dailyNoteDateFromFileName('notes.org')).toBeUndefined();
  expect(dailyNoteDateFromFileName('2026-12-28.org.gpg')).toBeUndefined();
});

test('ensureDailyNotesDir returns true when the directory already exists', async () => {
  const fileInfo = async () => ({ type: 'directory' as const });
  let mkdirCalled = false;
  const api = {
    core: { useFileSystem: () => ({ fileInfo, mkdir: async () => { mkdirCalled = true; } }) },
  } as never;

  const result = await ensureDailyNotesDir(api, '/journal');

  expect(result).toBe(true);
  expect(mkdirCalled).toBe(false);
});

test('ensureDailyNotesDir creates the directory when it is missing', async () => {
  let calls = 0;
  const fileInfo = async () => {
    calls += 1;
    return calls === 1 ? undefined : ({ type: 'directory' as const });
  };
  let mkdirPath: string | undefined;
  const api = {
    core: {
      useFileSystem: () => ({ fileInfo, mkdir: async (path: string) => { mkdirPath = path; } }),
    },
  } as never;

  const result = await ensureDailyNotesDir(api, '/journal');

  expect(result).toBe(true);
  expect(mkdirPath).toBe('/journal');
});

test('ensureDailyNotesDir returns false when the path is taken by a file', async () => {
  const fileInfo = async () => ({ type: 'file' as const });
  const api = {
    core: { useFileSystem: () => ({ fileInfo, mkdir: async () => {} }) },
  } as never;

  const result = await ensureDailyNotesDir(api, '/journal');

  expect(result).toBe(false);
});

test('listDailyNoteDates returns sorted dates for dated org files only', async () => {
  const readDir = async () => [
    { type: 'file', path: '/journal/2026-12-29.org' },
    { type: 'file', path: '/journal/2026-12-27.org' },
    { type: 'file', path: '/journal/notes.org' },
    { type: 'directory', path: '/journal/2026-12-30.org' },
  ];
  const api = {
    core: { useFileSystem: () => ({ readDir }) },
  } as never;

  const dates = await listDailyNoteDates(api, '/journal');

  expect(dates).toEqual(['2026-12-27', '2026-12-29']);
});

test('findAdjacentDailyNoteDate finds the closest later date', () => {
  const dates = ['2026-12-20', '2026-12-27', '2026-12-29'];
  expect(findAdjacentDailyNoteDate(dates, '2026-12-27', 1)).toBe('2026-12-29');
});

test('findAdjacentDailyNoteDate finds the closest earlier date', () => {
  const dates = ['2026-12-20', '2026-12-27', '2026-12-29'];
  expect(findAdjacentDailyNoteDate(dates, '2026-12-27', -1)).toBe('2026-12-20');
});

test('findAdjacentDailyNoteDate returns undefined past the edges', () => {
  const dates = ['2026-12-20', '2026-12-27'];
  expect(findAdjacentDailyNoteDate(dates, '2026-12-27', 1)).toBeUndefined();
  expect(findAdjacentDailyNoteDate(dates, '2026-12-20', -1)).toBeUndefined();
});
