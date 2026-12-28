import { afterEach, beforeEach, expect, test } from 'bun:test';
import { DefaultCommands, type Command, type OrgNoteApi } from 'orgnote-api';
import dailyNotesExtension from './index';

const pad = (value: number): string => String(value).padStart(2, '0');
const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
};

const today = toIsoDate(new Date());
const yesterday = addDays(today, -1);
const tomorrow = addDays(today, 1);

const calls: { add: Command[][]; remove: Command[][] } = { add: [], remove: [] };
const executeCalls: [string, unknown][] = [];
const notifyCalls: Record<string, unknown>[] = [];
const fsState = { files: new Map<string, { type: 'file' | 'directory' }>() };
let extensionConfig: Record<string, unknown> = {};
let focusDirPath = '/';
let activeBufferUri: string | undefined;
let mkdirSucceeds = true;

const api = {
  ui: {},
  core: {
    useCommands: () => ({
      add: (...cmds: Command[]) => calls.add.push(cmds),
      remove: (...cmds: Command[]) => calls.remove.push(cmds),
      execute: async (command: string, data: unknown) => {
        executeCalls.push([command, data]);
      },
    }),
    useNotifications: () => ({
      notify: (payload: Record<string, unknown>) => notifyCalls.push(payload),
    }),
    useFileSystem: () => ({
      fileInfo: async (path: string) => fsState.files.get(path),
      mkdir: async (path: string) => {
        if (mkdirSucceeds) fsState.files.set(path, { type: 'directory' });
      },
      writeFile: async (path: string) => fsState.files.set(path, { type: 'file' }),
      readDir: async (dir: string) =>
        [...fsState.files.entries()]
          .filter(([path]) => path.startsWith(`${dir}/`) && !path.slice(dir.length + 1).includes('/'))
          .map(([path, info]) => ({ path, ...info })),
    }),
    useFileManager: () => ({
      get path() {
        return focusDirPath;
      },
      set path(value: string) {
        focusDirPath = value;
      },
    }),
    useExtensions: () => ({ getExtensionConfig: () => ({ value: extensionConfig }) }),
    usePane: () => ({ activeBufferUri }),
    useEditor: () => ({ activeContext: undefined }),
  },
} as unknown as OrgNoteApi;

const getCommand = (command: string): Command => {
  const found = calls.add.flat().find((registered) => registered.command === command);
  if (!found) throw new Error(`Command ${command} was not registered`);
  return found;
};

const runCommand = (command: string): Promise<unknown> => {
  const meta = getCommand(command);
  return Promise.resolve(meta.handler(api, { meta }));
};

beforeEach(async () => {
  extensionConfig = {};
  activeBufferUri = undefined;
  mkdirSucceeds = true;
  fsState.files.clear();
  fsState.files.set('/journal', { type: 'directory' });
  calls.add = [];
  calls.remove = [];
  executeCalls.length = 0;
  notifyCalls.length = 0;
  await dailyNotesExtension.onMounted(api);
});

afterEach(async () => {
  await dailyNotesExtension.onUnmounted?.(api);
});

test('onMounted registers today, yesterday, tomorrow, pick-date and adjacent-note commands', () => {
  expect(getCommand('daily-notes.open-today')).toBeDefined();
  expect(getCommand('daily-notes.open-yesterday')).toBeDefined();
  expect(getCommand('daily-notes.open-tomorrow')).toBeDefined();
  expect(getCommand('daily-notes.open-for-date')).toBeDefined();
  expect(getCommand('daily-notes.open-previous')).toBeDefined();
  expect(getCommand('daily-notes.open-next')).toBeDefined();
});

test('onUnmounted removes the registered commands', async () => {
  await dailyNotesExtension.onUnmounted?.(api);
  expect(calls.remove.length).toBeGreaterThan(0);
});

test("open-today creates today's note in the default journal directory when missing", async () => {
  await runCommand('daily-notes.open-today');

  expect(fsState.files.get(`/journal/${today}.org`)?.type).toBe('file');
  expect(executeCalls[0]).toEqual([DefaultCommands.OPEN_NOTE, { path: `/journal/${today}.org` }]);
});

test('open-today opens an existing note without overwriting it', async () => {
  fsState.files.set(`/journal/${today}.org`, { type: 'file' });

  await runCommand('daily-notes.open-today');

  expect(executeCalls[0]).toEqual([DefaultCommands.OPEN_NOTE, { path: `/journal/${today}.org` }]);
});

test('open-yesterday targets the day before today', async () => {
  await runCommand('daily-notes.open-yesterday');

  expect(executeCalls[0]).toEqual([
    DefaultCommands.OPEN_NOTE,
    { path: `/journal/${yesterday}.org` },
  ]);
});

test('open-tomorrow targets the day after today', async () => {
  await runCommand('daily-notes.open-tomorrow');

  expect(executeCalls[0]).toEqual([
    DefaultCommands.OPEN_NOTE,
    { path: `/journal/${tomorrow}.org` },
  ]);
});

test('daily notes respect a configured directory', async () => {
  extensionConfig = { directory: '/notes/journal' };
  fsState.files.set('/notes/journal', { type: 'directory' });

  await runCommand('daily-notes.open-today');

  expect(fsState.files.get(`/notes/journal/${today}.org`)?.type).toBe('file');
});

test('notifies when the journal directory cannot be created', async () => {
  fsState.files.delete('/journal');
  mkdirSucceeds = false;

  await runCommand('daily-notes.open-today');

  expect(notifyCalls[0]).toMatchObject({ level: 'danger' });
  expect(executeCalls.length).toBe(0);
});

test('open-next jumps to the closest later existing note from the active daily note', async () => {
  activeBufferUri = 'file:///journal/2026-12-20.org';
  fsState.files.set('/journal/2026-12-20.org', { type: 'file' });
  fsState.files.set('/journal/2026-12-27.org', { type: 'file' });

  await runCommand('daily-notes.open-next');

  expect(executeCalls[0]).toEqual([
    DefaultCommands.OPEN_NOTE,
    { path: '/journal/2026-12-27.org' },
  ]);
});

test('open-previous jumps to the closest earlier existing note from the active daily note', async () => {
  activeBufferUri = 'file:///journal/2026-12-27.org';
  fsState.files.set('/journal/2026-12-20.org', { type: 'file' });
  fsState.files.set('/journal/2026-12-27.org', { type: 'file' });

  await runCommand('daily-notes.open-previous');

  expect(executeCalls[0]).toEqual([
    DefaultCommands.OPEN_NOTE,
    { path: '/journal/2026-12-20.org' },
  ]);
});

test('open-next notifies when there is no later daily note', async () => {
  activeBufferUri = 'file:///journal/2026-12-27.org';
  fsState.files.set('/journal/2026-12-27.org', { type: 'file' });

  await runCommand('daily-notes.open-next');

  expect(notifyCalls[0]).toMatchObject({ level: 'info' });
  expect(executeCalls.length).toBe(0);
});

test('open-previous notifies when there is no earlier daily note', async () => {
  activeBufferUri = 'file:///journal/2026-12-20.org';
  fsState.files.set('/journal/2026-12-20.org', { type: 'file' });

  await runCommand('daily-notes.open-previous');

  expect(notifyCalls[0]).toMatchObject({ level: 'info' });
  expect(executeCalls.length).toBe(0);
});

test('adjacent-note navigation ignores the active file when it is outside the journal directory', async () => {
  activeBufferUri = 'file:///inbox/2026-12-27.org';
  fsState.files.set('/journal/2000-01-01.org', { type: 'file' });
  fsState.files.set('/journal/2999-12-31.org', { type: 'file' });

  await runCommand('daily-notes.open-next');

  expect(executeCalls[0]?.[1]).toEqual({ path: '/journal/2999-12-31.org' });
});
