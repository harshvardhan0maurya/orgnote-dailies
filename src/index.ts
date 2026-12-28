import {
  DefaultCommands,
  getFileName,
  join,
  parseBufferUri,
  type Command,
  type Extension,
  type OrgNoteApi,
} from 'orgnote-api';
import { metadata, object, optional, pipe, string } from 'valibot';
import {
  createDailyNoteContent,
  DAILY_NOTES_DEFAULT_DIR,
  dailyNoteDateFromFileName,
  dailyNotePath,
  ensureDailyNotesDir,
  findAdjacentDailyNoteDate,
  isValidIsoDate,
  listDailyNoteDates,
  shiftIsoDate,
  todayIsoDate,
} from './daily-note-paths';
import { manifest } from './manifest';

const OPEN_TODAY_COMMAND = 'daily-notes.open-today';
const OPEN_YESTERDAY_COMMAND = 'daily-notes.open-yesterday';
const OPEN_TOMORROW_COMMAND = 'daily-notes.open-tomorrow';
const OPEN_FOR_DATE_COMMAND = 'daily-notes.open-for-date';
const OPEN_PREVIOUS_COMMAND = 'daily-notes.open-previous';
const OPEN_NEXT_COMMAND = 'daily-notes.open-next';
const DAILY_NOTES_GROUP = 'daily-notes';
const DATE_INPUT_PLACEHOLDER = 'Date (YYYY-MM-DD)';

const settingsSchema = object({
  directory: pipe(
    optional(string()),
    metadata({ directoryPicker: true, defaultValue: DAILY_NOTES_DEFAULT_DIR }),
  ),
});

const defaultSettings: Record<string, unknown> = {
  directory: DAILY_NOTES_DEFAULT_DIR,
};

const resolveDirectory = (api: OrgNoteApi): string => {
  const rawConfig = api.core.useExtensions().getExtensionConfig(manifest.name).value;
  return (rawConfig.directory as string | undefined) || DAILY_NOTES_DEFAULT_DIR;
};

const getFileDirPath = (filePath: string): string => {
  const path = filePath.split('/').slice(0, -1).join('/');
  return path || '/';
};

const getActiveFilePath = (api: OrgNoteApi): string | undefined => {
  const fallbackPath = api.core.useEditor().activeContext?.filePath;
  const routeUri = api.core.usePane().activeBufferUri;
  if (!routeUri) return fallbackPath;

  const parsedUri = parseBufferUri(routeUri);
  return parsedUri.scheme === 'file' ? parsedUri.path : fallbackPath;
};

const openCreatedPath = async (api: OrgNoteApi, path: string): Promise<void> => {
  const fm = api.core.useFileManager();
  fm.path = getFileDirPath(path);
  await api.core.useCommands().execute(DefaultCommands.OPEN_NOTE, { path });
};

const openDailyNote = async (api: OrgNoteApi, isoDate: string): Promise<void> => {
  const directory = resolveDirectory(api);
  const dirReady = await ensureDailyNotesDir(api, directory);
  if (!dirReady) {
    api.core.useNotifications().notify({
      message: 'Daily notes directory cannot be created',
      level: 'danger',
    });
    return;
  }

  const path = dailyNotePath(directory, isoDate);
  const fs = api.core.useFileSystem();
  const existing = await fs.fileInfo(path);
  if (!existing) {
    await fs.writeFile(path, createDailyNoteContent(isoDate));
  }
  await openCreatedPath(api, path);
};

const validateDateInput = (value: string): { valid: true } | { valid: false; message: string } =>
  isValidIsoDate(value.trim())
    ? { valid: true }
    : { valid: false, message: 'Enter a date as YYYY-MM-DD' };

const pickDailyNoteDate = async (api: OrgNoteApi): Promise<string | undefined> => {
  const value = await api.core.useCompletion().open<unknown, string>({
    type: 'input',
    placeholder: DATE_INPUT_PLACEHOLDER,
    searchText: todayIsoDate(),
    validateInput: validateDateInput,
  });
  return value?.trim() || undefined;
};

const openDailyNoteForPickedDate = async (api: OrgNoteApi): Promise<void> => {
  const isoDate = await pickDailyNoteDate(api);
  if (!isoDate) return;
  await openDailyNote(api, isoDate);
};

const resolveActiveDailyNoteDate = (api: OrgNoteApi, directory: string): string | undefined => {
  const activePath = getActiveFilePath(api);
  if (!activePath || getFileDirPath(activePath) !== join(directory)) return undefined;
  return dailyNoteDateFromFileName(getFileName(activePath));
};

const notifyNoAdjacentNote = (api: OrgNoteApi, direction: 1 | -1): void => {
  api.core.useNotifications().notify({
    message: direction === 1 ? 'No later daily note found' : 'No earlier daily note found',
    level: 'info',
  });
};

const openAdjacentDailyNote = async (api: OrgNoteApi, direction: 1 | -1): Promise<void> => {
  const directory = resolveDirectory(api);
  const dates = await listDailyNoteDates(api, directory);
  const pivotDate = resolveActiveDailyNoteDate(api, directory) ?? todayIsoDate();
  const targetDate = findAdjacentDailyNoteDate(dates, pivotDate, direction);
  if (!targetDate) {
    notifyNoAdjacentNote(api, direction);
    return;
  }

  await openDailyNote(api, targetDate);
};

const DAILY_NOTE_COMMANDS: Command[] = [
  {
    command: OPEN_TODAY_COMMAND,
    title: "Open today's note",
    group: DAILY_NOTES_GROUP,
    icon: 'sym_o_today',
    interactive: true,
    handler: (api) => openDailyNote(api, todayIsoDate()),
  },
  {
    command: OPEN_YESTERDAY_COMMAND,
    title: "Open yesterday's note",
    group: DAILY_NOTES_GROUP,
    icon: 'sym_o_chevron_left',
    interactive: true,
    handler: (api) => openDailyNote(api, shiftIsoDate(todayIsoDate(), -1)),
  },
  {
    command: OPEN_TOMORROW_COMMAND,
    title: "Open tomorrow's note",
    group: DAILY_NOTES_GROUP,
    icon: 'sym_o_chevron_right',
    interactive: true,
    handler: (api) => openDailyNote(api, shiftIsoDate(todayIsoDate(), 1)),
  },
  {
    command: OPEN_FOR_DATE_COMMAND,
    title: 'Open daily note for date',
    group: DAILY_NOTES_GROUP,
    icon: 'sym_o_calendar_month',
    interactive: true,
    handler: openDailyNoteForPickedDate,
  },
  {
    command: OPEN_PREVIOUS_COMMAND,
    title: 'Open previous daily note',
    group: DAILY_NOTES_GROUP,
    icon: 'sym_o_skip_previous',
    interactive: true,
    handler: (api) => openAdjacentDailyNote(api, -1),
  },
  {
    command: OPEN_NEXT_COMMAND,
    title: 'Open next daily note',
    group: DAILY_NOTES_GROUP,
    icon: 'sym_o_skip_next',
    interactive: true,
    handler: (api) => openAdjacentDailyNote(api, 1),
  },
];

let registeredCommands: Command[] = [];

const unregisterCommands = (api: OrgNoteApi): void => {
  if (!registeredCommands.length) return;
  api.core.useCommands().remove(...registeredCommands);
  registeredCommands = [];
};

const dailyNotesExtension: Extension = {
  settingsSchema,
  defaultSettings,
  onMounted: async (api) => {
    unregisterCommands(api);
    registeredCommands = DAILY_NOTE_COMMANDS;
    api.core.useCommands().add(...registeredCommands);
  },

  onUnmounted: async (api) => {
    unregisterCommands(api);
  },
};

export { manifest };
export default dailyNotesExtension;
