import type { DiskFile, OrgNoteApi } from 'orgnote-api';
import { getFileName, join } from 'orgnote-api';

export const DAILY_NOTES_DEFAULT_DIR = '/journal';

const DAILY_NOTE_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.org$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const DAILY_NOTE_TITLE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const pad = (value: number): string => String(value).padStart(2, '0');

const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const todayIsoDate = (): string => toIsoDate(new Date());

const parseIsoDate = (isoDate: string): Date => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const isValidIsoDate = (value: string): boolean => {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
};

export const shiftIsoDate = (isoDate: string, days: number): string => {
  const date = parseIsoDate(isoDate);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
};

export const dailyNoteFileName = (isoDate: string): string => `${isoDate}.org`;

export const dailyNoteDateFromFileName = (fileName: string): string | undefined =>
  DAILY_NOTE_FILE_PATTERN.exec(fileName)?.[1];

export const dailyNotePath = (directory: string, isoDate: string): string =>
  join(directory, dailyNoteFileName(isoDate));

export const createDailyNoteContent = (isoDate: string): string => {
  const title = DAILY_NOTE_TITLE_FORMATTER.format(parseIsoDate(isoDate));
  return `:PROPERTIES:\n:ID: ${crypto.randomUUID()}\n:END:\n#+TITLE: ${title}\n`;
};

export const ensureDailyNotesDir = async (
  api: OrgNoteApi,
  directory: string,
): Promise<boolean> => {
  const fs = api.core.useFileSystem();
  const existing = await fs.fileInfo(directory);
  if (existing?.type === 'directory') return true;
  if (existing) return false;

  await fs.mkdir(directory);
  const created = await fs.fileInfo(directory);
  return created?.type === 'directory';
};

const isoDateFromDailyNoteFile = (file: DiskFile): string | undefined =>
  file.type === 'file' ? dailyNoteDateFromFileName(getFileName(file.path)) : undefined;

export const listDailyNoteDates = async (api: OrgNoteApi, directory: string): Promise<string[]> => {
  const files = await api.core.useFileSystem().readDir(directory);
  return files
    .map(isoDateFromDailyNoteFile)
    .filter((date): date is string => Boolean(date))
    .sort();
};

export const findAdjacentDailyNoteDate = (
  dates: string[],
  pivotDate: string,
  direction: 1 | -1,
): string | undefined =>
  direction === 1
    ? dates.find((date) => date > pivotDate)
    : [...dates].reverse().find((date) => date < pivotDate);
