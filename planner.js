export const STORAGE_KEY = 'weeksheet.planner.v1';
export const HABIT_COLORS = ['yellow', 'blue', 'red', 'purple', 'mint', 'orange', 'green'];
const defaultHabits = ['Run', 'Write', 'Read', 'Garden', 'Walk', 'Stretch'];

export function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function dateFromKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}
export function addDays(key, count) {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + count);
  return localDate(date);
}
export function calendarWeek(today = new Date()) {
  const startDate = addDays(localDate(today), -today.getDay());
  return { startDate, endDate: addDays(startDate, 6) };
}
export function weekLabel(week) {
  const start = dateFromKey(week.startDate);
  const end = dateFromKey(week.endDate);
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${start.toLocaleDateString('en-US', { month: 'long' })} ${start.getDate()}–${end.getDate()}, ${end.getFullYear()}`;
  }
  const format = date => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${format(start)} – ${format(end)}`;
}
export function emptyPlanner() {
  return { schemaVersion: 1, activeWeekId: null, weeks: [] };
}
export function activeWeek(state) {
  return state.weeks.find(week => week.id === state.activeWeekId) || null;
}
export function assignPriority(week, itemId, priority) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  if (![null, 'purple', 'red', 'blue', 'yellow'].includes(priority)) throw new Error('Unknown priority.');
  const item = week.brainDump.find(item => item.id === itemId);
  if (!item) throw new Error('Brain dump item not found.');
  item.priority = priority;
  return item;
}
function editableTask(week, id) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  const task = week.brainDump.find(item => item.id === id);
  if (!task) throw new Error('Task not found.');
  return task;
}
export function editTask(week, id, { text, completed }) {
  const task = editableTask(week, id);
  if (task.deletedAt) throw new Error('Restore this task before editing it.');
  if (typeof text !== 'string' || !text.trim()) throw new Error('Give the task some text.');
  if (typeof completed !== 'boolean') throw new Error('Invalid completion status.');
  task.text = text.trim();
  task.completed = completed;
  return task;
}
export function removeTask(week, id, now = new Date()) {
  const task = editableTask(week, id);
  if (task.deletedAt) throw new Error('Task has already been removed.');
  task.deletedAt = now.toISOString();
  return task;
}
export function restoreTask(week, id) {
  const task = editableTask(week, id);
  task.deletedAt = null;
  return task;
}
export function writeScheduleEntry(week, key, { half, wholeCell, text }) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  if (!/^[0-6]:[0-6]$/.test(key) || !['top', 'bottom'].includes(half) || typeof wholeCell !== 'boolean' || typeof text !== 'string') throw new Error('Invalid schedule entry.');
  const previous = week.schedule[key] || { split: false, whole: '', top: '', bottom: '' };
  if (previous.split && wholeCell) throw new Error('A split cell cannot become whole again.');
  const record = { ...previous };
  if (wholeCell) record.whole = text.trim();
  else {
    record.split = true;
    record.whole = '';
    record[half] = text.trim();
  }
  week.schedule[key] = record;
  return record;
}
export function addHabit(week, name, id = globalThis.crypto.randomUUID()) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  if (typeof name !== 'string' || !name.trim()) throw new Error('Give the habit a name.');
  if (week.habits.some(habit => habit.id === id)) throw new Error('Habit ID already exists.');
  const habit = { id, name: name.trim(), fills: Array(7).fill(null) };
  week.habits.push(habit);
  return habit;
}
export function renameHabit(week, id, name) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  if (typeof name !== 'string' || !name.trim()) throw new Error('Give the habit a name.');
  const habit = week.habits.find(habit => habit.id === id);
  if (!habit) throw new Error('Habit not found.');
  if (habit.deletedAt) throw new Error('Restore this habit before editing it.');
  habit.name = name.trim();
  return habit;
}
export function removeHabit(week, id, now = new Date()) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  const habit = week.habits.find(habit => habit.id === id);
  if (!habit) throw new Error('Habit not found.');
  if (habit.deletedAt) throw new Error('Habit has already been removed.');
  habit.deletedAt = now.toISOString();
  return habit;
}
export function restoreHabit(week, id) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  const habit = week.habits.find(habit => habit.id === id);
  if (!habit) throw new Error('Habit not found.');
  habit.deletedAt = null;
  return habit;
}
export function toggleHabitFill(week, id, day, random = Math.random) {
  if (!week || week.status !== 'active') throw new Error('An active week is required.');
  if (!Number.isInteger(day) || day < 0 || day > 6) throw new Error('Invalid habit day.');
  const habit = week.habits.find(habit => habit.id === id);
  if (!habit) throw new Error('Habit not found.');
  if (habit.deletedAt) throw new Error('Restore this habit before editing it.');
  if (habit.fills[day] !== null) {
    habit.fills[day] = null;
    return null;
  }
  // A week picks its starting color on its first new fill, including saved
  // weeks from before the sequence cursor existed. Then all rows share it.
  const index = week.habitColorIndex ?? Math.floor(random() * HABIT_COLORS.length);
  const color = HABIT_COLORS[index];
  habit.fills[day] = color;
  week.habitColorIndex = (index + 1) % HABIT_COLORS.length;
  return color;
}
export function finishedWeeks(state) {
  return state.weeks.filter(week => week.status === 'finished').sort((a, b) => b.startDate.localeCompare(a.startDate) || String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
}
export function weekPrompt(state, today = new Date()) {
  const week = activeWeek(state);
  if (!week) return 'start';
  return week.startDate === calendarWeek(today).startDate ? null : 'finish';
}
export function startWeek(state, today = new Date(), id = globalThis.crypto.randomUUID()) {
  if (activeWeek(state)) throw new Error('Finish the active week before starting another.');
  const previous = state.weeks.at(-1);
  const habits = previous ? previous.habits.filter(habit => !habit.deletedAt).map(habit => habit.name) : defaultHabits;
  const week = {
    id, ...calendarWeek(today), status: 'active', startedAt: today.toISOString(), finishedAt: null,
    brainDump: [], schedule: {},
    habits: habits.map((name, index) => ({ id: `${id}-habit-${index}`, name, fills: Array(7).fill(null) })),
  };
  return { ...state, activeWeekId: id, weeks: [...state.weeks, week] };
}
export function finishWeek(state, today = new Date()) {
  if (!activeWeek(state)) throw new Error('There is no active week to finish.');
  return {
    ...state, activeWeekId: null,
    weeks: state.weeks.map(week => week.id === state.activeWeekId ? { ...week, status: 'finished', finishedAt: today.toISOString() } : week),
  };
}
export function validatePlanner(state) {
  if (state?.schemaVersion !== 1 || !Array.isArray(state.weeks)) throw new Error('Saved planner format is not supported.');
  const ids = new Set();
  for (const week of state.weeks) {
    if (typeof week.id !== 'string' || ids.has(week.id) || !/^\d{4}-\d{2}-\d{2}$/.test(week.startDate) || localDate(dateFromKey(week.startDate)) !== week.startDate || dateFromKey(week.startDate).getDay() !== 0 || week.endDate !== addDays(week.startDate, 6) || !['active', 'finished'].includes(week.status) || !Array.isArray(week.brainDump) || !week.schedule || typeof week.schedule !== 'object' || Array.isArray(week.schedule) || !Array.isArray(week.habits)) throw new Error('Saved planner data could not be read.');
    ids.add(week.id);
    if (week.habitColorIndex !== undefined && (!Number.isInteger(week.habitColorIndex) || week.habitColorIndex < 0 || week.habitColorIndex >= HABIT_COLORS.length)) throw new Error('Saved habit color sequence could not be read.');
    for (const item of week.brainDump) if (typeof item.id !== 'string' || typeof item.text !== 'string' || ![null, 'yellow', 'blue', 'red', 'purple'].includes(item.priority)) throw new Error('Saved brain dump could not be read.');
    for (const item of week.brainDump) {
      if (item.completed !== undefined && typeof item.completed !== 'boolean') throw new Error('Saved task completion could not be read.');
      if (item.deletedAt !== undefined && item.deletedAt !== null && (typeof item.deletedAt !== 'string' || !Number.isFinite(Date.parse(item.deletedAt)))) throw new Error('Saved removed task could not be read.');
    }
    for (const [key, cell] of Object.entries(week.schedule)) {
      if (!/^[0-6]:[0-6]$/.test(key) || !cell || typeof cell.split !== 'boolean' || ['whole', 'top', 'bottom'].some(kind => typeof cell[kind] !== 'string') || (cell.split ? !!cell.whole : !!(cell.top || cell.bottom))) throw new Error('Saved schedule could not be read.');
    }
    for (const habit of week.habits) if (typeof habit.name !== 'string' || !Array.isArray(habit.fills) || habit.fills.length !== 7 || habit.fills.some(color => color !== null && !HABIT_COLORS.includes(color))) throw new Error('Saved habits could not be read.');
    for (const habit of week.habits) if (habit.deletedAt !== undefined && habit.deletedAt !== null && (typeof habit.deletedAt !== 'string' || !Number.isFinite(Date.parse(habit.deletedAt)))) throw new Error('Saved removed habit could not be read.');
  }
  const active = state.weeks.filter(week => week.status === 'active');
  if (state.activeWeekId === null ? active.length !== 0 : active.length !== 1 || active[0].id !== state.activeWeekId) throw new Error('Saved active week could not be read.');
  return state;
}
export function loadPlanner(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null ? emptyPlanner() : validatePlanner(JSON.parse(raw));
}
export function savePlanner(storage, state) {
  validatePlanner(state);
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
