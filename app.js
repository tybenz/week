import { localDate, removeHabit, restoreHabit, finishedWeeks, editTask, removeTask, restoreTask, toggleHabitFill, addHabit, renameHabit, writeScheduleEntry, assignPriority, activeWeek, addDays, calendarWeek, dateFromKey, emptyPlanner, finishWeek, loadPlanner, savePlanner, startWeek, weekLabel, weekPrompt } from './planner.js';

let plannerState;
let loadError = null;
try { plannerState = loadPlanner(localStorage); }
catch (error) { loadError = error; plannerState = emptyPlanner(); }
const archivedWeeks = finishedWeeks(plannerState);
const requestedWeekId = new URL(location.href).searchParams.get('week');
const archivedWeek = archivedWeeks.find(week => week.id === requestedWeekId);
const readingHistory = !!archivedWeek;
const planningWeek = archivedWeek || activeWeek(plannerState);
document.body.classList.toggle('reading-history', readingHistory);
const shownDates = planningWeek || calendarWeek();
const entries = planningWeek?.brainDump || [];
const saveError = document.querySelector('#save-error');
function reportSaveError() {
  saveError.hidden = false;
  document.querySelector('#week-error').textContent = 'Could not save. Keep this app open and try again.';
}
function persist(candidate = plannerState) {
  try {
    if (loadError) throw loadError;
    savePlanner(localStorage, candidate);
    plannerState = candidate;
    saveError.hidden = true;
    document.querySelector('#week-error').textContent = '';
    return true;
  } catch { reportSaveError(); return false; }
}
document.querySelector('#retry-save').addEventListener('click', () => persist());
const stage = document.querySelector('#stage');
const sheet = document.querySelector('#sheet');
const panel = document.querySelector('#brain-dump');
const cornerNav = document.querySelector('#corner-nav');
const navSquares = [...cornerNav.querySelectorAll('.nav-square')];
let overviewButton = navSquares[0];
const panels = [...document.querySelectorAll('.panel')];
const viewNames = { 'brain-dump': 'Brain dump', priorities: 'Priorities', schedule: 'Schedule', habits: 'Habit tracker' };
const times = ['6', '8', '10', '12', '2', '4', '6'];
const timeRanges = ['6–8am', '8–10am', '10am–12pm', '12–2pm', '2–4pm', '4–6pm', '6–8pm'];
const week = [
  { day: 'Sun', color: 'purple' }, { day: 'Mon', color: 'blue' },
  { day: 'Tue', color: 'yellow' }, { day: 'Wed', color: 'mint' },
  { day: 'Thu', color: 'orange' }, { day: 'Fri', color: 'red' },
  { day: 'Sat', color: 'green' },
].map((day, index) => ({ ...day, index, dateKey: addDays(shownDates.startDate, index), date: String(dateFromKey(addDays(shownDates.startDate, index)).getDate()) }));
document.querySelectorAll('.week-dates').forEach(button => { button.textContent = weekLabel(shownDates); });
const corner = document.createElement('th');
corner.scope = 'col';
corner.setAttribute('aria-label', 'Time');
document.querySelector('#schedule-days').append(corner);
week.forEach(day => {
  const th = document.createElement('th');
  th.scope = 'col';
  th.innerHTML = `<span class="copy day-name">${day.day[0]}</span><span class="copy day-date">${day.date}</span>`;
  th.setAttribute('aria-label', `${day.day} ${day.dateKey}`);
  th.dataset.date = day.dateKey;
  document.querySelector('#schedule-days').append(th);
});
times.forEach((time, timeIndex) => {
  const row = document.createElement('tr');
  const th = document.createElement('th');
  th.scope = 'row';
  const label = document.createElement('span');
  label.className = 'copy';
  label.textContent = time;
  th.append(label);
  row.append(th);
  week.forEach(day => {
    const td = document.createElement('td');
    td.className = 'schedule-slot';
    td.dataset.date = day.dateKey;
    const key = `${day.index}:${timeIndex}`;
    const record = planningWeek?.schedule[key] || { split: false, whole: '', top: '', bottom: '' };
    const cell = { td, day, timeIndex, key, record, slots: [] };
    td.dataset.color = day.color;
    for (const kind of ['top', 'bottom']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `schedule-cell block-${kind}`;
      button.dataset.color = day.color;
      const copy = document.createElement('span');
      copy.className = 'copy schedule-event';
      const text = record[kind];
      copy.textContent = text;
      const slot = { button, copy, text, kind };
      button.disabled = readingHistory;
      button.addEventListener('click', () => openCellEditor(cell, slot));
      button.append(copy);
      td.append(button);
      cell.slots.push(slot);
    }
    renderCell(cell);
    row.append(td);
  });
  document.querySelector('#schedule-times').append(row);
});
const habits = planningWeek?.habits || ['Run', 'Write', 'Read', 'Garden', 'Walk', 'Stretch'].map(name => ({ name, fills: Array(7).fill(null) }));
const habitCorner = document.createElement('th');
habitCorner.scope = 'col';
habitCorner.innerHTML = '<span class="copy">Habit</span>';
document.querySelector('#habit-days').append(habitCorner);
week.forEach(day => {
  const th = document.createElement('th');
  th.scope = 'col';
  th.setAttribute('aria-label', `${day.day} ${day.dateKey}`);
  th.dataset.date = day.dateKey;
  th.innerHTML = `<span class="copy">${day.day[0]}</span>`;
  document.querySelector('#habit-days').append(th);
});
function createHabitRow(habit) {
  const row = document.createElement('tr');
  row.dataset.habitId = habit.id || '';
  const name = document.createElement('th');
  name.scope = 'row';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'habit-title';
  edit.setAttribute('aria-label', `Edit habit: ${habit.name}`);
  edit.setAttribute('aria-haspopup', 'dialog');
  edit.disabled = readingHistory;
  edit.addEventListener('click', () => openHabitEditor(habit, edit));
  const label = document.createElement('span');
  label.className = 'copy';
  label.textContent = habit.name;
  edit.append(label);
  name.append(edit);
  row.append(name);
  week.forEach((day, index) => {
    const td = document.createElement('td');
    td.dataset.date = day.dateKey;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'habit-cell';
    button.disabled = readingHistory;
    function update() {
      const done = habit.fills[index] !== null;
      button.dataset.color = habit.fills[index] || 'yellow';
      button.classList.toggle('filled', done);
      button.setAttribute('aria-pressed', String(done));
      button.setAttribute('aria-label', `${habit.name}, ${day.day}`);
    }
    update();
    button.addEventListener('click', () => {
      toggleHabitFill(planningWeek, habit.id, index);
      update();
      persist();
    });
    td.append(button);
    row.append(td);
  });
  return row;
}
function createHabitAddRow() {
  const row = document.createElement('tr');
  row.className = 'habit-add-row';
  const label = document.createElement('th');
  label.scope = 'row';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'habit-add-button';
  button.setAttribute('aria-label', 'Add habit');
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>';
  button.addEventListener('click', () => openHabitEditor(null, button));
  label.append(button);
  row.append(label);
  week.forEach(day => {
    const cell = document.createElement('td');
    cell.dataset.date = day.dateKey;
    cell.className = 'habit-empty-cell';
    cell.setAttribute('aria-hidden', 'true');
    row.append(cell);
  });
  return row;
}
for (const habit of habits.filter(habit => !habit.deletedAt)) document.querySelector('#habit-rows').append(createHabitRow(habit));
if (!readingHistory) document.querySelector('#habit-rows').append(createHabitAddRow());
const groups = [
  { title: '10X', urgent: true, color: 'purple' },
  { title: '2X', urgent: true, color: 'red' },
  { title: '10X', color: 'blue' },
  { title: '2X', color: 'yellow' },
];
for (const group of groups) {
  const section = document.createElement('section');
  section.className = 'priority-group';
  section.dataset.color = group.color;
  const heading = document.createElement('h2');
  const label = document.createElement('span');
  label.className = 'copy';
  label.textContent = group.title;
  heading.append(label);
  if (group.urgent) {
    heading.setAttribute('aria-label', `${group.title} urgent`);
    // Upright vector marks are hidden in the text-free miniature.
    const icon = urgencyIcon();
    heading.append(icon);
  }
  const list = document.createElement('ul');
  list.className = 'priority-list';
  for (const item of entries.filter(item => !item.deletedAt && item.priority === group.color)) list.append(createPriorityRow(item));
  group.list = list;
  section.append(heading, list);
  document.querySelector('#priority-groups').append(section);
}
const visibleEntries = () => entries.filter(item => !item.deletedAt);
document.querySelector('#count').textContent = thoughtCount();
function thoughtCount() { const total = visibleEntries().length; return `${total} ${total === 1 ? 'thought' : 'thoughts'}`; }
function createTaskText(entry) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy task-text';
  button.disabled = readingHistory;
  button.textContent = entry.text;
  button.setAttribute('aria-label', `Edit task: ${entry.text}${entry.completed ? ' (done)' : ''}`);
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => openTaskEditor(entry, button));
  return button;
}
function createPriorityRow(entry) {
  const row = document.createElement('li');
  row.className = 'priority-row';
  row.classList.toggle('is-complete', !!entry.completed);
  row.dataset.entryId = entry.id;
  row.append(createTaskText(entry));
  return row;
}
function createEntry(entry) {
  const item = document.createElement('li');
  item.className = 'entry';
  item.classList.toggle('is-complete', !!entry.completed);
  item.dataset.color = entry.priority || 'unassigned';
  item.dataset.entryId = entry.id;
  const bullet = document.createElement('button');
  bullet.type = 'button';
  bullet.className = 'bullet';
  bullet.disabled = readingHistory;
  updatePriorityLabel(bullet, entry);
  bullet.addEventListener('click', () => openPriorityPicker(entry, item, bullet));
  item.append(bullet, createTaskText(entry));
  return item;
}
visibleEntries().forEach(item => document.querySelector('#entries').append(createEntry(item)));

// The miniature uses the actual rendered line bounds, including wrapping.
// There is no separate placeholder layout or second copy of the sample data.
function prepareCopy(copy) {
  const words = document.createElement('span');
  words.className = 'words';
  words.textContent = copy.textContent;
  const shapes = document.createElement('span');
  shapes.className = 'shapes';
  shapes.setAttribute('aria-hidden', 'true');
  copy.replaceChildren(words, shapes);
  return { copy, words, shapes };
}
let copies = [...document.querySelectorAll('.copy')].map(prepareCopy);
function urgencyIcon() {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 36 32');
  icon.setAttribute('class', 'urgency-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<path d="M7 3H13V21H7Z M23 3H29V21H23Z M7 25H13V31H7Z M23 25H29V31H23Z"/>';
  return icon;
}
function priorityName(color) {
  const group = groups.find(group => group.color === color);
  return group ? `${group.title}${group.urgent ? ' urgent' : ''}` : 'Unassigned';
}
function updatePriorityLabel(button, entry) {
  button.setAttribute('aria-label', `Priority for ${entry.text}: ${priorityName(entry.priority)}`);
  button.setAttribute('aria-haspopup', 'dialog');
}
function renderPriorities() {
  // Drop old row measurements before replacing their DOM nodes.
  copies = copies.filter(({ copy }) => !copy.closest('.priority-row'));
  for (const group of groups) {
    group.list.replaceChildren();
    for (const entry of visibleEntries().filter(item => item.priority === group.color)) {
      const row = createPriorityRow(entry);
      group.list.append(row);
      copies.push(prepareCopy(row.querySelector('.copy')));
    }
  }
  measure();
}
const taskEditor = document.querySelector('#task-editor');
const taskText = document.querySelector('#task-text');
const taskCompleted = document.querySelector('#task-completed');
let editingTask = null;
let taskAnchor = null;
function renderTasks() {
  copies = copies.filter(({ copy }) => !copy.closest('#entries'));
  const list = document.querySelector('#entries');
  list.replaceChildren();
  for (const entry of visibleEntries()) {
    const row = createEntry(entry);
    list.append(row);
    copies.push(prepareCopy(row.querySelector('.copy')));
  }
  copies.find(({ copy }) => copy.id === 'count').words.textContent = thoughtCount();
  updateTaskUndo();
  renderPriorities();
}
function latestRemovedTask() {
  return entries.filter(item => item.deletedAt).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))[0];
}
function updateTaskUndo() {
  const removed = latestRemovedTask();
  document.querySelectorAll('.task-undo').forEach(banner => {
    banner.hidden = readingHistory || !removed;
    if (removed) banner.querySelector('span').textContent = `Removed “${removed.text}”`;
  });
}
document.querySelectorAll('.task-undo button').forEach(button => button.addEventListener('click', () => {
  const removed = latestRemovedTask();
  if (!removed) return;
  restoreTask(planningWeek, removed.id);
  persist();
  renderTasks();
  focusTask(removed.id);
}));
function positionTaskEditor() {
  if (!taskEditor.open || !taskAnchor) return;
  const rect = taskAnchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const width = viewport?.width || innerWidth;
  const height = viewport?.height || innerHeight;
  const w = taskEditor.offsetWidth;
  const h = taskEditor.offsetHeight;
  const y = rect.bottom + 8 + h <= top + height - 12 ? rect.bottom + 8 : rect.top - h - 8;
  taskEditor.style.left = `${Math.max(left + 12, Math.min(rect.left, left + width - w - 12))}px`;
  taskEditor.style.top = `${Math.max(top + 12, Math.min(y, top + height - h - 12))}px`;
}
function openTaskEditor(entry, button) {
  if (readingHistory) return;
  editingTask = entry;
  taskAnchor = button;
  taskText.value = entry.text;
  taskCompleted.checked = !!entry.completed;
  document.querySelector('#save-task').disabled = false;
  taskEditor.showModal();
  positionTaskEditor();
  taskText.focus();
}
function focusTask(id) {
  const row = [...document.getElementById(activeView).querySelectorAll('[data-entry-id]')].find(row => row.dataset.entryId === id);
  (row?.querySelector('.task-text') || overviewButton).focus({ preventScroll: true });
}
taskText.addEventListener('input', () => { document.querySelector('#save-task').disabled = !taskText.value.trim(); });
document.querySelector('#task-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!taskText.value.trim()) return;
  editTask(planningWeek, editingTask.id, { text: taskText.value, completed: taskCompleted.checked });
  persist();
  taskEditor.close();
  renderTasks();
  focusTask(editingTask.id);
});
document.querySelector('#remove-task').addEventListener('click', () => {
  removeTask(planningWeek, editingTask.id);
  persist();
  taskEditor.close();
  renderTasks();
  overviewButton.focus({ preventScroll: true });
});
document.querySelector('#cancel-task').addEventListener('click', () => taskEditor.close());
taskEditor.addEventListener('click', event => {
  const rect = taskEditor.getBoundingClientRect();
  if (event.target === taskEditor && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) taskEditor.close();
});
window.addEventListener('resize', positionTaskEditor);
window.visualViewport?.addEventListener('resize', positionTaskEditor);
window.visualViewport?.addEventListener('scroll', positionTaskEditor);
updateTaskUndo();
const priorityPicker = document.querySelector('#priority-picker');
let pickingPriority = null;
for (const group of groups) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'priority-option';
  button.dataset.color = group.color;
  button.setAttribute('aria-label', priorityName(group.color));
  const label = document.createElement('span');
  label.textContent = group.title;
  button.append(label);
  if (group.urgent) button.append(urgencyIcon());
  button.addEventListener('click', () => selectPriority(group.color));
  document.querySelector('.priority-options').append(button);
}
function positionPriorityPicker() {
  if (!priorityPicker.open || !pickingPriority) return;
  const rect = pickingPriority.button.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const w = viewport?.width || innerWidth;
  const h = viewport?.height || innerHeight;
  const width = priorityPicker.offsetWidth;
  const height = priorityPicker.offsetHeight;
  const below = rect.bottom + 8;
  const y = below + height <= top + h - 12 ? below : rect.top - height - 8;
  priorityPicker.style.left = `${Math.max(left + 12, Math.min(rect.left, left + w - width - 12))}px`;
  priorityPicker.style.top = `${Math.max(top + 12, Math.min(y, top + h - height - 12))}px`;
}
function openPriorityPicker(entry, row, button) {
  if (readingHistory) return;
  pickingPriority = { entry, row, button };
  document.querySelectorAll('.priority-option').forEach(option => option.setAttribute('aria-pressed', String(option.dataset.color === entry.priority)));
  document.querySelector('#clear-priority').disabled = entry.priority === null;
  priorityPicker.showModal();
  positionPriorityPicker();
  const selected = priorityPicker.querySelector('[aria-pressed="true"]') || priorityPicker.querySelector('.priority-option');
  selected.focus({ preventScroll: true });
}
function selectPriority(color) {
  const { entry, row, button } = pickingPriority;
  assignPriority(planningWeek, entry.id, color);
  row.dataset.color = entry.priority || 'unassigned';
  updatePriorityLabel(button, entry);
  persist();
  renderPriorities();
  priorityPicker.close();
  button.focus({ preventScroll: true });
}
document.querySelector('#clear-priority').addEventListener('click', () => selectPriority(null));
document.querySelector('#cancel-priority').addEventListener('click', () => priorityPicker.close());
priorityPicker.addEventListener('click', event => {
  const rect = priorityPicker.getBoundingClientRect();
  if (event.target === priorityPicker && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) priorityPicker.close();
});
window.addEventListener('resize', positionPriorityPicker);
window.visualViewport?.addEventListener('resize', positionPriorityPicker);
window.visualViewport?.addEventListener('scroll', positionPriorityPicker);
const habitEditor = document.querySelector('#habit-editor');
const habitName = document.querySelector('#habit-name');
const saveHabit = document.querySelector('#save-habit');
let editingHabit = null;
let habitAnchor = null;
function renderHabits() {
  copies = copies.filter(({ copy }) => !copy.closest('#habit-rows'));
  const body = document.querySelector('#habit-rows');
  body.replaceChildren();
  for (const habit of habits.filter(habit => !habit.deletedAt)) body.append(createHabitRow(habit));
  if (!readingHistory) body.append(createHabitAddRow());
  updateHabitUndo();
  body.querySelectorAll('.copy').forEach(copy => copies.push(prepareCopy(copy)));
  measure();
}
function latestRemovedHabit() {
  return habits.filter(habit => habit.deletedAt).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))[0];
}
function updateHabitUndo() {
  const removed = latestRemovedHabit();
  const banner = document.querySelector('.habit-undo');
  banner.hidden = readingHistory || !removed;
  if (removed) banner.querySelector('span').textContent = `Removed “${removed.name}”`;
}
function focusHabit(id) {
  const row = [...document.querySelectorAll('#habit-rows tr')].find(row => row.dataset.habitId === id);
  row?.querySelector('.habit-title').focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest' });
}
document.querySelector('#remove-habit').addEventListener('click', () => {
  if (readingHistory || !editingHabit) return;
  removeHabit(planningWeek, editingHabit.id);
  persist();
  renderHabits();
  habitEditor.close();
  document.querySelector('.habit-undo button').focus({ preventScroll: true });
});
document.querySelector('.habit-undo button').addEventListener('click', () => {
  if (readingHistory) return;
  const removed = latestRemovedHabit();
  if (!removed) return;
  restoreHabit(planningWeek, removed.id);
  persist();
  renderHabits();
  focusHabit(removed.id);
});
updateHabitUndo();
function positionHabitEditor() {
  if (!habitEditor.open || !habitAnchor) return;
  const rect = habitAnchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const width = viewport?.width || innerWidth;
  const height = viewport?.height || innerHeight;
  const w = habitEditor.offsetWidth;
  const h = habitEditor.offsetHeight;
  const y = rect.bottom + 8 + h <= top + height - 12 ? rect.bottom + 8 : rect.top - h - 8;
  habitEditor.style.left = `${Math.max(left + 12, Math.min(rect.left, left + width - w - 12))}px`;
  habitEditor.style.top = `${Math.max(top + 12, Math.min(y, top + height - h - 12))}px`;
}
function openHabitEditor(habit, button) {
  if (readingHistory) return;
  editingHabit = habit;
  habitAnchor = button;
  habitName.value = habit?.name || '';
  document.querySelector('#habit-editor-heading').textContent = habit ? 'Edit habit' : 'Add habit';
  document.querySelector('#remove-habit').hidden = !habit;
  saveHabit.textContent = habit ? 'Save' : 'Add';
  saveHabit.disabled = !habitName.value.trim();
  habitEditor.showModal();
  positionHabitEditor();
  habitName.focus();
  habitName.select();
}
habitName.addEventListener('input', () => { saveHabit.disabled = !habitName.value.trim(); });
document.querySelector('#habit-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!habitName.value.trim()) return;
  const habit = editingHabit
    ? renameHabit(planningWeek, editingHabit.id, habitName.value)
    : addHabit(planningWeek, habitName.value);
  persist();
  renderHabits();
  habitEditor.close();
  const row = [...document.querySelectorAll('#habit-rows tr')].find(row => row.dataset.habitId === habit.id);
  row.querySelector('.habit-title').focus({ preventScroll: true });
  row.scrollIntoView({ block: 'nearest' });
});
document.querySelector('#cancel-habit').addEventListener('click', () => habitEditor.close());
habitEditor.addEventListener('click', event => {
  const rect = habitEditor.getBoundingClientRect();
  if (event.target === habitEditor && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) habitEditor.close();
});
window.addEventListener('resize', positionHabitEditor);
window.visualViewport?.addEventListener('resize', positionHabitEditor);
window.visualViewport?.addEventListener('scroll', positionHabitEditor);
const editor = document.querySelector('#cell-editor');
const eventLabel = document.querySelector('#event-label');
let editingCell = null;
let editingSlot = null;
const wholeCell = document.querySelector('#whole-cell');
const wholeCellOption = document.querySelector('#whole-cell-option');
function slotRange(cell, kind) {
  if (kind === 'whole') return timeRanges[cell.timeIndex];
  const start = 6 + cell.timeIndex * 2 + (kind === 'bottom' ? 1 : 0);
  const format = hour => `${hour > 12 ? hour - 12 : hour}${hour < 12 ? 'am' : 'pm'}`;
  return `${format(start)}–${format(start + 1)}`;
}
function renderCell(cell) {
  const split = cell.record.split;
  cell.td.classList.toggle('split', split);
  cell.td.classList.toggle('whole-filled', !split && !!cell.record.whole);
  for (const slot of cell.slots) {
    slot.text = cell.record[slot.kind];
    const label = split ? slot.text : cell.record.whole;
    const visibleText = split || slot.kind === 'top' ? label : '';
    const words = slot.copy.querySelector('.words');
    if (words) words.textContent = visibleText;
    else slot.copy.textContent = visibleText;
    slot.button.classList.toggle('filled', split && !!slot.text);
    slot.button.setAttribute('aria-label', `${cell.day.day} ${slotRange(cell, slot.kind)}: ${label || 'empty'}`);
  }
}
function updateEditorRange() {
  const kind = !editingCell.record.split && wholeCell.checked ? 'whole' : editingSlot.kind;
  document.querySelector('#editor-heading').textContent = `${editingCell.day.day} · ${slotRange(editingCell, kind)}`;
}
wholeCell.addEventListener('change', () => { updateEditorRange(); positionEditor(); });
function positionEditor() {
  if (!editingCell || !editor.open) return;
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop || 0;
  const left = viewport?.offsetLeft || 0;
  const width = viewport?.width || innerWidth;
  const height = viewport?.height || innerHeight;
  const rect = editingSlot.button.getBoundingClientRect();
  const w = Math.min(310, width - 24);
  editor.style.width = `${w}px`;
  const h = editor.offsetHeight;
  const below = rect.bottom + 10;
  const y = below + h < top + height - 12 ? below : rect.top - h - 10;
  editor.style.left = `${Math.max(left + 12, Math.min(rect.left, left + width - w - 12))}px`;
  editor.style.top = `${Math.max(top + 12, Math.min(y, top + height - h - 12))}px`;
}
function openCellEditor(cell, slot) {
  if (readingHistory) return;
  editingCell = cell;
  editingSlot = slot;
  const text = cell.record.split ? cell.record[slot.kind] : cell.record.whole;
  eventLabel.value = text;
  wholeCell.checked = !cell.record.split;
  wholeCellOption.hidden = cell.record.split;
  document.querySelector('#clear-event').disabled = !text;
  updateEditorRange();
  editor.showModal();
  positionEditor();
  eventLabel.focus();
  eventLabel.select();
}
function saveCell(text, clear = false) {
  const cell = editingCell;
  cell.record = writeScheduleEntry(planningWeek, cell.key, {
    half: editingSlot.kind,
    wholeCell: !cell.record.split && (clear || wholeCell.checked),
    text,
  });
  persist();
  renderCell(cell);
  editor.close();
  const focusTarget = cell.slots.find(slot => slot.kind === editingSlot.kind);
  focusTarget.button.focus({ preventScroll: true });
  measure();
}
document.querySelector('#schedule-form').addEventListener('submit', event => {
  event.preventDefault();
  saveCell(eventLabel.value.trim());
});
document.querySelector('#clear-event').addEventListener('click', () => saveCell('', true));
document.querySelector('#cancel-event').addEventListener('click', () => editor.close());
editor.addEventListener('click', event => { if (event.target === editor) {
  const rect = editor.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) editor.close();
} });
window.visualViewport?.addEventListener('resize', positionEditor);
window.visualViewport?.addEventListener('scroll', positionEditor);
window.addEventListener('resize', positionEditor);
const form = document.querySelector('#capture');
const thought = document.querySelector('#thought');
const add = document.querySelector('#add');
const draft = copies.find(({ copy }) => copy.id === 'draft-preview');
thought.addEventListener('input', () => {
  add.disabled = !thought.value.trim();
  draft.words.textContent = thought.value;
  measure();
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (readingHistory) return;
  const text = thought.value.trim();
  if (!text) return;
  const entry = { id: crypto.randomUUID(), text, priority: null };
  entries.unshift(entry);
  persist();
  renderTasks();
  thought.value = '';
  draft.words.textContent = '';
  add.disabled = true;
  measure();
  thought.focus();
});

function updateToday() {
  const today = localDate(new Date());
  document.querySelectorAll('.schedule-grid [data-date], .habit-grid [data-date]').forEach(cell => {
    const isToday = cell.dataset.date === today;
    cell.classList.toggle('today-column', isToday);
    if (cell.tagName === 'TH') {
      if (isToday) cell.setAttribute('aria-current', 'date');
      else cell.removeAttribute('aria-current');
    }
  });
}
function scheduleTodayRefresh() {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  setTimeout(() => { updateToday(); scheduleTodayRefresh(); }, midnight.getTime() - Date.now() + 100);
}
scheduleTodayRefresh();
function measure() {
  updateToday();
  const borderedPanel = panels.find(surface => !surface.classList.contains('is-compact'));
  const border = parseFloat(getComputedStyle(borderedPanel).borderLeftWidth) * 2;
  const navSize = Math.max(44, Math.min(64, Math.round(stage.clientWidth * .12)));
  stage.style.setProperty('--nav-size', `${navSize}px`);
  const width = stage.clientWidth - (zoomedOut ? 0 : navSize) - border;
  const height = stage.clientHeight - (zoomedOut ? 0 : navSize * 2) - border;
  for (const surface of document.querySelectorAll('.sheet')) {
    surface.style.setProperty('--sheet-width', `${width}px`);
    surface.style.setProperty('--sheet-height', `${height}px`);
  }
  layoutPanels(navSize);
  // Offset coordinates are untransformed, so measurements work mid-animation too.
  for (const { copy, words, shapes } of copies) {
    shapes.replaceChildren();
    const lines = [];
    const range = document.createRange();
    // Range rectangles are in screen coordinates. Undo the current sheet scale.
    const surface = words.closest('.schedule-grid') || words.closest('.sheet');
    const scale = surface.getBoundingClientRect().width / surface.offsetWidth;
    const parentRect = shapes.getBoundingClientRect();
    range.selectNodeContents(words);
    for (const rect of range.getClientRects()) {
      if (!rect.width) continue;
      lines.push({ x: (rect.left - parentRect.left) / scale, y: (rect.top - parentRect.top) / scale, w: rect.width / scale, h: rect.height / scale });
    }
    if (lines.length && copy.matches('.entry .copy, .priority-row .copy')) {
      const first = lines[0];
      first.w = Math.max(...lines.map(line => line.w));
      first.y = (shapes.offsetHeight - first.h) / 2;
      lines.splice(1);
    }
    for (const line of lines) {
      const shape = document.createElement('span');
      shape.className = 'shape';
      const h = Math.max(6, line.h * .48);
      Object.assign(shape.style, { left: `${line.x}px`, top: `${line.y + (line.h - h) / 2}px`, width: `${line.w}px`, height: `${h}px` });
      shapes.append(shape);
    }
  }
}

let activeView = 'brain-dump';
let zoomedOut = true;
const corners = { 'brain-dump': [0, 0], priorities: [1, 0], schedule: [0, 1], habits: [1, 1] };
function layoutPanels(size) {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const [ax, ay] = corners[activeView];
  const clusterX = ax ? 0 : w - 2 * size;
  const clusterY = ay ? 0 : h - 2 * size;
  for (const surface of panels) {
    const [x, y] = corners[surface.id];
    let rect;
    if (zoomedOut) rect = [x * w / 2, y * h / 2, w / 2, h / 2];
    else if (surface.id === activeView) rect = [ax * size, ay * size, w - size, h - size];
    else rect = [x * (w - size), y * (h - size), size, size];
    Object.assign(surface.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
  }
  cornerNav.style.transform = `translate(${clusterX}px, ${clusterY}px)`;
}
function updateView() {
  stage.dataset.active = activeView;
  stage.classList.toggle('overview', zoomedOut);
  document.body.classList.toggle('showing-overview', zoomedOut);
  document.querySelector('#history-launcher').hidden = readingHistory || !zoomedOut || !!loadError;
  cornerNav.hidden = zoomedOut;
  overviewButton = navSquares.find(button => button.dataset.screen === activeView);
  for (const button of navSquares) {
    const current = button.dataset.screen === activeView;
    const label = current ? 'Show all four screens' : `Open ${viewNames[button.dataset.screen].toLowerCase()}`;
    button.setAttribute('aria-label', label);
    button.title = current ? 'Show all four screens' : viewNames[button.dataset.screen];
  }
  form.inert = zoomedOut || activeView !== 'brain-dump';
  for (const surface of panels) {
    const compact = !zoomedOut && surface.id !== activeView;
    const navigable = zoomedOut;
    surface.inert = compact;
    if (compact) surface.setAttribute('aria-hidden', 'true');
    else surface.removeAttribute('aria-hidden');
    surface.classList.toggle('is-mini', zoomedOut);
    surface.classList.toggle('is-compact', compact);
    surface.querySelector('.sheet').inert = zoomedOut || compact;
    if (navigable) {
      surface.tabIndex = 0;
      surface.setAttribute('role', 'button');
      surface.setAttribute('aria-label', `Open ${viewNames[surface.id].toLowerCase()}`);
      surface.title = viewNames[surface.id];
    } else {
      surface.removeAttribute('tabindex');
      surface.removeAttribute('role');
      surface.setAttribute('aria-label', viewNames[surface.id]);
      surface.removeAttribute('title');
    }
  }
  document.querySelector('.schedule-board').inert = zoomedOut || activeView !== 'schedule';
  document.querySelector('.habit-board').inert = zoomedOut || activeView !== 'habits';
  measure();
}
function openView(id) {
  if (zoomedOut) cornerNav.classList.add('nav-enter');
  else {
    cornerNav.classList.remove('nav-enter');
    cornerNav.getBoundingClientRect();
  }
  activeView = id;
  zoomedOut = false;
  updateView();
  overviewButton.focus({ preventScroll: true });
}
function showOverview() {
  cornerNav.classList.remove('nav-enter');
  zoomedOut = true;
  for (const surface of panels) surface.querySelector('.sheet').scrollTop = 0;
  updateView();
  document.getElementById(activeView).focus({ preventScroll: true });
}
navSquares.forEach(button => button.addEventListener('click', () => {
  if (button.dataset.screen === activeView) showOverview();
  else openView(button.dataset.screen);
}));
panels.forEach(surface => {
  const navigate = () => {
    if (zoomedOut) openView(surface.id);
  };
  surface.addEventListener('click', navigate);
  surface.addEventListener('keydown', event => {
    if (event.target === surface && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault(); navigate();
    }
  });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !historyDialog.open && !taskEditor.open && !editor.open && !priorityPicker.open && !habitEditor.open && !weekDialog.open && !zoomedOut) showOverview();
});
const historyDialog = document.querySelector('#history-dialog');
document.querySelector('#history-description').textContent = archivedWeeks.length
  ? 'Finished weeks are saved here for reading.'
  : 'No finished weeks yet. When you finish a week, it will appear here. To finish your active week, tap the dates in Schedule or Habit tracker.';
function navigateWeek(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('week', id);
  else url.searchParams.delete('week');
  location.assign(url.href);
}
function openHistory() {
  if (weekDialog.open) weekDialog.close();
  historyDialog.showModal();
}
for (const savedWeek of archivedWeeks) {
  const row = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = weekLabel(savedWeek);
  if (savedWeek.id === archivedWeek?.id) button.setAttribute('aria-current', 'true');
  button.addEventListener('click', () => navigateWeek(savedWeek.id));
  row.append(button);
  document.querySelector('#history-list').append(row);
}
document.querySelector('#history-launcher').addEventListener('click', openHistory);
document.querySelector('#week-history').addEventListener('click', openHistory);
document.querySelector('#close-history').addEventListener('click', () => historyDialog.close());
historyDialog.addEventListener('close', checkWeek);
document.querySelector('#return-to-active').addEventListener('click', () => navigateWeek(null));
document.querySelector('#archive-dates').addEventListener('click', openHistory);
if (readingHistory) {
  document.querySelector('#archive-bar').hidden = false;
  const start = dateFromKey(archivedWeek.startDate);
  const end = dateFromKey(archivedWeek.endDate);
  const numericDate = (date, year) => date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', ...(year ? { year: '2-digit' } : {}) });
  document.querySelector('#archive-dates').textContent = `${numericDate(start, start.getFullYear() !== end.getFullYear())}–${numericDate(end, true)}`;
  document.querySelectorAll('.week-dates').forEach(button => { button.title = 'Choose a finished week'; });
}
const weekDialog = document.querySelector('#week-dialog');
const weekHeading = document.querySelector('#week-heading');
const weekDates = document.querySelector('#week-dialog-dates');
const weekMessage = document.querySelector('#week-message');
const weekConfirm = document.querySelector('#week-confirm');
const weekCancel = document.querySelector('#week-cancel');
const launcher = document.querySelector('#start-week-launcher');
let promptMode = null;
let dismissedPrompt = null;
stage.inert = !planningWeek || !!loadError;
launcher.hidden = !!planningWeek || !!loadError;
function promptKey(mode) { return `${mode}:${plannerState.activeWeekId}:${calendarWeek().startDate}`; }
function showWeekDialog(mode) {
  if (readingHistory || historyDialog.open || taskEditor.open || editor.open || priorityPicker.open || habitEditor.open || weekDialog.open) return;
  launcher.hidden = true;
  promptMode = mode;
  const week = activeWeek(plannerState);
  document.querySelector('#week-error').textContent = '';
  if (mode === 'error') {
    weekHeading.textContent = 'Could not load your planner';
    weekDates.textContent = '';
    weekMessage.textContent = 'Your saved data has been left untouched. Reload to try again.';
    weekConfirm.textContent = 'Reload';
    document.querySelector('#week-history').hidden = true;
    weekCancel.hidden = true;
  } else {
    document.querySelector('#week-history').hidden = false;
    const starting = mode === 'start';
    weekHeading.textContent = starting ? 'Start your week?' : 'Finish this week?';
    weekDates.textContent = weekLabel(starting ? calendarWeek() : week);
    weekMessage.textContent = starting
      ? 'Ready to begin? Your brain dump and schedule will start empty, and your habits will have fresh fill-ins.'
      : `Your week will be saved. ${weekPrompt(plannerState) === 'finish' ? `The current calendar week is ${weekLabel(calendarWeek())}. ` : ''}You can then start a new week.`;
    weekConfirm.textContent = starting ? 'Start week' : 'Finish week';
    weekCancel.textContent = starting ? 'Not yet' : 'Keep editing';
    weekCancel.hidden = false;
  }
  weekDialog.showModal();
}
function checkWeek() {
  updateToday();
  if (readingHistory || historyDialog.open) return;
  if (loadError) { showWeekDialog('error'); return; }
  const mode = weekPrompt(plannerState);
  if (mode && dismissedPrompt !== promptKey(mode)) showWeekDialog(mode);
}
function dismissWeek() {
  if (promptMode === 'error') return;
  dismissedPrompt = promptKey(promptMode);
  weekDialog.close();
  launcher.hidden = !!activeWeek(plannerState);
}
weekCancel.addEventListener('click', dismissWeek);
weekDialog.addEventListener('cancel', event => { event.preventDefault(); dismissWeek(); });
weekConfirm.addEventListener('click', () => {
  if (promptMode === 'error') { location.reload(); return; }
  const next = promptMode === 'start' ? startWeek(plannerState) : finishWeek(plannerState);
  if (persist(next)) location.reload();
});
launcher.addEventListener('click', () => showWeekDialog('start'));
document.querySelectorAll('.week-dates').forEach(button => button.addEventListener('click', () => {
  if (readingHistory) openHistory();
  else if (planningWeek) showWeekDialog('finish');
}));
window.addEventListener('pageshow', checkWeek);
window.addEventListener('focus', checkWeek);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkWeek(); });
taskEditor.addEventListener('close', checkWeek);
editor.addEventListener('close', checkWeek);
priorityPicker.addEventListener('close', checkWeek);
habitEditor.addEventListener('close', checkWeek);
new ResizeObserver(measure).observe(stage);
await document.fonts.ready;
updateView();
// Paint the initial four-up layout directly; animate subsequent navigation.
stage.getBoundingClientRect();
stage.classList.add('ready');

checkWeek();
