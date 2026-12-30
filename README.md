# Relay · Medical equipment downtime tracker

[![Relay tests](https://github.com/varaddeshpande50-sudo/relay-medical-equipment-downtime-tracker/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/varaddeshpande50-sudo/relay-medical-equipment-downtime-tracker/actions/workflows/tests.yml)

Relay is a local Python and SQLite web app that logs equipment faults, tracks repairs, and calculates how many working hours each device was unavailable. It also tracks potential recall matches for staff to review.

## 33-second demo

![Relay demo: report a monitor fault, mark repairs complete, and verify five working hours lost across two overlapping reports](docs/relay-demo.gif)

*Earlier dashboard with fictional equipment and events. [View a static overview](docs/overview.png) instead.*

**Why the calculation matters:** two reports on one monitor, 09:00–12:00 and 11:00–14:00, mean **five working hours lost, not six**. Relay counts the shared hour once, and the monitor stays unavailable until both reports are closed.

## Run locally

In the project folder, run this with **Python 3.12 or 3.13**. Only PDF downloads need an extra package.

```sh
python app.py
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). On Windows, try `py app.py` if `python` isn't recognised. Keep the terminal open while using the app and press Ctrl+C to stop it.

Use fictional data for this **portfolio demo**. Keep the desktop app on this computer. It has no user accounts.

### PDF reports

Install the PDF dependency once using the same Python environment that runs Relay.

```sh
python -m pip install -r requirements.txt
```

Choose **Maintenance → Maintenance PDF** for a fleet report or **Equipment → History → Maintenance PDF** for one device. Select 7, 30 or 90 days and press **Download PDF**. The first section shows today's service plans and the latest known service dates. The second lists work completed in the selected period, including notes. Reports are generated locally when requested.

### Scan with a phone

1. Connect the computer and phone to the same trusted private Wi-Fi. Use only fictional data. The optional viewer uses unencrypted HTTP and its PIN does not encrypt traffic.
2. Stop Relay with Ctrl+C and restart it with `python app.py --mobile`. Keep any existing `--db` option. If automatic address selection fails or chooses the wrong adapter, specify the computer's Wi-Fi IPv4 address, for example `python app.py --mobile 192.168.1.23`.
3. On the computer, open **Equipment → QR label**. Use the new phone label. Earlier local labels point to the computer that scans them.
4. Scan with the phone's camera, open the link and enter the eight-digit PIN shown in the Relay terminal. The read-only page shows that device's status, next service, faults, repair updates and service history.

The desktop app stays on `127.0.0.1`. The separate phone viewer uses port 8766 by default. Use `--mobile-port` to select another port. A change of Wi-Fi address or port requires new labels. The PIN changes each time Relay starts. Stop the server to end phone access, then run `python app.py` to return to desktop-only mode. Never forward these ports to the internet.

## Try it in five minutes

- **Overview** shows availability, open outages, service reminders and lost working hours. Choose 7, 30 or 90 days. Move over the line chart, drag on touchscreens, or focus it and press arrow keys to inspect a date. **Dark mode** saves the dashboard theme in this browser.
- **Service calendar** opens the next three scheduled devices. The **device status board** filters by Working, In repair and Down. Open any device for history. Below the board, choose a downtime bar to inspect a device or view recent activity.
- **Down-device alerts** show current issues. Expand **View repairs** on Overview to update a repair or mark a fault fixed. Other pages also include a scrolling live status bar. The app checks for changes every 30 seconds while visible.
- **Overview → Export CSV** downloads a report for all devices, including those with zero downtime. Choose 7, 30, or 90 days beside the button. The file includes asset tag, equipment name, location, current status, open fault count, minutes and hours lost, period start and the local time of export. Open faults are recalculated at download time. For precise totals in Excel, sum **Minutes lost** and divide by 60. Each **Hours lost** value is rounded to two decimal places.
- **Recalls** checks every device against medical device recalls. Choose **India** or **USA** first (switch any time from the top bar).
  - Add each device's manufacturer, model and (optionally) serial number. **Add details** edits all devices in one table.
  - **Your equipment** lists matching recalls per device: *Serial/lot listed*, *Model match*, or *Same maker & device type*. Each shows its class (I serious, II moderate, III low) and, for India, whether the recall's distribution includes India or is worldwide.
  - **Affects this device** records the decision and can take the device out of service, which logs a fault so the outage counts as downtime. **Not our device** dismisses the match. **Change** undoes either.
  - **India notices** (USA: **Manufacturer notices**) records CDSCO alerts and manufacturer field safety notices, since CDSCO publishes no data feed. Each notice is matched against every device and links to CDSCO and MvPI.
  - **Latest FDA recalls** shows the 30 newest US FDA device recalls, with search, class filter and an "only recalls that may reach India" filter.
- **Maintenance → Schedule service** sets a due date for a device. Leave the repeat interval blank for a single visit, or set a number of calendar days between services. The default reminder starts seven days before the due date. Set it to zero to wait until the due date.
- **Overview** and the **Maintenance** badge show in-app reminders while Relay is open. Maintenance lists overdue devices first. Use **Edit plan** to change or cancel reminders and **Log service** to record the completion date and work performed. Repeating plans count from the actual completion date. Logging service leaves any open faults and downtime unchanged. Open a device's history to see its service records.
- **Equipment → QR label** previews a printable label with the device name, asset tag and a short code. **Save QR (SVG)** downloads the QR image alone. The link contains a random equipment code and the local server address. All label generation happens locally.
- **Equipment → Scan QR** opens the device's repair and service history. On the computer running Relay, use a USB scanner, paste the scanned link, type the printed code or choose **Use camera** if your browser supports QR detection. Camera frames stay on the device. Use phone mode above for direct scans from a different device. The in-app scanner and printed code still work with the same database.
- **Equipment → Add equipment** creates a device with a unique asset tag. Two devices can share a model name.
- **Report a problem** records when a device went out of service and what is wrong with it. A device may have several open reports.
- **Update repair** (Event log) lets you choose a report, record progress, or mark it restored. **Mark fixed** on the alert or status board does the same in one step. Each update stays in that report's history.
- **Equipment → History** shows the device's fault reports, their repair updates, and a shortcut to update a particular fault.
- **History → Correct time** lets you amend a fault, progress update, or restoration with a reason. The history retains both times and when you saved the correction.
- **Overview → Edit hours** sets one daytime shift for each open weekday. Saving recalculates all periods with that weekly schedule, including past reports.
- **Project guide** includes an interactive timeline. Slide the second fault report along the working day and watch the shared hours and total change.

Dashboard cards and guide sections ease into view as you scroll. The interface follows your device's reduced-motion setting: the status bar stops scrolling (swipe it instead) and nothing flashes.

First launch creates eight fictional devices, three example service plans and sample events in `data/clinic.sqlite3`. Restarting the app reopens the same file. Existing databases receive stable equipment codes on startup and keep their records without adding example service plans. To practice with a separate, empty database, use a new filename:

```sh
python app.py --empty --db data/practice.sqlite3 --port 8767
```

`--empty` controls the first initialization of a database. Existing records persist across launches.

## Where the numbers come from

| What you see | Origin | What it measures |
| --- | --- | --- |
| Eight starter devices and their first events | Fictional examples written in `demo.py`. Dates are placed on weekdays near first launch. | Practice scenarios for repairs, overlaps, and open reports |
| Faults and repairs you enter | Local forms saved in SQLite | Reported events for the physical device you select |
| Working hours lost | Python calculation over the local event times and clinic schedule | Lost scheduled time per asset in the chosen period |
| FDA recalls | Public U.S. FDA device enforcement API, updated weekly | Recall reports with firm, product, classification, reason, affected codes, distribution, and status |
| Recall notices | Entered by your team from CDSCO alerts or manufacturer notices | The same fields, matched to your devices |
| Recall decisions | Your team's *Affects this device* / *Not our device* choices, saved in SQLite | Which recalls apply to which asset |

For a register based entirely on your own observations, start a new empty database using the command above. A direct equipment connection would require an authorized clinic maintenance feed with asset IDs, outage starts, and restoration times.

Recall checks run in `recalls.py`. For each device the Python server asks openFDA for recalls by that manufacturer that name the model or serial, plus recalls of the same device type from the last three years. It then confirms each match locally. Only manufacturer, model, serial number and device type words are sent to api.fda.gov. Asset tags, locations and fault notes are never sent. Answers are cached for 30 minutes, and **Check now** bypasses the cache. When openFDA is unreachable, the page says so and still matches your recorded notices. [FDA dataset description](https://open.fda.gov/apis/device/enforcement/) · [CDSCO medical device alerts](https://cdsco.gov.in/opencms/opencms/en/Medical-Device-Diagnostics/Medical-Device-Diagnostics/)

A recall match is a prompt to check, not a verdict. Always confirm affected models, serial and lot ranges against the official notice.

## What counts as downtime?

The starter clinic works Monday through Friday from 09:00 to 17:00. Each device starts losing time when its first fault opens. Overlapping reports share the same minutes. A restoration ends the selected report. Devices with other open reports keep accumulating downtime during working hours.

The reporting window includes today and the preceding 6, 29, or 89 calendar days. The end of the window is the current time. Changing this window affects lost hours and their ranking. Availability and the activity log always reflect the full event history. The dashboard refreshes every 30 seconds while visible and after saves.

The app uses the server computer's local wall clock and whole minutes. Each database stores its own weekly schedule. The default is defined in `downtime.py`. This starter assumes one clinic, one time zone, daytime shifts, and a repeating weekly calendar. Holiday closures and effective-dated schedules would need additional calendar data. The local development server binds to the loopback interface and has no user accounts.

## Learn the implementation

Start with the [illustrated beginner workbook (PDF)](docs/learning-guide.pdf). It was written for an earlier version: its screenshots predate the status bar, alerts and Recalls page, and its **Log fault** / **Log repair** buttons are now **Report a problem** / **Update repair**. The steps are otherwise the same. Follow one monitor through a repair, fix its restoration time, configure Saturday hours, and run the tests. For more code examples and database queries, open [the guided walkthrough](LEARN.md).

| File | What you can learn |
| --- | --- |
| `static/index.html` | Page structure, navigation, and the shared dialog |
| `static/style.css` | Responsive cards, tables, and chart layout |
| `static/dashboard.js` and `static/dashboard.css` | Interactive daily chart, service calendar and dashboard themes |
| `mobile.py` and `static/mobile.css` | Separate PIN-protected, read-only equipment history |
| `reports.py` | PDF schedule, completed service log and pagination |
| `static/equipment.js` | Maintenance controls, QR labels and local scanning |
| `maintenance.py` | Reminder dates, recurring plans and service history |
| `labels.py` | Offline QR generation for local equipment links |
| `static/ui.js` | Forms, JSON requests, filtering, charts, and detail views |
| `app.py` | HTTP routing, validation, transactions, and dashboard queries |
| `clinic.py` | Weekly schedule validation and audited timestamp corrections |
| `schema.sql` | Tables, relationships, constraints, and indexes |
| `downtime.py` | Interval merging and working-calendar arithmetic |
| `demo.py` | Creating related example records on the first run |
| `tests/test_tracker.py` | Checking behavior with fixed times and temporary databases |

## Run the tests

```sh
python -m unittest discover -s tests -v
```

The GitHub Actions workflow runs the suite on pushes and pull requests. Install the PDF dependency above to include the PDF generation test locally.

## Roadmap

| Improvement | Where to start | How to verify it |
| --- | --- | --- |
| Account for clinic holidays | Store dated closures in `schema.sql` and apply them in `downtime.py`. | A fault from Monday 09:00 to Tuesday 17:00 counts as eight hours when Monday is a holiday and Tuesday has a 09:00–17:00 shift. |
| Preserve historical working hours | Give schedule changes an effective date in `clinic.py` and persist each version. | A new Saturday shift changes downtime from its effective date onward. Earlier reports keep their original totals after a restart. |

To contribute, pick one row, create a branch, and include the verification case in your pull request. Run the test command above. Use the fictional demo fleet for screenshots and examples.

## License

Relay is released under the [MIT License](LICENSE). You may use, change and share it, including in your own hospital or clinic, as long as the license notice stays with the code. It comes with no warranty: recall matches and downtime figures support staff decisions and do not replace official notices or clinical judgement.
