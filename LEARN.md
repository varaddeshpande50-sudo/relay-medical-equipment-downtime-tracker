# Learn Relay by following a repair

The [illustrated workbook](docs/learning-guide.pdf) walks through installation, the first repair, time corrections, a Saturday schedule and GitHub publishing. It shows an earlier version of the screens. Where it says **Log fault** or **Log repair**, use **Report a problem** or **Update repair**.

## 1. Start with a question you can check by hand

A monitor fails at 09:00 on a Monday. At 11:00 someone files a second report about the same monitor. One repair finishes at noon and the other at 14:00. How many working hours did the clinic lose?

| Time | Action | What should the screen show? |
| --- | --- | --- |
| 09:00 | Report problem A on the monitor | One device unavailable, one open report |
| 11:00 | Report problem B on the same monitor | One device unavailable, two open reports |
| 11:30 | Add a progress update to A | The monitor is in repair |
| 12:00 | Restore A | B is still open, so the monitor is out of service |
| 14:00 | Restore B | The monitor is available, with five working hours lost |

**Try it.** Start the separate practice database described in the README. Add a monitor with the tag `LAB-001`. Choose a past Monday in the last 30 days and enter the five events above. Use Equipment → History to pick the correct report when you log a repair. At the end, choose Last 30 days and check the monitor's hours. The activity log should contain two faults and three repair events.

## 2. Find the three parts of the app

**The browser handles interaction.** HTML gives the page its structure. CSS arranges the cards and adapts the navigation to a narrow screen. JavaScript responds to your clicks, gathers form fields, and redraws the dashboard.

**Python handles the rules.** A browser can send incomplete data, even when its form has required fields. The server independently checks the device, timestamp, note, and repair sequence before writing a record.

**SQLite remembers events.** SQLite stores tables in an ordinary file. Each form submission gets a database connection. After the app restarts, those rows are still there.

Follow one submission through the code:

1. In `static/ui.js`, find `form(action, chosen)`. Clicking **Report a problem** opens a dialog with equipment, start time, and description fields.
2. Find `document.addEventListener('submit', ...)`. It reads the form into a JavaScript object and calls `fetch` to send an HTTP POST. JSON is the text format shared by JavaScript and Python.
3. Find `create_app()` in `app.py`. It returns the function that receives each HTTP request. Python's built-in WSGI server supplies the method, path, and body. The route selects the operation. GET reads dashboard data and POST adds records.
4. Find `record()`. It validates the request and runs an SQL INSERT. The surrounding database context commits on success and rolls back on error. The browser receives HTTP 201 for a saved record or 400 with an explanation for an invalid entry.
5. After a successful save, `refresh()` requests `/api/dashboard?days=30` when the 30-day period is selected. Python reads the tables, calculates per-device minutes, and returns JSON. `render()` uses the result to update the screen.

For example, the fault form for equipment ID 1 could send this body to `POST /api/faults`:

```json
{
  "equipment_id": 1,
  "timestamp": "2024-04-01T09:00",
  "note": "Display stopped responding"
}
```

The timestamp represents clinic local time to the minute. This historical example appears in the event log whenever entered. For the dashboard exercise, choose a date inside the reporting window.

## 3. Understand the three equipment-tracking tables

| Table | One row represents | How it connects |
| --- | --- | --- |
| equipment | One physical asset | Its integer primary key identifies the device. Its unique asset tag is the label people recognize. |
| faults | One report of an outage | Its equipment_id foreign key identifies the affected device. |
| repairs | One update to a fault | Its fault_id foreign key identifies the report being updated. |

The small `workspace_info` table stores how a new database began. A demo database gets the label `demo` and an empty one gets `empty`. Older databases have no recorded origin. The dashboard labels their origin as unknown because a familiar asset name alone cannot prove who entered it.

A **primary key** identifies one row. A **foreign key** requires a corresponding row in another table. This lets multiple reports refer to the same device, and multiple repair notes refer to one report. Renaming a device in a future feature would only require changing its equipment row.

A repair update has a kind. `progress` adds information and leaves the report open. `restored` supplies its end time. A unique partial index in `schema.sql` allows at most one restoration for each fault. The server also checks that an update follows the fault and its earlier updates. A write transaction beginning with `BEGIN IMMEDIATE` keeps overlapping submissions from validating against the same stale state.

**Read the data yourself.** From the project folder, run `python` and enter the following. Use the filename of the database you practiced with.

```python
import sqlite3

db = sqlite3.connect("data/practice.sqlite3")
query = """
SELECT e.asset_tag, f.id, f.started_at, r.occurred_at AS restored_at
FROM faults AS f
JOIN equipment AS e ON e.id = f.equipment_id
LEFT JOIN repairs AS r ON r.fault_id = f.id AND r.kind = 'restored'
ORDER BY f.started_at
"""
for row in db.execute(query):
    print(row)
db.close()
```

The first JOIN pairs each report with its device. The LEFT JOIN preserves reports that still have no restoration. For those reports, Python prints `None` for the end time. The application uses SQL parameters such as `WHERE id=?` to pass form values separately from SQL instructions.

## 4. Derive the downtime calculation

Read `merged_intervals()` and `working_minutes()` in `downtime.py`. Each interval has a start and an end. The end is the instant when the device returns to service.

1. **Group by physical device.** Two different monitors can each lose an hour at the same time. Fleet downtime would then be two device-hours.
2. **Choose the report boundaries.** An open fault uses the current calculation time as its provisional end. This value is calculated on each read. Saving a repair update with kind `progress` leaves that end open.
3. **Clip to the selected window.** Use the later of the fault start and the window start, and the earlier of the fault end and now. Skip empty intersections. This includes a fault that began before the reporting window but continued into it.
4. **Sort and merge.** Sort the clipped intervals by start. If the next start falls within the current interval or touches its end, extend the end to the later of the two ends. Otherwise, begin a new interval. Taking the later end also handles reports nested inside longer reports.
5. **Intersect with clinic hours.** For every day touched by a merged interval, intersect it with that day's working shift. Add positive overlaps on working days. Convert the total to whole minutes.
6. **Rank the devices.** The API returns minutes per device. The overview sorts the devices by lost minutes and displays up to five with positive downtime. Displayed hours are rounded to two decimal places after the calculation.

In the monitor example, A covers three hours and B covers three. Both contain 11:00–12:00. After merging, a single interval runs from 09:00 to 14:00, giving five hours. A report on Friday from 16:00 through Monday 10:30 contributes one Friday hour and ninety Monday minutes, or 2.5 working hours.

**Try the function without the browser.** From the project folder, start Python and run:

```python
from datetime import datetime
from downtime import working_minutes

dt = datetime.fromisoformat
reports = [
    (dt("2024-04-01T09:00"), dt("2024-04-01T12:00")),
    (dt("2024-04-01T11:00"), None),
]
working_minutes(reports, dt("2024-04-01T00:00"), dt("2024-04-01T14:00"))
# 300 minutes
```

Move the final time to 15:00. The expected result becomes 360 minutes because the second report is still open. Change its end from `None` to 14:00 and try again. The result returns to 300.

## 5. Read the dashboard as two separate questions

**Which devices can the clinic use now?** A device is available when it has zero open reports. An open report with repair progress gives the device the In repair label. Otherwise, a device with an open report shows Out of service. The donut counts devices. The small open-fault count counts reports.

**Which device lost the most time in this period?** The first bar identifies the device with the most lost working hours. Equipment history and asset tags distinguish physical devices with similar names. Choosing a shorter period can change the leader. The period selector changes the hours in the equipment register as well.

## 6. See how a test catches a plausible mistake

Run `python -m unittest discover -s tests -v`. Open `tests/test_tracker.py`. Each test supplies inputs and an expected result. A mismatch raises an assertion error.

The arithmetic tests use fixed dates. This makes their answers repeatable on weekends and on future runs. The API tests create temporary database files, submit JSON through the same request handler the browser uses, and inspect the resulting state. They exercise duplicate asset tags, updates before fault onset, a second closure, and devices with overlapping reports.

**Schedule exercise.** Open Overview → Edit hours and extend Friday closing from 17:00 to 18:00. For a Friday 16:00 to Monday 10:30 outage, Friday now contributes two hours. The total increases from 150 to 210 minutes. The active schedule applies to every reporting period in that workspace.

**Correction exercise.** Start a Monday fault at 09:00 and restore it at 11:00. Open Equipment → History, choose Correct time beside the restoration, enter 14:00 and explain why. The device now shows five hours lost. The history retains the earlier timestamp, corrected timestamp, reason and edit time. In `clinic.py`, find `correct_time()` to see how the server validates event order and updates the event and audit trail in one transaction.

**Next small exercise.** Add a test for an outage entirely on Saturday. Start with Saturday 10:00–12:00 and a window covering the whole weekend. Under the default schedule, assert zero minutes. This is a small contribution you can commit independently with Git.

## 7. Explore the timeline and scroll animations

Open **Project guide** in the app. The purple interval runs from 09:00 to 12:00. The slider moves the green three-hour interval. Start it at 09:00 and both reports cover the same three hours. Move it to 11:00 and the two reports share one hour. Move it to 14:00 and a two-hour gap separates the reports. That gap was available time, so the total is six hours.

In `static/ui.js`, the slider's input event calls `updateLesson()`. For this example the second report always starts at or after 09:00. Its overlap with the first report is therefore `max(0, 12 - start)` hours. JavaScript moves the green bar along eight CSS grid columns, one for each working hour. The example runs in the browser. Dashboard totals use the general Python interval algorithm and the stored reports.

Scroll through the guide and find `observeSections()` in the same file. The browser's `IntersectionObserver` calls a function when a card enters the viewport. The function adds the CSS class `enter-view` and stops observing that card. A set remembers the cards already shown during this visit so refreshing the dashboard data can leave them still.

Find `@keyframes section-arrives` in `static/style.css`. The browser moves the card up ten pixels and increases its opacity over 420 milliseconds. The chart uses a second animation to grow its bars from the left. The media query `prefers-reduced-motion: no-preference` enables both effects only when the visitor's motion preference permits them. The content is readable before, during, and after animation.

## 8. Trace a real public record

Open **Recalls → Latest FDA recalls**, choose **Details** on one recall, then **Open FDA record**. Compare its recall number, firm, and product description with the original JSON. In each record, `report_date` gives its publication date.

In `recalls.py`, `device_searches()` builds the openFDA queries for one device: recalls by the same manufacturer that name its model or serial, and recalls of the same device type from the last three years. `match()` then re-checks every answer locally and labels it `serial`, `model` or `type`. `FDACache` keeps answers for 30 minutes. `recall_report()` adds the notices your team recorded and the decisions saved in `recall_reviews`. The tests in `RecallMatchingTests` show the rules on small examples. Change a model number in one test and watch the level change.

**Try it.** Note the working hours lost on Overview. On Recalls, choose **Not our device** for a match, then return to Overview: nothing changes, because a decision alone writes no fault. Now choose **Affects this device** with *Take the device out of service* ticked. That one action writes a fault row, so the outage starts counting. Only local reports supply outage intervals, and an open local fault can continue accumulating working minutes as time passes. To connect equipment telemetry in a future version, each incoming event would need a stable asset identifier, timestamp, event type, and an ID for recognizing repeat deliveries.

**Source.** The U.S. FDA publishes this dataset weekly and describes limits on interpreting recall status. Relay uses it as a reference for reading published records. [openFDA device enforcement reports](https://open.fda.gov/apis/device/enforcement/)
