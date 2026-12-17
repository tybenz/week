# Weeksheet

A local weekly planner with four screens: Brain dump, Priorities, Schedule, and Habit tracker.

```sh
npm run dev
```

Open http://localhost:4173. The top spacer bar has four colors in screen order: Brain dump (yellow), Priorities (blue), Schedule (red), and Habit tracker (purple). The selected segment has full color with a subtle grid of translucent gray 2px squares with 2px gaps, while the others are muted. Swipe left for the next screen or right for the previous screen, wrapping around at either end. Tap a segment to jump directly, or focus the bar and use arrow keys, Home, or End. Screens slide horizontally, respect reduced-motion preferences, and retain their own scroll positions. Vertical scrolling and editing text do not navigate; swiping across a cell does not activate it. Past weeks remains available at the bottom.

## Week lifecycle and storage

The app asks before starting a Sunday–Saturday planning week. Dates come from the device’s local calendar. If the active week differs from the calendar week on launch or resume, the app asks whether to finish it. Keep editing dismisses that prompt for the current visit; a reload asks again. Tap the dates in Schedule or Habit tracker to finish manually. Finishing preserves the week and offers to start the current calendar week, skipping unused intervening weeks. New weeks have empty brain dump and schedule data, and retain habit titles with empty fill-ins.

State is kept in memory and saved to localStorage under `weeksheet.planner.v1` after each confirmed change. Saved data includes finished weeks, captured thoughts, schedule cell modes and labels, and habit fill colors. Unreadable saved data is left untouched; failed writes show a retry notice. This is device-local persistence, not backup or sync. Install/offline PWA packaging and the remaining entry workflows are separate work.

Past weeks appears below every screen and in the week dialog, including when no weeks have been finished yet. An empty history explains how to finish a week. Choose a saved week, newest first, to browse its four screens read-only with the same navigation. A compact bottom bar shows Back to planner, numeric dates, and a muted Read only label on every screen; tap its dates to choose another finished week. Reloading keeps the selected archive open without changing the active week or showing rollover prompts. Past weeks remain accessible before starting a new week. Archives hide capture, add-habit, and Undo controls and disable task, schedule, and habit edits.

## Entry behavior

Capture thoughts in the top row with Enter or Add. Thoughts have stable IDs and an optional priority. Tap a thought’s left color cell to open the four-way priority picker. Choose a priority to update both screens immediately, or Clear to remove the assignment while keeping the thought. Assignments persist across reloads. Priorities groups assigned items as purple 10X!!, red 2X!!, blue 10X, and yellow 2X. Unassigned thoughts do not appear there.

Tap task text in either Brain dump or Priorities to edit it, check Done, or Remove it. Saving updates both lists; completed tasks stay in position with muted, crossed-out text. Cancel leaves the task unchanged. Removal hides the task from both lists, with Undo available in either screen even after reload. Undo restores its text, priority, completion, and original position. Existing saved tasks remain compatible.

Schedule has seven Sunday–Saturday columns and two-hour rows from 6am–8pm. Empty cells are white; entries inherit a decorative color from their day. Tap either half of a cell to create or edit an entry. On an unsplit cell, Whole cell starts checked; uncheck it to use only the tapped hour. Saving with it unchecked permanently splits the cell. Split cells open the same editor for each half without the whole-cell option. A split stays split after both halves are cleared and after reload. Halves have no dividing border. Event labels are 8px; time labels are 12px.

Habit tracker initially has six titles: Run, Write, Read, Garden, Walk, Stretch. Tap a cell to fill or clear it. New fills cycle through yellow, blue, red, purple, mint, orange, and green, with a random starting position for each week. All habit rows share the sequence. The next position is saved across reloads; clearing a fill does not advance it. Existing fill colors stay unchanged. Tap a habit title to rename it without changing its fill-ins or row position. The empty bottom row has a plus button for adding a named habit with seven blank days. There is always exactly one add row; it is not saved as a habit. Names and ordering persist, and titles carry into the next planning week.

Tap a habit title to open Edit habit, where you can change its name or Remove it. Remove hides the row and offers Undo above the grid; Undo survives reloads and restores the original position and all fill colors. Removed habits stay recoverable during the active week, remain hidden in its finished archive, and do not carry into the next week. The add row always remains available.

## Design

Schedule and Habit tracker mark the column matching today's local date with dark left and right edges, including its header and the habit add row. Empty cells and empty schedule halves have a light gray background; filled cells retain their colors. These cues refresh at midnight and on resume, and only appear when the displayed week contains today.

Square rectangles, dark internal grid rules, bright pastel cells, and Caecilia LT Pro. The font uses the installed Caecilia LT Pro 55 Roman through local lookup, with Georgia as a fallback. All screens share Schedule’s padding and header bounds; outer screen and navigation borders are absent.

## Verification

```sh
npm test
```

Tests cover Sunday boundaries, year changes, DST, explicit week transitions, preserved archives, fresh-week contents, persisted state, corrupt data, storage failures, priority reassignment, task edits and completion, and persisted removal/restore without losing task identity or position. For local timezone coverage: `TZ=America/Los_Angeles npm test`.
