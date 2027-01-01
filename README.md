# Relay · Medical equipment downtime tracker

[![Relay tests](https://github.com/varaddeshpande50-sudo/relay-medical-equipment-downtime-tracker/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/varaddeshpande50-sudo/relay-medical-equipment-downtime-tracker/actions/workflows/tests.yml)

Relay is a local Python and SQLite web app that logs equipment faults, tracks repairs, and calculates how many working hours each device was unavailable. Teams can assign repairs, follow critical deadlines, compare repair spending and review upcoming warranty and contract renewals. Relay also flags potential recall matches for review.

## 33-second demo

![Relay demo: report a monitor fault, mark repairs complete, and verify five working hours lost across two overlapping reports](docs/relay-demo.gif)

*Earlier dashboard with fictional equipment and events. [View a static overview](docs/overview.png) instead.*

**Why the calculation matters:** two reports on one monitor, 09:00–12:00 and 11:00–14:00, mean **five working hours lost, not six**. Relay counts the shared hour once, and the monitor stays unavailable until both reports are closed.

## Run locally

Use **Python 3.12 or 3.13**. Extract the ZIP and open a terminal in the folder containing `app.py`. If upgrading, stop Relay and back up `data/clinic.sqlite3` first. Use the same database path to keep your records. Relay adds the new tables and columns on startup.

```sh
python -m pip install -r requirements.txt
python app.py
```

Open [http://localhost:8765](http://localhost:8765). On Windows, use `py` for both commands if `python` is unavailable. Keep the terminal open while using Relay. Press Ctrl+C to stop it.

1. Enter the **first administrator setup code** printed in the terminal. Supply your name, email and a password of 12–256 characters. A database without users needs this step, even when it already contains equipment.
2. Use **Account → Manage users → Add user** to approve each additional email and assign a role. Only the first account can be created from the sign-in page.
3. Administrators can reset another user's password, change their role or disable their account. Saving access changes ends that user's sessions. Sessions expire after eight hours, or after seven days when **Stay signed in** is ticked. Anyone can change their own password under **Account → Change my password**. An administrator who forgets theirs can double-click **Reset Password** on the Relay computer. Use **Account → Sign out** when leaving a shared computer.

| Role | Access |
| --- | --- |
| Viewer | Read the dashboard, equipment history and recalls, download reports and request a phone PIN |
| Technician | Viewer access plus technician assignment, repair costs, vendor and coverage edits, equipment edits, fault priority and repairs, service plans, time corrections, notices and recall reviews |
| Admin | Technician access plus backup previews, manual snapshots, escalation settings, user management, the activity log, retirement, clinic hours, holidays, repair targets, bulk import and notice deletion |

**Account → Activity log** shows the latest 300 actions with names, emails, local times and affected records. Actions before the upgrade have no account attribution.

Use fictional data for this local portfolio demo. Anyone with direct access to the database file can read or modify its contents. Keep the database private and never publish it to GitHub.

### Landing page and Overview tabs

Signed-out visitors see Relay's own pages with four tabs: Equipment floor, Repairs, Checks and Service dates. The pictures use sample data. Four slides follow: Down, Repair, Checked and Ready, each with a 3D device. Everything loads from this computer. After the first sign-in on a computer, Relay opens the sign-in form directly. Scanned QR links also skip the welcome page. The Overview is split into sliding tabs: Summary, Devices, Downtime and Activity. Click a tab, use the arrow keys or swipe on a phone. **Customize** hides or reorders the blocks inside each tab.

The four slides are based on the Smoothie Slider prompt from [MotionSites](https://motionsites.ai/?prompt=smoothie-slider). The 3D devices are original. The font, Bricolage Grotesque, uses the SIL Open Font License 1.1.

### 3D equipment

**Overview → Devices** shows every department as a platform with its devices in 3D. Drag to turn, use the buttons to zoom, and click a device to see its status and act on it. The ring under each device shows its status. Up to 48 devices appear at once, unavailable ones first. The same pictures appear on every page and open the device when clicked. Each device's page has a model that turns.

Relay picks the picture from the device's name, for example "infusion", "ventilator" or "X-ray". Other names get a general equipment cart. The pictures show the device type, not the exact make and model. The models are drawn in `static/equipment3d.js` with [Three.js](https://threejs.org) r170 (MIT License), stored in `static/three.module.min.js`, so they work offline. Browsers without WebGL keep the simple icons.

### Menu and phone home

The menu has seven items. **Maintenance** holds the Maintenance, Calibration and Compliance tabs, and its number counts overdue actions. **Reports** holds Insights, Costs & coverage and Event log. Old links to these pages still work.

On phones, Overview starts with the number of working devices, then the most urgent device, **Report a problem** and **Shift handover**.

### Hindi

Choose **हिन्दी** beside the Light and Dark buttons. The choice is saved in that browser. Menus, pages, forms, dates and common faults change to Hindi. Device names, wards, notes, FDA text, the handover note, the project guide and PDFs stay as they are. Choosing a common fault saves it in English so that reports stay consistent. Ask a Hindi-speaking biomedical engineer to check the wording before hospital use.

### Daily helpers

- **Use instead** appears when a device is unavailable. It lists working devices of the same type, with idle ones first and devices with an overdue check last. Relay matches the type from the name, so staff must confirm that the device suits the patient.
- **Overview → Handover** writes a shift note with unavailable devices, service due in 7 days, repeat problems and low stock. Edit it, then copy it or open it in WhatsApp. WhatsApp receives the note only when you choose that button.
- **Report a problem** offers common faults for the device type and warns when the device already has an open report.
- **Repeat problem** marks a device reported 3 or more times in 90 days.

### Continue with Google

Password login works without Google. To turn on **Continue with Google** on Windows, double-click **Setup Google Login** (or run `python setup_google.py`). It opens Google's page, lists the steps, installs the `google-auth` package and saves your client ID in `data/google-client-id.txt`. Then double-click **Start Relay**.

In Google's console, register `http://localhost` and `http://localhost:8765` as authorized JavaScript origins, and add staff Gmail addresses under **Audience > Test users**. No client secret is needed. Setting `RELAY_GOOGLE_CLIENT_ID` in the terminal still works and takes precedence over the saved file.

Open Relay as `http://localhost:8765` for Google, because Google does not accept `127.0.0.1`. Only people an administrator has added can enter, and the first Google login links that account's Google identifier. Leave the password blank when adding a Google-only user. Keep a password-enabled admin for offline access.

### PDF reports

Choose **Maintenance → Maintenance PDF** for the active fleet or **Equipment → History → Device PDF** for one device. Select 7, 30 or 90 days and choose **Download PDF**. Print the downloaded file as needed. Reports include the service schedule, completed work for that period and reliability figures. Individual device reports also include fault and repair history.

### Read-only phone viewer

1. Connect the computer and phone to the same trusted private Wi-Fi. Use only fictional data. The optional viewer uses unencrypted HTTP and its PIN does not encrypt traffic.
2. Stop Relay with Ctrl+C and restart it with `python app.py --mobile`. Keep any existing `--db` option. If automatic address selection fails or chooses the wrong adapter, specify the computer's Wi-Fi IPv4 address, for example `python app.py --mobile 192.168.1.23`.
3. On the computer, open **Equipment → QR label**. Choose **Get phone PIN**. Use the phone label generated in this mode. Desktop labels point to the computer that scans them.
4. Scan with the phone's camera, open the link and enter the eight-digit PIN from the QR label dialog. The read-only page shows that device's status, next service, faults, repair updates and service history.

The desktop app stays on `127.0.0.1`. The separate phone viewer uses port 8766 by default. Use `--mobile-port` to select another port. A change of Wi-Fi address or port requires new labels. The PIN is valid once for that device for five minutes. A replacement PIN or signing out invalidates it. Stop the server to end phone access, then run `python app.py` to return to desktop-only mode. Never forward these ports to the internet.

## Advanced workspace

### Overview and navigation

- **Admin** opens with department trends and the highest equipment review score. **Technician** sees assigned work and urgent deadlines. **Viewer** sees the live device board first.
- Choose **Customize** to move sections, hide cards, switch between compact and spacious layouts or restore the default. Preferences and task filters are stored per account and workspace in this browser.
- **Full screen** isolates the status board. Press Escape or use **Exit full screen** to return. Use a viewer account on a shared display.
- Collapse the desktop sidebar with the menu button. On phones, **More** opens all pages. Search by device name, tag, model, serial number, department, vendor, part or report. Use Ctrl+K or / for search, T for tasks and N for a new fault outside input fields.

### Repair review and task board

Team approval is the default for both new and upgraded workspaces. Add a technician through **Account → Manage users** before trying a repair. Existing closed reports stay closed.

1. Choose **Tasks → Board**, **List** or **Split view**. Drag a report between New, In progress and Waiting for parts, or select **Move** on a phone. **Bulk assign** updates up to 200 reports together. A stale selection cancels the whole batch.
2. Open the report. Record progress, photos, costs and any parts used. The assigned technician can select **Sign off** to confirm completion, local checks and documentation, then record a summary. This is an account-attributed checklist, not a certified digital signature.
3. The device stays unavailable during Review. The admin can return the work with a reason or approve the signed report. **Mark fixed** lists all open reports and restores them together only after all are ready. Closing one report leaves other open reports unchanged. Submitted and returned checklists remain visible in device history.
4. For a single-user demonstration only, an administrator can choose **Tasks → Approval policy → Solo demo** to allow direct admin restoration. This setting is logged. Return to team mode to require sign-off again.

### Spare parts, documents and calibration

Admins create spare parts with a unique code, initial stock and reorder threshold. **Receive stock** adds supplies. Use **Use parts** on an open task to deduct available quantities. The overview and store highlight balances at or below the threshold. The stock history shows the most recent 100 movements. Part quantities and invoiced costs are tracked separately.

Open **Calibration** to enter a due date, reminder interval, optional completion date and certificate. Each entry supersedes the previous due date while preserving the history. Due and expired records appear on the overview. Calendar reminders do not themselves clear a fault or remove a device from use.

In device history, **Edit profile** stores department, purchase date, purchase price, replacement estimate and troubleshooting notes. **Upload manual** adds a document. Manuals and certificates accept PDF, JPEG or PNG up to 4 MiB. Photos accept JPEG and PNG. Signed-in users can download files. Uploads are stored with the SQLite records and included in backups. They are not malware-scanned. Use trusted fictional files only, without patient data.

### Insights and replacement comparisons

The heatmap groups active devices by current department, falling back to location. Cells show total scheduled hours lost by weekday in the selected window. Month-to-date totals compare with the equivalent elapsed part of the previous month, capped at its end. Counts include active devices only.

The review score ranges from 0 to 100. Two or more distinct outages earn 10 points per outage up to 40. An increase in working downtime over the preceding equal duration adds 30. Each ₹1,000 of repair costs in this window, rounded up, adds one point up to 30. The overview highlights scores of 40 or above. These are adjustable planning assumptions in `insights.py`, not clinical predictions or equipment safety ratings.

Select **Compare** for age, lifetime repair costs, service visits, purchase price and estimated replacement cost. Enter a repair quote to compare upfront spending. The calculation excludes future maintenance, resale, installation and downtime costs.

### Signed-in mobile reporting

First create the admin locally. Use a private IPv4 address belonging to the computer and a TLS certificate valid for that exact address and trusted on the phone. Keep the private key outside the project. For example, substitute your IP and file paths below.

```sh
python app.py --https-ip 192.168.1.23 --cert "/private/relay-chain.pem" --key "/private/relay-key.pem"
```

Use the printed HTTPS address on the computer and phone. This mode serves the account-protected application on the chosen private interface and does not start the separate HTTP viewer. Create fresh labels in this mode. Scanning a label opens the device after password sign-in. Set a password for staff with Google-only accounts before switching. The local Google configuration is for localhost. Never expose the demo server to the public internet.

- Sign in while connected and keep the page open. New fault and repair progress forms support photos and **Save offline**. If the connection fails, a submitted report is queued locally. Approvals, stock changes and calibration entries require a live connection.
- Open **Outbox** to inspect, retry or delete drafts. Relay resubmits on reconnection or on the next online sign-in to that same workspace and account. Each submission has a unique reference to prevent duplicate reports. An invalid or closed task stays in the outbox with the server's reason.
- The outbox uses the current browser's IndexedDB. Drafts and photos remain locally until synced or deleted. Use a private device. Clearing site data can erase unsent work. This feature does not cache the entire workspace or support a fresh sign-in offline.


### Compliance

**Compliance** collects everything that needs action, overdue items first.

- **Checks done on time** counts maintenance and calibration that fell due in the chosen period, plus any still outstanding. A calibration is on time when it is completed by the due date set in the previous entry.
- **Verify record** confirms that someone has seen the device and its details are right. New devices should be verified within 7 days.
- **Repair targets** set the hours allowed for High, Normal and Low faults. Critical faults keep the deadline in **Tasks → Critical alert settings**.
- **Why is it waiting?** records what an open repair needs: spare parts, a vendor visit, trained staff, or approval or budget. A task in *Waiting for parts* counts as spare parts until you choose another reason.
- **Mark idle** is for equipment that works but is not used. Its status stays *Working*.
- Warranties and service contracts appear here from 60 days before they end.
- **Equipment → Import** (admins) adds up to 300 devices from cells pasted from Excel or a CSV file. One bad row stops the whole import.

Calibration now sits beside Maintenance as a tab.

## Managing repairs and renewals

### Working hours by date

Use **Overview → Edit hours**. Choose **Effective from** first to load the shifts for that day, then adjust the hours. A saved version applies from that date up to the next version. Open **Schedule history and planned changes** to see the original schedule and all dated changes. Saving for an existing date replaces that version. Backdate only to correct earlier records.

For example, if Saturday opening begins on 1 August, July stays unchanged. CSV, PDF, the daily chart and reliability figures use the same dated calendar. On upgrade, the previous weekly schedule becomes the baseline. Relay cannot reconstruct schedules overwritten before the upgrade.

### Tasks and critical deadlines

1. An admin adds a Technician under **Account → Manage users**.
2. Choose a technician when reporting a fault or use **Tasks → Assign technician** later. Admins and technicians can reassign or unassign open faults. Disabling a technician or changing their role returns their unfinished tasks to **Unassigned**.
3. Technicians start on **My tasks** when opening Tasks. Other filters show all open, unassigned or overdue faults. Use **Update repair** for progress and **Sign off** to request admin review.
4. Admins can set **Tasks → Critical alert settings** from 1 to 168 elapsed hours. The default is four hours after the recorded fault start, including nights and holidays. Overdue flags disappear when resolved or downgraded. This local demo uses the server clock. Do not rely on it for emergency notification.

### Optional email notifications

The dashboard works without mail. To send alerts, set these environment variables in the server environment, restart Relay and enable email in **Critical alert settings**. Keep credentials outside the project and ZIP.

| Variable | Value |
| --- | --- |
| `RELAY_SMTP_HOST` | SMTP server with implicit TLS |
| `RELAY_SMTP_PORT` | Port, default 465 |
| `RELAY_SMTP_USER` | SMTP login |
| `RELAY_SMTP_PASSWORD` | Provider-issued credential |
| `RELAY_SMTP_FROM` | Sender address |

While the server runs, Relay checks about once a minute. Enabling mail also covers already overdue critical faults. Each active admin and the assigned technician receive separate messages with the report number and deadline. Delivery is recorded per recipient and fault. Failed attempts retry after 15 minutes, and the settings panel shows pending deliveries. Reassigning an overdue fault can notify the new owner. No mail is sent to vendor contacts.

### Costs & coverage

- Enter additional repair expenses in INR when saving an update. A bulk restoration records one charge for all listed faults, attached to one of the repair records. Enter a shared invoice once.
- Use **Equipment → History → Add cost** or **Edit cost** for late invoices or corrections. Enter the new total for that update. Amounts are stored in paise and counted on the repair date. A time correction moves the expense with the repair. Device history shows both the selected period and lifetime totals.
- **Costs & coverage** ranks active devices by repair spend over 7, 30 or 90 days. **Repeat failures** selects devices with at least two separate outages that started in that period. Overlapping reports count once.
- Use **Edit** on a device to store the vendor, contact, service contract number, warranty end and contract end. **Expired or due in 30 days** catches either renewal. These dates are independent of the repair period. Retired devices keep their records under Equipment.
- The CSV and maintenance PDFs include costs and expiry dates. CSV covers the active fleet even when a page filter is selected.

## Automatic backups and recovery

After first admin setup the running server creates one SQLite snapshot per local calendar day. It checks at startup and about once a minute. An admin can open **Account → Database backups** to take an extra snapshot, select an earlier file and preview its integrity and record counts. Manual backups do not replace the daily snapshot.

The default folder is `backups` next to the database, with a subfolder per workspace. A copy on the same disk cannot protect against disk failure. Choose a private folder on another drive with `--backup-dir` or `RELAY_BACKUP_DIR`. The command-line setting takes precedence. Relay leaves old snapshots in place. Review disk use periodically. Snapshots contain all account and clinic records, including password hashes. Protect the folder and restrict access. Session tokens and phone passes are removed.

```sh
python app.py --backup-dir "D:/RelayBackups"
```

To recover, copy the full path of a trusted snapshot. Use the following commands from the project folder, substituting that path. The target database must be a new file. Recovery will refuse to overwrite an existing database. The second command opens the recovered copy on a different port.

```sh
python app.py --restore "D:/RelayBackups/WORKSPACE/SNAPSHOT.sqlite3" --db data/recovered.sqlite3
python app.py --db data/recovered.sqlite3 --port 8767
```

Sign in with an account from the snapshot, inspect records, and review team access before using the recovered copy. Mail delivery is switched off in recovered copies. Use the same `--db` argument on subsequent starts to keep using that copy.

## Try it in five minutes

- **Overview** shows availability, open outages, service reminders and lost working hours. Choose 7, 30 or 90 days. Move over the line chart, drag on touchscreens, or focus it and press arrow keys to inspect a date. Select **Light**, **Dark** or **System** on any page. Relay remembers your preference in this browser.
- **Service calendar** opens the next three scheduled devices. The **device status board** filters by Working, In repair and Down. Open any device for history. Below the board, choose a downtime bar to inspect a device or view recent activity.
- The **unavailable summary** separates Down and In repair. A device with progress or an active repair stage on any open fault counts once as In repair. The rest with open faults count as Down. Expand **View repairs** on any page to see priorities and take action. The app checks for changes every 30 seconds while visible.
- **Overview → Export CSV** downloads a report for all active devices, including those with zero downtime. Choose 7, 30, or 90 days beside the button. The file includes asset tag, equipment name, location, current status, open fault count, minutes and hours lost, period start and the local time of export, along with availability, failures, MTTR and MTBF. Open faults are recalculated at download time. For precise totals in Excel, sum **Minutes lost** and divide by 60. Each **Hours lost** value is rounded to two decimal places.
- **Recalls** checks every device against medical device recalls. Relay is set up for hospitals and clinics in **India**.
  - Add each device's manufacturer, model and (optionally) serial number. **Add details** edits all devices in one table.
  - **Your equipment** lists matching recalls per device: *Serial/lot listed*, *Model match*, or *Same maker & device type*. Each shows its class (I serious, II moderate, III low) and, for India, whether the recall's distribution includes India or is worldwide.
  - **Affects this device** records the decision and can take the device out of service, which logs a fault so the outage counts as downtime. **Not our device** dismisses the match. **Change** undoes the review. It keeps the fault open and reuses it if you apply the same recall again. Record a repair separately to return the device to service.
  - **India notices** records CDSCO alerts and manufacturer field safety notices, since CDSCO publishes no data feed. Each notice is matched against every device and links to CDSCO and MvPI.
  - **Latest FDA recalls** shows the 30 newest US FDA device recalls, with search, class filter and an "only recalls that may reach India" filter.
- **Maintenance → Schedule service** sets a due date for a device. Leave the repeat interval blank for a single visit, or set a number of calendar days between services. The default reminder starts seven days before the due date. Set it to zero to wait until the due date.
- **Overview** and the **Maintenance** badge show in-app reminders while Relay is open. Maintenance lists overdue devices first. Use **Edit plan** to change or cancel reminders and **Log service** to record the completion date and work performed. Repeating plans count from the actual completion date. Logging service leaves any open faults and downtime unchanged. Open a device's history to see its service records.
- **Equipment → QR label** previews a printable label with the device name, asset tag and a short code. **Save QR (SVG)** downloads the QR image alone. The link contains a random equipment code and the local server address. All label generation happens locally.
- **Equipment → Scan QR** opens the device's repair and service history. On the computer running Relay, use a USB scanner, paste the scanned link, type the printed code or choose **Use camera** if your browser supports QR detection. Camera frames stay on the device. Use phone mode above for direct scans from a different device. The in-app scanner and printed code still work with the same database.
- **Equipment → Add equipment** creates a device with a unique asset tag. Two devices can share a model name. Open **History → Edit equipment** to change its name, tag or location. An admin can **Retire** a device after all faults are closed. Retirement permanently ends reminders and removes the device from active totals. Find its records and printable report under the **Retired** filter.
- **Report a problem** records when a device went out of service and what is wrong with it. Choose Critical, High, Normal or Low. Change priority from an open report in the device history.
- **Update repair** (Event log) records progress on one report. Admins use **Review & approve** after technician sign-off. **Mark fixed** lists every open report on the device. Enter the restoration time and repair note, then confirm all listed reports are resolved. If the list changes before saving, review it again. Each update stays in that report's history.
- **Equipment → History** shows the device's fault reports, their repair updates, and a shortcut to update a particular fault.
- **History → Correct time** lets you amend a fault, progress update, or restoration with a reason. The history retains both times and when you saved the correction.
- **Overview → Edit hours** sets one daytime shift for each open weekday. Choose the effective date before editing.
- **Overview → Holidays** lets admins add and remove full-day closures. The calendar excludes those dates from scheduled time and downtime. Service reminders still follow calendar dates.
- **Project guide** includes an interactive timeline. Slide the second fault report along the working day and watch the shared hours and total change.

Dashboard cards and guide sections ease into view as you scroll. The interface follows your reduced-motion preference.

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

The window covers today up to the current local minute and the preceding 6, 29 or 89 calendar days. Live device status uses all reports. Each date uses the weekly daytime schedule in effect then, excluding full-day holidays. The calculation assumes each active device was scheduled for the entire window. For retired devices the window ends at retirement.

### Reading the reliability figures

Overlapping or touching reports form one outage. Only scheduled working minutes count toward the durations. A dash in a report or a blank CSV cell means there is insufficient data.

| Figure | Calculation |
| --- | --- |
| Availability | 100 × (scheduled minutes − lost minutes) ÷ scheduled minutes |
| Average repair time (MTTR) | Total scheduled hours lost to outages that both started and finished in the window ÷ number of those outages |
| Average working time between failures (MTBF) | Scheduled uptime in hours ÷ number of distinct outages that began in the window |

For example, one four-hour outage in a 40-hour schedule gives 90% availability, four hours MTTR and 36 hours MTBF. An outage that began before the window still reduces availability during the window.

## Learn the implementation

Start with the [illustrated beginner workbook (PDF)](docs/learning-guide.pdf). It was written for an earlier version: its screenshots predate the status bar, alerts and Recalls page, and its **Log fault** / **Log repair** buttons are now **Report a problem** / **Update repair**. Use the setup and account instructions above first. Follow one monitor through a repair, fix its restoration time, configure Saturday hours, and run the tests. For more code examples and database queries, open [the guided walkthrough](LEARN.md).

| File | What you can learn |
| --- | --- |
| `auth.py` and `static/access.js` | Accounts, permissions, sessions and sign-in |
| `operations.py` and `static/workspace.js` | Equipment changes, holiday calendar, restoration and reliability |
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
| `clinic.py` | Effective dates, weekly schedules and audited time corrections |
| `dispatch.py` and `static/tasks.js` | Assignment, deadlines, expenses and vendor coverage |
| `workshop.py` and `insights.py` | Inventory, attachments, approval rules, department analytics and review scores |
| `static/studio.js` and `static/field.js` | Widgets, task board, account-scoped offline queue and phone forms |
| `jobs.py` and `backups.py` | Background email checks, automatic snapshots, previews and recovery |
| `schema.sql` | Tables, relationships, constraints, and indexes |
| `downtime.py` | Interval merging and working-calendar arithmetic |
| `demo.py` | Creating related example records on the first run |
| `tests/test_tracker.py` | Checking behavior with fixed times and temporary databases |

## Run the tests

```sh
python -m unittest discover -s tests -v
```

The GitHub Actions workflow runs the suite on pushes and pull requests. Install the PDF dependency above to include the PDF generation test locally. Desktop and mobile browser tests run when Google Chrome is on the executable path.

## License

Relay is released under the [MIT License](LICENSE). You may use, change and share it, including in your own hospital or clinic, as long as the license notice stays with the code. It comes with no warranty: recall matches and downtime figures support staff decisions and do not replace official notices or clinical judgement.
