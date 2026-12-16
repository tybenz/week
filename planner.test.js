import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeHabit, restoreHabit, finishedWeeks, editTask, removeTask, restoreTask, HABIT_COLORS, STORAGE_KEY, activeWeek, addDays, addHabit, renameHabit, toggleHabitFill, assignPriority, calendarWeek, emptyPlanner, finishWeek, loadPlanner, savePlanner, startWeek, weekLabel, weekPrompt, writeScheduleEntry } from './planner.js';

const date = (year, month, day) => new Date(year, month - 1, day, 12);
function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('weeks run Sunday to Saturday, including year boundaries and DST', () => {
  assert.deepEqual(calendarWeek(date(2026, 12, 14)), { startDate: '2026-12-13', endDate: '2026-12-19' });
  assert.deepEqual(calendarWeek(date(2026, 12, 19)), { startDate: '2026-12-13', endDate: '2026-12-19' });
  assert.deepEqual(calendarWeek(date(2026, 12, 20)), { startDate: '2026-12-20', endDate: '2026-12-26' });
  assert.deepEqual(calendarWeek(date(2027, 1, 1)), { startDate: '2026-12-27', endDate: '2027-01-02' });
  assert.equal(addDays('2026-03-08', 6), '2026-03-14');
  assert.equal(addDays('2026-11-01', 6), '2026-11-07');
  assert.equal(weekLabel(calendarWeek(date(2026, 12, 14))), 'December 13–19, 2026');
});

test('start is explicit; a mismatch prompts without changing the active week', () => {
  const empty = emptyPlanner();
  assert.equal(weekPrompt(empty, date(2026, 12, 14)), 'start');
  const started = startWeek(empty, date(2026, 12, 14), 'first');
  assert.equal(empty.weeks.length, 0);
  assert.equal(weekPrompt(started, date(2026, 12, 19)), null);
  const before = JSON.stringify(started);
  assert.equal(weekPrompt(started, date(2026, 12, 20)), 'finish');
  assert.equal(weekPrompt(started, date(2027, 2, 8)), 'finish');
  assert.equal(JSON.stringify(started), before);
  assert.throws(() => startWeek(started, date(2026, 12, 20), 'second'), /Finish/);
});

test('finishing preserves all content; starting carries only habit titles', () => {
  const first = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(first);
  week.brainDump.push({ id: 'thought', text: 'Keep this', priority: null });
  week.schedule['1:4'] = { split: true, whole: '', top: '', bottom: '' };
  week.habits[0].name = 'Read';
  week.habits[0].fills[0] = 'purple';
  const closed = finishWeek(first, date(2026, 12, 20));
  assert.equal(activeWeek(first).status, 'active');
  assert.equal(activeWeek(closed), null);
  assert.equal(closed.weeks[0].status, 'finished');
  assert.equal(weekPrompt(closed, date(2026, 12, 20)), 'start');
  const second = startWeek(closed, date(2027, 1, 4), 'second');
  assert.equal(second.weeks.length, 2);
  assert.equal(activeWeek(second).startDate, '2027-01-03');
  assert.deepEqual(activeWeek(second).brainDump, []);
  assert.deepEqual(activeWeek(second).schedule, {});
  assert.equal(activeWeek(second).habits[0].name, 'Read');
  assert.deepEqual(activeWeek(second).habits[0].fills, Array(7).fill(null));
  assert.deepEqual(second.weeks[0].brainDump, week.brainDump);
  assert.equal(second.weeks[0].habits[0].fills[0], 'purple');
  assert.equal(second.weeks[0].schedule['1:4'].split, true);
});

test('reload restores active state, split cells, colors, and finished weeks', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadPlanner(storage), emptyPlanner());
  let state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  state = finishWeek(state, date(2026, 12, 20));
  state = startWeek(state, date(2026, 12, 20), 'second');
  activeWeek(state).brainDump.push({ id: 'a', text: '<hello>', priority: null });
  activeWeek(state).schedule['0:0'] = { split: true, whole: '', top: 'Yoga', bottom: 'Read' };
  activeWeek(state).habits[0].fills[2] = 'mint';
  savePlanner(storage, state);
  assert.deepEqual(loadPlanner(storage), state);
});

test('unreadable data is never replaced by a fresh planner', () => {
  const storage = memoryStorage();
  for (const raw of ['bad json', '{"schemaVersion":99,"weeks":[]}', '{"schemaVersion":1,"activeWeekId":"missing","weeks":[]}']) {
    storage.setItem(STORAGE_KEY, raw);
    assert.throws(() => loadPlanner(storage));
    assert.equal(storage.getItem(STORAGE_KEY), raw);
  }
});

test('storage read and write failures surface to the caller', () => {
  const storage = { getItem() { throw new Error('Unavailable'); }, setItem() { throw new Error('Full'); } };
  assert.throws(() => loadPlanner(storage), /Unavailable/);
  assert.throws(() => savePlanner(storage, emptyPlanner()), /Full/);
});

test('invalid week dates and contradictory cell modes are rejected', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  activeWeek(state).startDate = '2026-12-14';
  activeWeek(state).endDate = '2026-12-20';
  assert.throws(() => savePlanner(storage, state));
  activeWeek(state).startDate = '2026-12-13';
  activeWeek(state).endDate = '2026-12-19';
  activeWeek(state).schedule['0:0'] = { split: true, whole: 'Conflict', top: 'Yoga', bottom: '' };
  assert.throws(() => savePlanner(storage, state), /schedule/);
  assert.equal(storage.getItem(STORAGE_KEY), null);
});

test('reassignment and clearing preserve the captured item and survive reload', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const first = { id: 'first-thought', text: 'Plan a trip', priority: null };
  const second = { id: 'second-thought', text: 'Call Sam', priority: null };
  week.brainDump.push(first, second);
  assignPriority(week, first.id, 'purple');
  assignPriority(week, first.id, 'blue');
  assert.equal(first.priority, 'blue');
  assert.deepEqual(week.brainDump.map(item => item.id), ['first-thought', 'second-thought']);
  assert.equal(week.brainDump[0], first);
  assert.equal(second.priority, null);
  savePlanner(storage, state);
  assert.equal(activeWeek(loadPlanner(storage)).brainDump[0].priority, 'blue');
  assignPriority(week, first.id, null);
  savePlanner(storage, state);
  assert.deepEqual(activeWeek(loadPlanner(storage)).brainDump, [first, second]);
  assert.equal(first.text, 'Plan a trip');
  assert.equal(first.priority, null);
});

test('invalid assignments and changes to finished weeks are rejected', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  week.brainDump.push({ id: 'thought', text: 'Keep me', priority: 'yellow' });
  assert.throws(() => assignPriority(week, 'thought', 'orange'), /Unknown/);
  assert.throws(() => assignPriority(week, 'missing', 'blue'), /not found/);
  const closed = finishWeek(state, date(2026, 12, 20));
  assert.throws(() => assignPriority(closed.weeks[0], 'thought', 'red'), /active week/);
  assert.equal(week.brainDump[0].priority, 'yellow');
});

test('whole-cell entry can be created and edited from either half', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  writeScheduleEntry(week, '1:2', { half: 'bottom', wholeCell: true, text: 'Project' });
  assert.deepEqual(week.schedule['1:2'], { split: false, whole: 'Project', top: '', bottom: '' });
  writeScheduleEntry(week, '1:2', { half: 'top', wholeCell: true, text: 'Revised' });
  assert.equal(week.schedule['1:2'].whole, 'Revised');
});

test('unchecking whole cell uses the tapped half and preserves the other half', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  writeScheduleEntry(week, '0:0', { half: 'bottom', wholeCell: false, text: 'Yoga' });
  assert.deepEqual(week.schedule['0:0'], { split: true, whole: '', top: '', bottom: 'Yoga' });
  writeScheduleEntry(week, '0:0', { half: 'top', wholeCell: false, text: 'Read' });
  writeScheduleEntry(week, '0:0', { half: 'bottom', wholeCell: false, text: 'Walk' });
  assert.equal(week.schedule['0:0'].top, 'Read');
  assert.equal(week.schedule['0:0'].bottom, 'Walk');
});

test('split stays permanent after clearing, saving, and reloading', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  writeScheduleEntry(week, '2:3', { half: 'top', wholeCell: true, text: 'Original' });
  writeScheduleEntry(week, '2:3', { half: 'bottom', wholeCell: false, text: 'Original' });
  writeScheduleEntry(week, '2:3', { half: 'bottom', wholeCell: false, text: '' });
  savePlanner(storage, state);
  const restored = activeWeek(loadPlanner(storage));
  assert.deepEqual(restored.schedule['2:3'], { split: true, whole: '', top: '', bottom: '' });
  assert.throws(() => writeScheduleEntry(restored, '2:3', { half: 'top', wholeCell: true, text: 'Merge' }), /cannot become whole/);
  assert.deepEqual(restored.schedule['2:3'], week.schedule['2:3']);
});

test('adding habits appends blank rows and survives reload', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const originalNames = week.habits.map(habit => habit.name);
  addHabit(week, '  Meditate  ', 'new-habit');
  assert.deepEqual(week.habits.map(habit => habit.name), [...originalNames, 'Meditate']);
  assert.deepEqual(week.habits.at(-1), { id: 'new-habit', name: 'Meditate', fills: Array(7).fill(null) });
  savePlanner(storage, state);
  assert.deepEqual(activeWeek(loadPlanner(storage)).habits, week.habits);
});

test('renaming preserves habit identity, order, and all fill colors', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const habit = week.habits[2];
  habit.fills[0] = 'purple';
  habit.fills[5] = 'mint';
  const ids = week.habits.map(habit => habit.id);
  renameHabit(week, habit.id, '  Read a book  ');
  assert.equal(week.habits[2], habit);
  assert.equal(habit.name, 'Read a book');
  assert.deepEqual(habit.fills, ['purple', null, null, null, null, 'mint', null]);
  assert.deepEqual(week.habits.map(habit => habit.id), ids);
  const fresh = activeWeek(startWeek(finishWeek(state), date(2026, 12, 20), 'second'));
  assert.equal(fresh.habits[2].name, 'Read a book');
  assert.deepEqual(fresh.habits[2].fills, Array(7).fill(null));
});

test('empty names, duplicate IDs, and editing archived habits are rejected', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const before = JSON.stringify(week.habits);
  assert.throws(() => addHabit(week, '  ', 'new'), /name/);
  assert.throws(() => renameHabit(week, week.habits[0].id, '\n '), /name/);
  assert.throws(() => addHabit(week, 'Duplicate', week.habits[0].id), /ID/);
  assert.throws(() => renameHabit(week, 'missing', 'Name'), /not found/);
  assert.equal(JSON.stringify(week.habits), before);
  const closed = finishWeek(state);
  assert.throws(() => addHabit(closed.weeks[0], 'New', 'new'), /active week/);
  assert.throws(() => renameHabit(closed.weeks[0], week.habits[0].id, 'New'), /active week/);
});

test('habit colors start randomly, then cycle in order across rows', () => {
  const week = activeWeek(startWeek(emptyPlanner(), date(2026, 12, 14), 'first'));
  const first = week.habits[0];
  const second = week.habits[1];
  assert.equal(toggleHabitFill(week, first.id, 0, () => .99), 'green');
  assert.equal(toggleHabitFill(week, second.id, 0, () => { throw new Error('Must not randomize again'); }), 'yellow');
  assert.equal(toggleHabitFill(week, first.id, 1), 'blue');
  assert.equal(toggleHabitFill(week, second.id, 1), 'red');
  assert.equal(week.habitColorIndex, HABIT_COLORS.indexOf('purple'));
});

test('clearing does not advance colors, and reload resumes the sequence', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const id = week.habits[0].id;
  assert.equal(toggleHabitFill(week, id, 0, () => 0), 'yellow');
  assert.equal(toggleHabitFill(week, id, 0), null);
  assert.equal(week.habitColorIndex, 1);
  savePlanner(storage, state);
  const restored = activeWeek(loadPlanner(storage));
  assert.equal(toggleHabitFill(restored, id, 0), 'blue');
  assert.equal(toggleHabitFill(restored, id, 1), 'red');
});

test('existing fill colors are preserved, and new weeks get a fresh starting point', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  week.habits[0].fills[0] = 'purple';
  toggleHabitFill(week, week.habits[1].id, 2, () => .5);
  assert.equal(week.habits[0].fills[0], 'purple');
  const fresh = activeWeek(startWeek(finishWeek(state), date(2026, 12, 20), 'second'));
  assert.equal(fresh.habitColorIndex, undefined);
  assert.equal(toggleHabitFill(fresh, fresh.habits[0].id, 0, () => 0), 'yellow');
});

test('editing and completing a task preserve its priority, identity, and order', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const task = { id: 'task', text: 'Book dentist', priority: 'purple' };
  week.brainDump.push(task, { id: 'other', text: 'Read', priority: null });
  editTask(week, task.id, { text: '  Book dentist for Thursday  ', completed: true });
  assert.equal(week.brainDump[0], task);
  assert.equal(task.text, 'Book dentist for Thursday');
  assert.equal(task.priority, 'purple');
  savePlanner(storage, state);
  const restored = activeWeek(loadPlanner(storage));
  assert.equal(restored.brainDump[0].completed, true);
  editTask(restored, task.id, { text: task.text, completed: false });
  assert.equal(restored.brainDump[0].completed, false);
  assert.deepEqual(restored.brainDump.map(item => item.id), ['task', 'other']);
});

test('removal is recoverable after reload, including text, priority, completion, and order', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const task = { id: 'task', text: 'Book dentist', priority: 'blue', completed: true };
  week.brainDump.push({ id: 'other', text: 'Read', priority: null }, task);
  removeTask(week, task.id, date(2026, 12, 15));
  assert.deepEqual(week.brainDump.filter(item => !item.deletedAt).map(item => item.id), ['other']);
  savePlanner(storage, state);
  const restored = activeWeek(loadPlanner(storage));
  restoreTask(restored, task.id);
  assert.deepEqual(restored.brainDump.map(item => item.id), ['other', 'task']);
  assert.deepEqual(restored.brainDump[1], { id: 'task', text: 'Book dentist', priority: 'blue', completed: true, deletedAt: null });
});

test('invalid task edits do not mutate data and finished weeks cannot be changed', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const week = activeWeek(state);
  const task = { id: 'task', text: 'Keep me', priority: null };
  week.brainDump.push(task);
  assert.throws(() => editTask(week, task.id, { text: '  ', completed: true }), /text/);
  assert.throws(() => editTask(week, task.id, { text: 'Change', completed: 'yes' }), /status/);
  assert.deepEqual(task, { id: 'task', text: 'Keep me', priority: null });
  assert.throws(() => removeTask(week, 'missing'), /not found/);
  const archived = finishWeek(state).weeks[0];
  assert.throws(() => editTask(archived, task.id, { text: 'Change', completed: true }), /active week/);
  assert.throws(() => removeTask(archived, task.id), /active week/);
  assert.throws(() => restoreTask(archived, task.id), /active week/);
});

test('old task records remain readable; malformed completion fields are rejected', () => {
  const storage = memoryStorage();
  const state = startWeek(emptyPlanner(), date(2026, 12, 14), 'first');
  const task = { id: 'legacy', text: 'Existing item', priority: 'red' };
  activeWeek(state).brainDump.push(task);
  savePlanner(storage, state);
  assert.deepEqual(activeWeek(loadPlanner(storage)).brainDump[0], task);
  task.completed = 'invalid';
  assert.throws(() => savePlanner(storage, state), /completion/);
});


test('finished weeks are newest first without changing storage or active selection', () => {
  let state = startWeek(emptyPlanner(), date(2026, 11, 29), 'older');
  state = finishWeek(state, date(2026, 12, 5));
  state = startWeek(state, date(2026, 12, 6), 'newer');
  state = finishWeek(state, date(2026, 12, 12));
  state = startWeek(state, date(2026, 12, 13), 'active');
  const before = JSON.stringify(state);
  const storage = memoryStorage();
  savePlanner(storage, state);
  const reopened = loadPlanner(storage);
  assert.deepEqual(finishedWeeks(reopened).map(week => week.id), ['newer', 'older']);
  assert.equal(activeWeek(reopened).id, 'active');
  assert.equal(JSON.stringify(state), before);
  assert.deepEqual(finishedWeeks(emptyPlanner()), []);
  assert.deepEqual(finishedWeeks(finishWeek(state)).map(week => week.id), ['active', 'newer', 'older']);
});


test('habit removal and undo preserve its row, identity, fills, and color cursor after reload', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 13), 'habits');
  const week = activeWeek(state);
  const habit = week.habits[2];
  toggleHabitFill(week, habit.id, 0, () => 0);
  toggleHabitFill(week, habit.id, 3);
  const fills = [...habit.fills];
  const cursor = week.habitColorIndex;
  removeHabit(week, habit.id, date(2026, 12, 16));
  const storage = memoryStorage();
  savePlanner(storage, state);
  const reopened = activeWeek(loadPlanner(storage));
  assert.equal(reopened.habits.filter(h => !h.deletedAt).length, 5);
  assert.throws(() => toggleHabitFill(reopened, habit.id, 1), /Restore/);
  assert.throws(() => renameHabit(reopened, habit.id, 'Hidden'), /Restore/);
  restoreHabit(reopened, habit.id);
  assert.equal(reopened.habits[2].id, habit.id);
  assert.equal(reopened.habits[2].name, 'Read');
  assert.deepEqual(reopened.habits[2].fills, fills);
  assert.equal(reopened.habitColorIndex, cursor);
  savePlanner(storage, { ...state, weeks: [reopened] });
  assert.equal(activeWeek(loadPlanner(storage)).habits[2].deletedAt, null);
});

test('removed habits stay in archives but do not carry into the next week', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 13), 'first');
  const habit = activeWeek(state).habits[0];
  removeHabit(activeWeek(state), habit.id);
  const closed = finishWeek(state);
  assert.throws(() => removeHabit(closed.weeks[0], habit.id), /active week/);
  assert.throws(() => restoreHabit(closed.weeks[0], habit.id), /active week/);
  const next = startWeek(closed, date(2026, 12, 20), 'second');
  assert.equal(activeWeek(next).habits.some(h => h.name === habit.name), false);
  assert.equal(next.weeks[0].habits[0].name, habit.name);
  assert.ok(next.weeks[0].habits[0].deletedAt);
});

test('invalid habit removal is rejected without replacing stored data', () => {
  const state = startWeek(emptyPlanner(), date(2026, 12, 13), 'first');
  const week = activeWeek(state);
  assert.throws(() => removeHabit(week, 'missing'), /not found/);
  const storage = memoryStorage();
  savePlanner(storage, state);
  const before = storage.getItem(STORAGE_KEY);
  week.habits[0].deletedAt = 'bad date';
  assert.throws(() => savePlanner(storage, state), /removed habit/);
  assert.equal(storage.getItem(STORAGE_KEY), before);
});
