# Relay · Medical equipment downtime tracker

[![Relay tests](https://github.com/varaddeshpande50-sudo/relay-medical-equipment-downtime-tracker/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/varaddeshpande50-sudo/relay-medical-equipment-downtime-tracker/actions/workflows/tests.yml)

Relay is a local Python and SQLite web app that logs equipment faults, tracks repairs, and calculates how many working hours each device was unavailable. Teams can assign repairs, follow critical deadlines, compare repair spending and review upcoming warranty and contract renewals. Relay also flags potential recall matches for review.

## Relay Enterprise 4.0

### Upgrade and setup

Stop the previous instance and make a copy of the database **and its complete .branches folder**. Test on copies before upgrading the originals. Install `python -m pip install -r requirements.txt` for PDF and Excel delivery, then run `python app.py --db PATH` with the same local database path. The command-line server upgrades the main database and existing branch databases on startup. Restore both backups together with the previous code to roll back. Use a single running Relay instance and set the server and staff devices to hospital time.

Relay provides local operational summaries inspired by equipment monitoring workflows. It has no government portal connection or official filing function. Administrators must verify contract rates and reporting definitions. Do not store patient information. Sensor signals, recommendations, browser geolocation and acknowledgements are operational aids that require staff review.

### Equipment and maintenance

1. **Live sensors** lets admins pair a channel with a device, choose units and change thresholds. Abnormal readings or silence create a suspected failure with notifications in the inbox of active technicians and admins. Review and dismiss it or confirm the actual failure time to record downtime. A normal reading does not close a review or an existing fault. Simulation uses an isolated browser slider and sends no messages.
2. **Standby verification** starts with a standby handover in Service desk. In Evidence, an admin checks compatibility, records findings and attaches proof. Return equipment in Service desk.
3. **OEM parts** connects an issued part to its manufacturer, batch, optional serial number, invoice and evidence. Open Evidence after issuing stock against a fault.
4. **Calibration laboratories** records accreditation, validity, a reference instrument and its expiry. Attach proof to a device and link completed calibrations in Evidence. Renewals use a unique reference.
5. **Planner → Suggest times** ranks open one-hour windows. The local model uses median utilisation by weekday over the last 90 days, the prior year's fault count, service due date and technician load. Unknown usage defaults to 50% in ranking. It checks shifts, holidays and existing bookings over a 28-day window starting up to 14 days before service is due. An admin must approve a suggestion. Availability is checked again before saving.

### Monitoring and finance

6. **Asset-value penalties** are optional in Service agreements → Set terms. For a vendor contract, choose a purchase threshold, two daily INR rates, a maximum and a standby percentage. The asset price and applicable rate are fixed at work order approval. The largest milestone delay is rounded up to started days and capped once. Credit equals the capped amount times the percentage times the fraction of the release-to-signature period with verified standby coverage. The quote is advisory. An admin must confirm or waive it after closure. Relay does not move money.
7. **Service continuity** tracks separate department interruption and recovery times. A standby handover or equipment repair does not automatically clear a department interruption.
8. **Report delivery** offers downloads and scheduled PDF and Excel email summaries. Daily covers yesterday, weekly runs on Monday for the previous Monday to Sunday, monthly runs on day one for the previous calendar month. Reports show current active inventory, new faults, restorations, wall-clock device hours with overlapping faults counted once and department interruption hours. Hospital admins can send local results to enabled local admins. Only the primary Super Admin can schedule state or district figures to the Super Admin account. State includes all registered hospitals. District totals use assigned facilities. Set `RELAY_SMTP_HOST`, `RELAY_SMTP_USER`, `RELAY_SMTP_PASSWORD`, `RELAY_SMTP_FROM` and optionally `RELAY_SMTP_PORT` (implicit TLS, default 465). The server checks every minute while running. Failed attempts retry after 15 minutes. Missed intervals coalesce to the latest complete period. Review delivery history after outages. SMTP acceptance does not guarantee receipt.
9. **Vendor compliance** records licences, insurance, accreditation and contract obligations. Admins attach and review proof. Expiry badges flag the next 30 days.
10. **Safety & training → Photo & location** lets the assigned technician attest to an inspection with a JPEG or PNG, browser coordinates, accuracy, account identity and server timestamp. Use HTTPS or localhost and obtain permission for location. The electronic acknowledgement is an account record, not a digital signature.

### Dashboard and mobile

11. **3D campus** displays sensor rings, live room readings and device status. The schematic shows up to eight markers per room and lists the room's devices. Sensors refresh every five seconds on this page and Live sensors. The regular dashboard refresh updates fault status.
12. **Search** uses local text ranking and synonyms across equipment, faults, suppliers and document metadata. Try “open critical faults”, “broken equipment in ICU” or “calibration documents”. There is no cloud processing or document content extraction.
13. **Planner** supports dragging future bookings to another day or choosing Move to enter a new date and time. Review the change before saving. Conflicts keep the original reservation.
14. **My dashboard** saves resizable, reorderable charts per browser, workspace and user. Choose from six data sources. The animated charts respect reduced motion.
15. **Technician** opens QR reporting and the repair queue. Save offline tasks only on a private phone. The offline list contains fault numbers and tags and expires after 24 hours. Progress drafts sync on reopening online with the same account and workspace. New QR fault drafts require Outbox confirmation. Remove offline tasks when finished and clear any drafts before handing over a device.

### Connecting a gateway

Use one branch-specific configuration per hospital. Replace the trailing `0` with the numeric branch ID for a branch. Keep secrets out of source control and use an authenticated TLS broker with topic-level access controls. Configure the channel first and send a JSON object such as `{"channel":"pump_1","seq":42,"value":12.5}`. The sequence must be a persistent, strictly increasing nonnegative integer shared by all transports for that channel. Older or repeated messages are ignored. Relay assigns receipt times and keeps the latest 60 readings per channel. An alert opens once per transition with at most one pending review per channel. Recheck equipment independently if connectivity fails.

- HTTP – configure `RELAY_TELEMETRY_TOKEN_0` with a unique random secret of at least 32 characters. POST `application/json` to `/api/telemetry` or `/b1/api/telemetry` for branch 1 with the matching `Authorization: Bearer <secret>`. Use HTTPS beyond localhost.
- MQTT – set `RELAY_MQTT_HOST_0`, `RELAY_MQTT_USER_0` and `RELAY_MQTT_PASSWORD_0`. Optional settings are `RELAY_MQTT_PORT_0` (8883), `RELAY_MQTT_CA_0` (trusted CA file) and `RELAY_MQTT_TOPIC_0` (default `relay/0/readings`). Relay subscribes with MQTT 3.1.1 over verified TLS, clean session and an exact topic, accepting QoS 0 or 1. Publish without retention. Retained snapshots are ignored. There is no broker backlog replay guarantee.
- Restart after changing environment variables. Test on a separate workspace before connecting operational devices. No sensor command or control channel is provided.


## Relay Enterprise 3.0

Stop Relay and back up the main SQLite file and its complete branch folder together. Test this upgrade on copies first. Restart with the same database path and open each hospital once to upgrade its tables. Keep the previous version and backup for rollback. No new runtime dependencies are required. The figures and thresholds below are planning assumptions, not official Rajasthan policies. Relay operates independently of government portals.

### Actions for the hospital team

1. **Safety & training → Flag safety risk** or tick **Critical safety flag** on a fault. Saving a flag creates a Critical fault and immediately blocks restoration, general bookings, new usage records, checkout, transfer and retirement. A high priority alone does not indicate a safety flag. Offline drafts take effect only after sync. Follow the hospital's physical isolation procedure separately. The flag is a software hold. Each flag requires a technician's recorded inspection followed by a different hospital admin's clearance. The device stays down until all repairs are closed using normal approvals. Existing reservations are not cancelled automatically.
2. **Quarterly inspections** allows one scheduled inspection per asset per calendar quarter. Assign a technician to submit findings and evidence, record corrective action or why none is required, then have a hospital admin verify. Use a separate safety flag for a critical risk.
3. **Practical training** schedules a trainer, records attendance for a device and saves an attendance sheet or photo. Completed training can also be logged directly with a renewal date. Keep patient information out of attachments and notes.
4. **Verify certificate** accepts the QR from printed training or inspection certificates or the code below it. An admin approves issuance and can revoke a certificate. Sign in to the issuing hospital to verify against the live record. Compare the printed contents with the verified data. The code is a lookup, so copying a valid code onto a different document cannot validate the altered text. An HMAC covers the code, source data, evidence checksum, approver and issue date. Edits to registered device names or tags can also cause a mismatch. The local default key is saved with the database and does not protect against someone who can replace both. For a separate key, set a stable secret in `RELAY_CERT_KEY` **before first issuance**, keep it outside the database and back it up separately. Changing it invalidates previous checks. This is internal verification, not a government digital signature.
5. **Tasks → Board** supports drag-and-drop and the Move button. Filter by quarantine, critical, late or unassigned and inspect the safety badge. Review and resolution still use the authorised forms.

### Network, warehouses and capital

6. **Live network** uses registered hospital coordinates, outage counts, demand gaps and nearby available alternatives. Select a marker to inspect the hospital. Distances are straight-line estimates. Unmapped sites are listed separately. Optional OpenStreetMap tiles require network access and share the visible map area. Data refreshes about every 30 seconds while the page is active. Local admins see their own site. The central Super Admin can see multiple sites.
7. **Redistribution suggestions** compare the latest department forecasts with matching eligible device names or models. The local ranking uses utilisation over 30 days plus distance in kilometres divided by 20. Devices above 30% use are excluded. Missing use and location receive conservative ordering weights of 50 and 500 km respectively and remain labelled unknown. The planner reserves at least one matching unit in the donor department and respects recorded forecast needs. Review actual availability, compatibility, transport and workload. Open the sending hospital and request a transfer. The existing Lifecycle approval, dispatch and receipt process remains manual.
8. **Zonal warehouses** lets the primary Super Admin receive parts by zone and SKU and dispatch to hospitals. The hospital admin confirms receipt once to update the local stock ledger. Reorder suggestions cover the last 90 days of issues plus minimum reserve, less stock on hand.
9. **Financial review → Quarterly incentives** uses closed vendor orders with resolution clocks in a completed calendar quarter. Configure the required percentage of orders, fraction of allowed time and rebate percentage for each calculation. Submitted proposals use confirmed penalties less reversals. Resolve pending appeals first. An admin records the decision after reviewing the calculation. No money moves.
10. **Purchasing signals** identifies similar invoice references at the same hospital, unit prices over 150% of the median after two prior receipts and three same-day orders for the same item and supplier. Review source documents. An alert is a prompt for investigation. Record an explanation or escalation for manual follow-up.
11. **Five-year capital plan** covers April–March financial years. The starting estimate uses purchase year plus seven, floored at the current financial year, with the recorded replacement price or purchase cost. Review missing information, set a proposed year and price and manually approve or reject the plan. Projections and approvals are shown separately. No purchase is placed.

### Display and reporting

12. **3D campus** shows live room markers. Map rooms using the location recorded for each device. Assign named floors to buildings and levels. Floor names are hospital-wide, so use distinctive labels such as East G and West G. Orbit by dragging or using the controls. Select an equipment pin to open its history. The room directory includes all devices even when more than eight share a room. Unmapped locations use a schematic preview, not measured building geometry.
13. **Ask Relay** answers read-only inventory, outage duration, availability, shortage and quarantine queries locally using keyword and registered equipment matching. Try “Which hospitals have ventilators down over 24 hours?” Check the displayed matching terms. Available here means eligible for transfer. Optional OpenAI explanations use the existing AI setting and key. Review and confirm the counts first. Only the intent and numerical aggregates are sent, excluding the original question, hospital names, asset details and call records.
14. **Executive slides** rotates through readiness, open complaints, working hours lost, demand and admin capital projections every 12 seconds. Pause, go back, advance or exit with Escape. Reports reflect the current hospital.

### Call centre and IVRS

15. **Safety & training → Call centre** schedules callbacks and logs outcomes against service desk tickets. Relay can receive an authenticated JSON submission from a separately configured IVRS gateway. It does not host a phone number or dial calls. Configure a dedicated enabled technician using `RELAY_IVRS_OPERATOR_0` (account email) and a unique random secret of at least 32 characters in `RELAY_IVRS_TOKEN_0`. For branch 1 use suffix `_1` and route `/b1/api/ivrs`. Never put tokens in the browser, URLs or source code. Use the configured HTTPS host when connecting a provider. The endpoint rejects missing credentials.

Gateway request for the primary hospital

```http
POST /api/ivrs
Authorization: Bearer <hospital gateway token>
Content-Type: application/json

{"call_id":"provider-001","asset_tag":"MON-01","caller":"Ward B","issue":"Display fault","safety":false}
```

Optional `timestamp` and `callback` use hospital local time in `YYYY-MM-DDTHH:MM`. A successful response includes `ticket` and `fault_id` for the gateway to read back. Retries with the same call ID return the original ticket with `duplicate` set to true. Set `safety` to the JSON boolean true only when the caller has explicitly reported a critical safety risk. The gateway should handle voice menus and announcements.


## Relay Enterprise 2.0

Before upgrading, stop the server and back up the main database and its branch folder together. Start Relay with the existing database path. The schema upgrades automatically. Signed repairs and outstanding committee approvals at enrolled hospitals enter the new review queue once, when the database first opens. Open each branch after upgrading.

### Regional approvals and accountability

- Enrol each hospital and create regional officers as described below. In **Approvals → Review deadlines**, set 1–720 hours per level for new cases. The default is 36 hours per level. These are configurable operating choices.
- A signed repair at an enrolled site needs **Hospital → Block → District → State** decisions. The overdue flag advances to higher levels in the live queue as deadlines pass. Only the assigned level can decide. An admin completes restoration separately in **Tasks**, including OTP when enabled. Return a rejected sign-off for correction and resubmission. An existing solo-admin exception allows unsigned local restoration until review deadlines are configured. Saving deadlines requires sign-off and prevents enabling that exception. Unenrolled hospitals keep their local process.
- In **Lifecycle**, a technician recommends condemnation and a hospital admin records the committee document. The district reviewer decides in **Approvals**. Record the auction and disposal certificate in Lifecycle after district approval. Retain the original evidence with the printable record.
- Vendors can challenge their own confirmed penalties. An admin must record a reason to uphold or reverse an appeal. Keep the original assessment for audit. No payment is issued.
- **District performance** ranks districts in the signed-in user's scope by the share of evaluated complaints meeting the monthly 48-hour target. It shows the prior month, shares ranks for ties and leaves districts without evaluated cases unranked.

### Quality & loans

- An admin requests emergency equipment from another hospital with a return date. The lender approves and assigns an available device. Scan its existing QR label for dispatch, receipt, send-back and return confirmation. The lender retains the asset register entry. Loan custody is separate from fault status. Both hospitals see in-app reminders from two days before return through overdue handoffs.
- Start one annual inventory round per hospital. Scan each label, record the observed location and review mismatches against the starting register. Confirm outstanding items before closing the audit.
- New breakdowns within 30 days of a restoration open an investigation. Record findings, open **Track repair** to inspect the timeline and collect one departmental rating from 1 to 10 per restored fault.
- **Repair or replace?** compares the repair quote plus recorded costs of restored faults opened in the last 365 days with a replacement price. Check incomplete costs, warranty and remaining service life. The comparison runs locally. A separate optional cloud explanation requires configuration and confirmation of the preview. It cannot approve a purchase or retirement.
- **Maintenance** selects checklist and evidence by default when scheduling service. Existing plans continue unchanged until edited. Once enabled, every completion requires all three checks and an attachment through the end or cancellation of the plan.

### Display and input

- Drag a device between rooms on **Floor plan**, or choose **Move** on touch screens. Confirm the physical move before updating the register. Rooms are schematic. The display refreshes every 30 seconds.
- **Overview → TV mode** rotates through hospital metrics every 12 seconds. Pause, advance or exit from the display. **Saved views** keeps named fleet filters and overview layouts for the current account in this browser.
- Choose Hindi or English (India) when dictating a fault. Browser support and microphone permission are required. Audio may be processed externally by the browser's provider. Avoid patient details and check the transcript before submitting. Typing remains available.


## Enterprise setup

Use the **Enterprise** section of the sidebar or the mobile menu. Upgrade by stopping Relay, backing up the primary database and all its branch files together and starting the new version against those same paths. No new Python dependencies are required. All sample thresholds below are local operating choices. Relay has no live connection to e-Upkaran, a telephony network or a payment processor.

The overview opens with fleet measures on phones for admins and viewers. Technicians see assigned tasks first. Saved dashboard layouts take precedence. Choose **Account → Personalise Relay → Reduce motion** to skip the dashboard animation, or use the device motion setting for both sign-in and overview.

### First setup

1. As Super Admin, open each hospital and choose **Hospital map → Enrol hospital**. Enter a district, a consistent block name and verified decimal coordinates. Map markers identify hospitals. Switch to **Equipment markers** for device counts and individual passport links grouped at the hospital coordinates. These are site locations, not live equipment GPS positions. Choose a marker cluster to zoom in and select a hospital to inspect its register. Only the Super Admin sees other facilities on this map. The existing schematic district map continues to work offline in an open session.
2. **Load OpenStreetMap** requests the visible tiles directly from [OpenStreetMap](https://www.openstreetmap.org/copyright). The tile service receives the viewing area and normal browser request metadata. No hospital or device names are sent. The map works as a marker preview with a site list before activation. Tiles need an internet connection. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and use a suitable hosted or self-managed provider for large deployments.
3. From the primary hospital choose **Approvals → Add officer**. Create separate Block, District and State accounts. Choose a representative site for block and district scope. Regional officers use the primary login and see only their review queues, supporting invoices and scores for the assigned area. The Super Admin can disable accounts or reset passwords in **Manage users**. Use dedicated addresses for reviewers.
4. **Procurement** handles equipment separately from spare parts. Draft an order with supplier, price, quantity and expected date, issue it, mark it shipped and record each receipt with a unique asset tag. A receipt creates a device for inventory verification and commissioning. Orders and phone complaints are internal entries. Relay does not call suppliers or answer phone calls automatically.
5. **Approvals** accepts a PDF invoice from an admin for a fully received supply order or closed vendor job. One invoice per source. Supply totals must match. Check the document at each step in order, starting with Hospital, then Block, District and State. A rejection keeps the decision history and allows a corrected invoice. Submitted invoices retain their approval area if the facility moves. Only the originating hospital admin records a completed payment reference after approval. No funds move.
6. **Monthly compliance** scores complaints opened in the selected calendar month against a 48-hour restoration target. Open cases still within target are pending. The grade is A at 95% or above, B at 85%, C at 70%, otherwise D. No evaluated cases produces a dash. This is a live cohort report, so late resolutions can update previous months. Contractual SLA and penalty calculations are separate. Download CSV for a dated record.

### Technician and service desk

- **Service desk** logs incoming telephone, IVRS referral, walk-in and email tickets against actual equipment faults. Use a reporting department or staff reference. Do not enter patient data. Track a standby serial number without erasing downtime of the original device. Issue and print gate passes for off-site repairs, track due dates and confirm returns. An outstanding pass blocks restoration and movement. A pending replacement return also blocks retirement. There is no automatic penalty waiver.
- **Utilisation** tracks minutes used, daily capacity and case count, once per device and day. Idle time equals unused scheduled minutes. Unreported days are omitted. **Report builder** groups active equipment by department, location, model or asset. Select measures, drag them into order or use the arrows, save a personal layout and export CSV. Current status and period totals are labelled separately. The QR passport shows lifecycle milestones and evidence.
- **Procurement** lists AMC and CMC renewals automatically from 60 days before expiry. Request a revised contract end date, reference and cost. Admin approval applies the extension. Expiry notices also appear in Inbox. Renewal never makes a purchase or payment automatically.
- **Field tools** provides installation, notifications, QR scanning and offline options. Use localhost or trusted HTTPS on the phone. Mobile browser features vary. The browser install menu or iOS Share → Add to Home Screen can install the app. Allow notifications to receive local assignment, urgent fault and SLA messages while Relay is running. There is no remote push server. Background browser throttling can delay delivery.
- Existing signed-in fault and repair drafts sync on reconnect. To capture new faults after reopening offline, opt into **Offline setup** on a private device before leaving coverage. The service worker stores a public draft page and icon, not API responses or map tiles. Offline QR capture requires BarcodeDetector support, with manual codes as a fallback. Reconnect and verify the equipment and notes in **Outbox → Confirm and sync**. Use the same account and hospital. Unsent drafts stay in browser storage. Signing out disables offline capture for this path. Clear local storage before reassigning a device after syncing.

### Device-specific Google Forms

Open **Equipment → History** or scan the QR label. **Detailed issue** records a local outage immediately. The form asks who reported it, what failed, how services are affected, what has been tried, the downtime start date and time, requested repair deadline and optional estimated duration in minutes. Use hospital local time. Avoid patient information. The requested deadline is shown on the ticket and device history and does not override vendor contracts.

1. For Google Forms, open **Service desk → Google Forms setup** as a hospital admin. Copy the supplied [Apps Script](static/RelayForm.gs) to a new project in [Google Apps Script](https://script.google.com/). Run `createRelayForm` with an authorised hospital account. Review the Google permission request. A repeat run in the same project returns the saved links.
2. In the execution log open the first link. Review the unpublished form, restrict access to appropriate respondents, and publish when ready. Leave question titles and choices intact. Create a separate project per hospital.
3. Paste the second URL from the log into Relay and save. Never paste the edit link. The device passport now offers **Report via Google Form**. Opening it shares hospital, name, tag and label code with Google. Treat the link and response files as private. Anyone with edit access to a response can change its prefilled fields.
4. From the form’s **Responses** download the response CSV. In Relay open **Service desk → Review CSV**. Check each submission before accepting it. Accepting creates a fault, changes availability and starts tracking from the entered downtime start. Google responses are not polled automatically. For urgent cases enter the fault directly and follow local escalation procedures.
5. Import up to 500 rows and 1 MB at a time. Relay verifies branch name, QR code, asset tag, name, times and required fields. It skips repeated Google responses with matching label, start time, reporter and description. Check for existing manually logged faults before accepting. Clearing the template URL disconnects the link without deleting any Google data.

### Repair closure codes

Set `RELAY_CLOSURE_OTP=1` in the server environment and configure all SMTP variables listed below. Restart Relay. The switch is off unless explicitly enabled so existing installations can still close repairs without a mail provider. When enabled, admin restoration requires a six-digit code mailed to that admin. Both single and bulk restoration are covered. The code expires after five minutes, has five attempts and is bound to the session, current repairs and selected reports. A new request invalidates the previous code. Email failure blocks restoration. The code supplements technician review. Work order closeout alone never restores a device.

Optional SMS delivery uses a provider adapter under your control. Set `RELAY_SMS_URL` to an HTTPS endpoint, `RELAY_SMS_TOKEN` to its bearer token and `RELAY_SMS_NUMBERS` to a JSON object mapping administrator email addresses to E.164 numbers. The adapter receives JSON fields `to` and `message` and should return a 2xx status. Only the configured recipient is used. An SMS failure leaves the email usable. Keep credentials and contact details outside source control. Test delivery before enabling OTP on a working installation.

## Rajasthan command centre

This is a local, independent workflow inspired by e-Upkaran. It has no government connection or synchronisation. No patient details are required. Back up the primary database **and** the matching `.branches` directory together with Relay stopped before upgrading or restoring. New tables are added on opening each workspace.

- **Command centre** refreshes every 15 seconds while visible. In each hospital, an admin chooses **Set district**. Start with **Unassigned** to find unconfigured sites. The Super Admin sees all hospitals. Other staff see their own hospital. Select a district, hospital, department and device to open its passport. The full-screen board shows critical faults and overdue service milestones. The 41-district map is a schematic adapted from [Shalivahan2's CC0 reference](https://commons.wikimedia.org/wiki/File:Rajasthan_41_district_map_2025.jpg). Use the dropdown for small districts. The chart ranks current available devices divided by all active devices, with no score for empty groups. This differs from working-time availability on individual reports.
- **Lifecycle** estimates extra devices by rounding up projected monthly workload divided by per-device capacity, then subtracting functioning stock. Match by department (or location) and exact device name or model. Check power, space, infrastructure and operator readiness, upload installation proof, pass inspection, then obtain admin acceptance with a certificate. These records document commissioning separately from fault status.
- **Transfers** start with the Super Admin in the sending hospital. Its admin can cancel or approve dispatch, which retires the source record. The receiving admin confirms location and tag, then prints the new QR. Old repair files stay with the source. Transfers use the primary register and branch database in a single SQLite transaction. Keep these databases on the same local system and use SQLite's default rollback journal.
- **Disposal** requires a proposal, a committee document recorded by an admin, auction reference and proceeds, and a disposal certificate. Relay records the uploaded committee decision. It does not verify signatures. Open faults, bookings and checkouts block retirement.
- **Contracts & audit** sets one hospital default and named vendor contracts. Saving the same name for a vendor creates a new version. On release, matching vendor terms take priority. Select among multiple contracts. Without terms the original order flow remains available. Deadlines are elapsed hours from release in server local time. A technician or the assigned vendor acknowledges, records attendance and signs completion. A return reopens the completion clock against the original deadline.
- **Vendor scorecards** rank closed work by compliance across timed orders, then average rating, then mean release-to-signature time. Missing data is shown as a dash. Each proposed penalty uses the longest late milestone rounded up to whole hours, multiplied by the configured INR rate and capped per order. Enter zero to disable charges. Admins confirm or waive once after closure. No funds move.
- **Evidence centre** provides admins with a private hospital ZIP including a text inspection report, structured JSON, approvals, audit trail and attachments. Handle it like the underlying database. Uploaded evidence is untrusted, so review files before opening. QR labels still require login to view the **Digital passport**, lifecycle history, hospital, costs, certificates and repairs.
- **Data table** supports search, filters, sorting, column resizing by drag or arrow keys, saved browser views, CSV export of selected or filtered rows and admin department changes for up to 500 selected devices. The language button switches common interface text between Hindi and English without leaving the form. Names, notes, reports and some detailed guidance stay in their original language.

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
3. Administrators can reset another user's password, change their role or disable their account. Saving access changes ends that user's sessions. Sessions expire after eight hours. Use **Account → Sign out** when leaving a shared computer.

| Role | Access |
| --- | --- |
| Super Admin | Admin access across all hospitals, branch setup and switching |
| Vendor | View released work orders assigned to that vendor, post updates and sign completion |
| Viewer | Read the dashboard, equipment history and recalls, download reports and request a phone PIN |
| Technician | Viewer access plus technician assignment, repair costs, vendor and coverage edits, equipment edits, fault priority and repairs, service plans, time corrections, notices and recall reviews |
| Admin | Technician access plus backup previews, manual snapshots, escalation settings, user management, the activity log, retirement, clinic hours, holidays, recall region and notice deletion |

**Account → Activity log** shows the latest 300 actions with names, emails, local times and affected records. Actions before the upgrade have no account attribution.

Use fictional data for this local portfolio demo. Anyone with direct access to the database file can read or modify its contents. Keep the database private and never publish it to GitHub.

### Continue with Google

Password login works without Google configuration. To enable Google, install the dependencies above, then [create a Google web client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Register `http://localhost` and `http://localhost:8765` as authorized JavaScript origins. Adjust the port if needed. Set the client ID in the terminal that starts Relay.

```powershell
# Windows PowerShell
$env:RELAY_GOOGLE_CLIENT_ID = "YOUR_CLIENT_ID.apps.googleusercontent.com"
python app.py
```

```sh
# macOS or Linux
export RELAY_GOOGLE_CLIENT_ID="YOUR_CLIENT_ID.apps.googleusercontent.com"
python app.py
```

Use the localhost link above. For first setup, enter the terminal code before choosing **Continue with Google**. Subsequent sign-ins require a verified Gmail or Google Workspace address already approved by the admin. The first successful Google login links that account's Google identifier. Leave the password blank when adding a Google-only user. Keep a password-enabled admin for offline access. No client secret is needed.

### PDF reports

Choose **Maintenance → Maintenance PDF** for the active fleet or **Equipment → History → Device PDF** for one device. Select 7, 30 or 90 days and choose **Download PDF**. Print the downloaded file as needed. Reports include the service schedule, completed work for that period and reliability figures. Individual device reports also include fault and repair history.

### Read-only phone viewer

1. Connect the computer and phone to the same trusted private Wi-Fi. Use only fictional data. The optional viewer uses unencrypted HTTP and its PIN does not encrypt traffic.
2. Stop Relay with Ctrl+C and restart it with `python app.py --mobile`. Keep any existing `--db` option. If automatic address selection fails or chooses the wrong adapter, specify the computer's Wi-Fi IPv4 address, for example `python app.py --mobile 192.168.1.23`.
3. On the computer, open **Equipment → QR label**. Choose **Get phone PIN**. Use the phone label generated in this mode. Desktop labels point to the computer that scans them.
4. Scan with the phone's camera, open the link and enter the eight-digit PIN from the QR label dialog. The read-only page shows that device's status, next service, faults, repair updates and service history.

The desktop app stays on `127.0.0.1`. The separate phone viewer uses port 8766 by default. Use `--mobile-port` to select another port. A change of Wi-Fi address or port requires new labels. The PIN is valid once for that device for five minutes. A replacement PIN or signing out invalidates it. Stop the server to end phone access, then run `python app.py` to return to desktop-only mode. Never forward these ports to the internet.

## Hospital workspace

### Branches and access

The existing clinic stays in the primary database. The first enabled admin by account ID becomes the **Super Admin** on upgrade. New installations use the first administrator. This protected account can open all branches and administer the local team in each one.

1. From the primary workspace select the hospital name in the sidebar, then **Add hospital**. Open the new branch and add its users through **Account → Manage users**. Give them the exact branch URL shown in the switcher.
2. Each branch starts empty and has its own user list, equipment, records, audit history, preferences, recall settings and backup identity. A branch login works only on its own URL. Use separate browser profiles for concurrent logins. A Super Admin signs in at the primary URL before switching hospitals.
3. Branch files live beside the primary database in a directory named after that file with a `.branches` suffix. For the default database, the first branch is `data/clinic.sqlite3.branches/b1.sqlite3`. Keep the primary file and directory together. Each backup covers one hospital. Take snapshots for every branch and the primary database. Restore the primary and each branch to matching new paths before starting the restored installation. Retain branch numbers and directory naming. Avoid opening individual branch files as standalone primary databases.
4. Use the signed-in HTTPS interface for branch QR labels on phones. The optional PIN-only phone viewer serves the primary hospital only.

### Inventory checks

Use **Equipment → Verify inventory** to record actual receipt dates and review pending checks. The seven-calendar-day target is a Relay planning default. Older and imported devices start with an unknown receipt date until staff record it. Missing dates and overdue checks have separate counts. Admins can correct a pending date, check the physical asset and confirm the entry. Relay timestamps verification and shows the reviewer in device details. A verification never changes equipment availability.

### Work orders and vendors

- Add an external **Vendor** account in the intended hospital. Vendors use the same login page and see a dedicated portal. Use a separate account for each vendor. Access requires a connection to the Relay server. Relay does not publish a public portal or send invitations.
- From an open repair choose **New work order**. Write a scope suitable for sharing. An admin approves the numbered draft before the assigned vendor can see the device name, asset tag, scope and shared updates. Never include patient details. Staff can also issue internal work orders.
- A technician on an internal job, or the assigned vendor on an external job, signs a completion summary. An admin reviews and closes it. User names and timestamps record in-app acknowledgement. These are account-based signatures. Use **Print** for a paper or PDF copy. Repair sign-off and equipment restoration remain independent.
- If a signed order needs corrections, select **Return for correction** with a reason. The previous signature and summary are retained. A fresh signature is required before closure. The admin can record a quality rating from 1 to 10 at closure.
- Disable vendor accounts in **Manage users** to revoke access. Vendor accounts cannot be converted to staff accounts.

### Fleet health and automation

- **Fleet health** shows a 0–100 planning indicator with deductions for recent outages, current downtime, late service and overdue calibration. The recurrence estimate adds the median of the last six or fewer completed uptime intervals to the last restoration. At least three distinct outages are required. Overlapping reports are merged. Open outages suppress the estimate. These historical heuristics may be inaccurate, especially for incomplete records. Follow local maintenance procedures for all decisions.
- Select a device for a local summary with report counts, frequent causes, the last update and service history. Local analysis needs no API key.
- Set technician skills in **Fleet health** using comma-separated words or phrases. Suggestions favour lighter workloads and matching expertise. Review and confirm the proposed assignment before it takes effect.
- The running server checks critical deadlines about once a minute. Level 1 alerts the owner or, if unassigned, active admins. Under **Fleet health → Escalation rules**, configure two increasing delays after the deadline and select the responsible admins. Each level sends one in-app reminder per report and recipient. The existing SMTP option is independent.

### Optional OpenAI summaries

Set `OPENAI_API_KEY` in the server environment, restart Relay, and enable summaries in **Fleet health → OpenAI** for each approved hospital. The optional `RELAY_OPENAI_MODEL` variable overrides the default `gpt-4.1-mini`. Keep credentials out of the repository. To disable the integration, turn it off in the same panel or remove the key and restart.

A staff member must preview and explicitly send counts before each request. Relay sends report, update, restoration and critical counts plus a fixed set of cause categories to the OpenAI Responses API with `store` set to false. It excludes notes, custom cause labels, identifiers, names, dates and attachments. External processing and API charges may apply. Check your organisation's data policies before enabling it. Verify generated summaries against the local timeline.

### Import and budgets

- In **Equipment** or **Spare parts**, admins can preview values from the first worksheet in an Excel `.xlsx` workbook or a UTF-8 CSV. Use up to 500 data rows and 4 MiB. Store codes as text to preserve leading zeros. Remove formulas before importing.
- Equipment headers are `asset_tag,name,location`. Part headers are `sku,name,quantity,minimum`. Use whole numbers for stock. Resolve duplicates and invalid rows before confirming. Relay checks every row again on commit and imports the entire batch together.
- **Budgets** tracks INR repair charges in the current April–March financial year, grouped by current department with location as fallback. Annualised spending uses the average daily rate so far. The estimate can vary widely early in the year. Purchase orders and capital costs are excluded.

### Dashboard controls

- Select **Customize → Drag & resize**. Drag a widget by its labelled handle, choose half or full width, then select **Finish layout**. On narrow screens widgets stack. The existing move buttons work without dragging.
- **Hospital activity** refreshes about every six seconds while visible. Select a fleet ring segment, a day in the downtime trend or a department heat-map cell for details.
- Choose **Personalise Relay** under Account for an accent colour, reading size and reduced motion. Light, dark and system appearance remain available in the top bar.

## Advanced workspace

### Overview and navigation

- **Admin** opens with department trends and the highest equipment review score. **Technician** sees assigned work and urgent deadlines. **Viewer** sees the live device board first.
- Choose **Customize** to move sections, hide cards, switch between compact and spacious layouts or restore the default. Preferences and task filters are stored per account and workspace in this browser.
- **Full screen** isolates the status board. Press Escape or use **Exit full screen** to return. Use a viewer account on a shared display.
- Collapse the desktop sidebar with the menu button. On phones, **More** opens all pages. Search by device name, tag, model, serial number, department, vendor, part or report. Use Ctrl+K or / for search, T for tasks and N for a new fault outside input fields.
- Use the round split-panel button to slide the sidebar away or open it on a phone. Expand **Operations**, **Enterprise**, **Assets** or **Reports** and star a page to pin it under **Favourites**. In the command palette, type “assign repair” or “receive stock”, use the arrow keys and press Enter to open the form.
- On the signed-in mobile dashboard, **Scan**, **Report**, **Repair** and **Approve** open the corresponding workflows. Technicians see **Sign off** in place of approval. Viewers can scan or locate devices. The separate phone PIN page remains read-only.

### Shifts and reservations

- Open **Handovers** to transfer an unfinished repair to another technician. Include the blocker and next step. The new owner receives a personal notification and can acknowledge receipt. Use **Inbox** to mention someone, read updates or snooze a notification for one hour. The shift log itself is shared.
- **Planner** shows a Monday to Sunday calendar in server local time. Book equipment or plan technician work with an optional device. Scheduling from a repair links both the report and device. Relay checks overlaps for each resource, including across midnight. Adjacent slots are allowed. The creator, assigned technician or admin can cancel. The workload badges show booked hours in the selected week.
- A booking reserves time only. Check device status separately before use. Cancel future bookings before retiring a device.

### Location and device history

- **Floor plan** groups existing locations under **Unmapped**. An admin can place each uniquely named room on a six-by-six grid for its floor. Select a room to see its equipment. The map uses last recorded locations, with no live tracking.
- Choose **Scan to move** and enter or scan a label. **Checkout** records a custodian and destination until **Return** restores the original room. **Transfer** updates the location permanently. The device drawer also supports these actions. Location edits appear in the timeline.
- Select a device to open its side panel without losing register filters. Filter the timeline by activity type. Choose **Compare devices** to align two histories by date alongside availability, failures, downtime and costs.
- Record a root cause when reporting or reviewing a fault. **Insights** groups lost working time by cause and lists matching reports. A repeat starts within 30 days of restoring a previous outage with the same classified cause on the same device. Overlapping reports within that cause count once for lost time. Separate causes can overlap.

### Purchasing

1. Register a part under **Spare parts**. From an open repair, choose **Reserve parts** or **Request parts**. A reservation reduces free stock. Issuing stock consumes the repair's reservation first. Enter zero to release the hold, or restore the fault to release all remaining holds.
2. **Purchasing** estimates demand by multiplying units issued in 90 days by the supplier lead time in days and dividing by 90, rounded up. The suggested quantity adds minimum stock and subtracts free and approved incoming units, with a floor of zero. The initial lead time is seven days. An admin can edit it or approve a quote to update it.
3. Add vendor quotes with total prices in INR. An admin can reject a request or choose a quote and confirm an expected delivery date. Approval is internal. Contact the vendor separately. Record full receipt once using **Receive into stock**.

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

The default folder is `backups` next to the database, with a subfolder per workspace. A copy on the same disk cannot protect against disk failure. Choose a private folder on another drive with `--backup-dir` or `RELAY_BACKUP_DIR`. The command-line setting takes precedence. Relay leaves old snapshots in place. Review disk use periodically. Snapshots contain all account and clinic records, including password hashes. Protect the folder and restrict access. Session tokens, closure codes and phone passes are removed.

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
- **Recalls** checks every device against medical device recalls. An admin enables **India** under Recalls. Workspaces previously set to USA need this step again. Saved notices and reviews remain in the database.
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
