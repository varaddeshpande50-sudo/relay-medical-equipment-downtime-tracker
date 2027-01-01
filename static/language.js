'use strict';
// Hindi display. Only Relay's own labels change; device names, notes and saved records stay as typed.
(()=>{
const HINDI={
'Light':'लाइट','Dark':'डार्क','System':'सिस्टम','Account':'खाता','Overview':'मुख्य पेज','Tasks':'काम','Equipment':'उपकरण','Planning':'योजना','Compliance':'नियम पालन','Maintenance':'रखरखाव',
'Spare parts':'स्पेयर पार्ट्स','Recalls':'रिकॉल','Reports':'रिपोर्ट','Insights':'विश्लेषण','Costs & coverage':'खर्च और वारंटी','Event log':'गतिविधि सूची','Project guide':'प्रोजेक्ट गाइड','Local SQLite database':'डेटा इसी कंप्यूटर पर','Sample data in this tab':'इस टैब में नमूना डेटा',
'Search':'खोजें','Outbox':'आउटबॉक्स','Workspace':'कार्यस्थल','Home':'होम','Devices':'उपकरण','More':'और','Exit full screen':'पूरी स्क्रीन बंद करें','Menu':'मेन्यू','Close dialog':'बंद करें',
'Sign in':'साइन इन','Open Relay':'Relay खोलें','See how it works':'देखें यह कैसे काम करता है','Every machine, ready for the next patient.':'हर मशीन, अगले मरीज़ के लिए तैयार।',
'Relay shows your hospital which equipment is down, who is fixing it and what is holding up the repair.':'Relay बताता है कि अस्पताल का कौन सा उपकरण बंद है, उसे कौन ठीक कर रहा है और मरम्मत क्यों रुकी है।',
'Know what’s down.':'जानें क्या बंद है।','Get it back.':'उसे फिर चालू करें।','Report a fault from any ward. The team sees it within 30 seconds.':'किसी भी वार्ड से खराबी बताएँ। टीम को 30 सेकंड के अंदर दिखेगी।','Records are stored on your own computer.':'रिकॉर्ड आपके अपने कंप्यूटर पर रहते हैं।',
'Welcome back':'फिर से स्वागत है','Username or email':'यूज़रनेम या ईमेल','Password':'पासवर्ड','Show':'दिखाएँ','Hide':'छिपाएँ','Stay signed in for 7 days':'7 दिन तक साइन इन रखें','Forgot your password?':'पासवर्ड भूल गए?','or':'या','Continue with Google':'Google से जारी रखें','Back to the welcome page':'स्वागत पेज पर वापस जाएँ','Sign out':'साइन आउट',
'Equipment overview':'उपकरणों की स्थिति','Monitor device availability, repairs, and lost working hours.':'उपकरणों की उपलब्धता, मरम्मत और बंद रहने का समय देखें।','Loading clinic records…':'रिकॉर्ड खुल रहे हैं…',
'View repairs':'मरम्मत देखें','Down for':'बंद है','Update':'अपडेट करें','Mark fixed':'ठीक हुआ दर्ज करें','Last 7 days':'पिछले 7 दिन','Last 30 days':'पिछले 30 दिन','Last 90 days':'पिछले 90 दिन','Export CSV':'CSV डाउनलोड','Handover':'शिफ्ट हैंडओवर','Report a problem':'खराबी बताएँ',
'Summary':'सारांश','Downtime':'बंद समय','Activity':'गतिविधि','Customize':'अपने अनुसार बदलें','Full screen':'पूरी स्क्रीन','Fleet availability':'चालू उपकरण','Unavailable':'उपलब्ध नहीं','Service reminders':'सर्विस रिमाइंडर','Working hours lost':'बंद रहे कार्य घंटे','Last 30 calendar days':'पिछले 30 दिन',
'Needs attention':'ध्यान दें','Most urgent first':'सबसे ज़रूरी पहले','critical repair overdue':'अति गंभीर मरम्मत में देरी','critical repairs overdue':'अति गंभीर मरम्मतों में देरी','calibration due or expired':'कैलिब्रेशन बाकी या समाप्त','calibrations due or expired':'कैलिब्रेशन बाकी या समाप्त','warranty or contract date due or expired':'वारंटी या अनुबंध की तारीख पास या समाप्त','warranty or contract dates due or expired':'वारंटी या अनुबंध की तारीखें पास या समाप्त','spare part low':'स्पेयर पार्ट कम है','spare parts low':'स्पेयर पार्ट्स कम हैं','recall may affect your equipment':'रिकॉल आपके उपकरण पर लागू हो सकता है','recalls may affect your equipment':'रिकॉल आपके उपकरणों पर लागू हो सकते हैं',
'Service calendar':'सर्विस कैलेंडर','Overdue':'देरी हो चुकी','Due soon':'जल्द होना है','Due today':'आज होना है','Scheduled':'तय है','Manage maintenance':'रखरखाव देखें','Equipment floor':'उपकरणों का नक्शा','Drag to turn. Click a device to see its status.':'घुमाने के लिए खींचें। स्थिति देखने के लिए उपकरण पर क्लिक करें।','Show all':'सभी दिखाएँ',
'Unavailable now':'अभी उपलब्ध नहीं','Device status board':'उपकरण स्थिति बोर्ड','Every device at a glance. Tap a device to see its history.':'सभी उपकरण एक नज़र में। इतिहास देखने के लिए उपकरण पर टैप करें।','Working normally':'ठीक चल रहा है','Working':'चालू','Down':'बंद','Out of service':'बंद है','In repair':'मरम्मत में','Available':'उपलब्ध','Ready':'तैयार','Waiting':'इंतज़ार में',
'Daily downtime':'रोज़ का बंद समय','Working hours lost across all devices':'सभी उपकरणों के बंद रहे कार्य घंटे','Edit hours':'समय बदलें','Holidays':'छुट्टियाँ','Downtime by equipment':'उपकरण के अनुसार बंद समय','Devices with the most lost working hours':'सबसे ज़्यादा बंद रहे उपकरण','Fleet breakdown':'उपकरणों का बँटवारा','devices':'उपकरण',
'Recent activity':'हाल की गतिविधि','Latest fault reports and repair updates':'नई खराबी रिपोर्ट और मरम्मत अपडेट','Event':'घटना','Recorded at':'दर्ज समय','Details':'विवरण','Fault reported':'खराबी दर्ज','Repair update':'मरम्मत अपडेट','Restored':'फिर चालू',
'Critical':'अति गंभीर','High':'ज़्यादा ज़रूरी','Normal':'सामान्य','Low':'कम ज़रूरी','Board':'बोर्ड','List':'सूची','Split view':'दो भाग','Bulk assign':'एक साथ काम सौंपें','Approval policy':'स्वीकृति नियम','Critical alert settings':'गंभीर अलर्ट सेटिंग','Move':'बदलें','No tasks':'कोई काम नहीं','Unassigned':'किसी को नहीं सौंपा','Repair tasks':'मरम्मत के काम','Assign open faults, follow deadlines and record repair progress.':'खराबी सौंपें, समय सीमा देखें और मरम्मत की प्रगति लिखें।',
'All':'सभी','Retired':'हटाए गए','Cards':'कार्ड','History':'इतिहास','QR label':'QR लेबल','Equipment register':'उपकरण रजिस्टर','Find a device, check its status, and review its fault history.':'उपकरण खोजें, उसकी स्थिति और खराबी का इतिहास देखें।','Scan QR':'QR स्कैन करें','Import':'इंपोर्ट','Add equipment':'उपकरण जोड़ें',
'Calibration':'कैलिब्रेशन','Log service':'सर्विस दर्ज करें','Edit plan':'योजना बदलें','No plan':'योजना नहीं','Schedule service':'सर्विस तय करें','Preventive maintenance':'नियमित रखरखाव','Review service dates, log completed work and schedule the next visit.':'सर्विस की तारीख देखें, पूरा काम दर्ज करें और अगली सर्विस तय करें।','Maintenance PDF':'रखरखाव PDF',
'Last recorded':'पिछली बार','Next due':'अगली तारीख','Expired':'समाप्त','Log or reschedule':'दर्ज करें या तारीख बदलें','No schedule':'तारीख तय नहीं','Schedule':'तय करें','Calibration register':'कैलिब्रेशन रजिस्टर','Track upcoming dates, completed calibrations and certificates.':'आने वाली तारीखें, पूरे हुए कैलिब्रेशन और प्रमाणपत्र देखें।',
'Add part':'पार्ट जोड़ें','Part code':'पार्ट कोड','Description':'विवरण','On hand':'स्टॉक में','Minimum':'न्यूनतम','Status':'स्थिति','In stock':'उपलब्ध','Reorder':'फिर मँगाएँ','Receive stock':'स्टॉक जोड़ें','Stock history':'स्टॉक इतिहास','Date':'तारीख','Part':'पार्ट','Change':'बदलाव','Task':'काम','Recorded by':'दर्ज करने वाला','Received':'मिला','Monitor stock levels and supplies used for each repair.':'स्टॉक और हर मरम्मत में लगे पार्ट्स देखें।',
'Checks done on time':'समय पर हुई जाँच','Overdue actions':'देर वाले काम','Records not verified':'बिना जाँचे रिकॉर्ड','Without any plan':'बिना योजना वाले','No maintenance or calibration date':'रखरखाव या कैलिब्रेशन की तारीख नहीं','Needs action':'कार्रवाई चाहिए','Overdue items first.':'देर वाले पहले।','Type':'प्रकार','What is due':'क्या बाकी है','Set reason':'कारण लिखें','Record':'रिकॉर्ड','Repair':'मरम्मत','Verify':'जाँचें','Contract':'अनुबंध','Log calibration':'कैलिब्रेशन दर्ज करें','Why open repairs are waiting':'मरम्मत क्यों रुकी है','Vendor visit':'वेंडर का इंतज़ार','No reason given':'कारण नहीं लिखा','Repair targets':'मरम्मत की समय सीमा','Edit':'बदलें','Idle equipment':'खाली पड़े उपकरण','Works, but is not being used.':'चालू है, पर इस्तेमाल नहीं हो रहा।','Back in use':'फिर इस्तेमाल में','See every check, record, repair and contract that needs action.':'हर जाँच, रिकॉर्ड, मरम्मत और अनुबंध देखें जिस पर कार्रवाई चाहिए।',
'Department downtime':'विभाग के अनुसार बंद समय','Department':'विभाग','Mon':'सोम','Tue':'मंगल','Wed':'बुध','Thu':'गुरु','Fri':'शुक्र','Sat':'शनि','Sun':'रवि','Month to date':'इस महीने अब तक','Prior month':'पिछला महीना','Equipment review':'उपकरण समीक्षा','Device':'उपकरण','Review score':'समीक्षा अंक','Reasons':'कारण','Repair vs replacement':'मरम्मत या नया उपकरण','Compare':'तुलना करें','Equipment insights':'उपकरण विश्लेषण','Review downtime, repair costs and department trends.':'बंद समय, मरम्मत खर्च और विभागों की स्थिति देखें।',
'Repair cost':'मरम्मत खर्च','Failures':'खराबियाँ','Vendor & contact':'वेंडर और संपर्क','Warranty ends':'वारंटी समाप्ति','Service contract':'सर्विस अनुबंध','Compare repair costs, recurring outages and upcoming renewals.':'मरम्मत खर्च, बार-बार की खराबी और नवीनीकरण की तुलना करें।','Review fault reports and repair updates across the clinic.':'पूरे अस्पताल की खराबी रिपोर्ट और मरम्मत अपडेट देखें।','Update repair':'मरम्मत अपडेट करें',
'Out of service since':'कब से बंद है','Out of service since (clinic local time)':'कब से बंद है (स्थानीय समय)','Priority':'प्राथमिकता','Technician':'तकनीशियन','Admin':'एडमिन','Viewer':'केवल देखने वाला','Already reported.':'पहले ही दर्ज है।','Common problems':'आम खराबियाँ','What is wrong with it?':'क्या खराबी है?','Equipment photo (optional) · max 4 MiB':'उपकरण की फ़ोटो (ज़रूरी नहीं) · अधिकतम 4 MiB','Exclude people and patient information. Offline drafts are stored on this device.':'फ़ोटो या नोट में लोग या मरीज़ की जानकारी न हो। ऑफ़लाइन ड्राफ़्ट इसी डिवाइस पर रहते हैं।','Cancel':'रद्द करें','Report problem':'खराबी दर्ज करें','Save offline':'ऑफ़लाइन सेव करें',
'Occlusion alarm':'ऑक्लूज़न अलार्म','Battery does not charge':'बैटरी चार्ज नहीं होती','Door or latch does not close':'दरवाज़ा या लैच बंद नहीं होता','Keypad does not respond':'कीपैड काम नहीं करता','Flow rate is wrong':'फ़्लो रेट गलत है','No display':'स्क्रीन नहीं चलती','ECG lead fault':'ECG लीड में खराबी','SpO2 reading missing':'SpO2 रीडिंग नहीं आती','Blood pressure cuff leaks':'बीपी कफ़ से हवा निकलती है','Alarm has no sound':'अलार्म की आवाज़ नहीं आती','Noise on the trace':'ट्रेस साफ़ नहीं है','Lead or cable damaged':'लीड या केबल खराब है','Paper does not feed':'पेपर आगे नहीं बढ़ता','Does not switch on':'चालू नहीं होता','Does not reach temperature':'तापमान पूरा नहीं होता','Door seal leaks':'दरवाज़े की सील लीक है','Cycle stops early':'साइकिल पहले रुक जाती है','Water level error':'पानी के स्तर की गड़बड़ी','Poor image':'इमेज साफ़ नहीं है','Probe damaged':'प्रोब खराब है','Trackball or keys stuck':'ट्रैकबॉल या बटन अटके हैं','Lid does not lock':'ढक्कन लॉक नहीं होता','Strong vibration or noise':'तेज़ कंपन या आवाज़','Does not reach speed':'पूरी गति नहीं पकड़ता','Timer fault':'टाइमर में खराबी','No reading':'रीडिंग नहीं आती','Finger probe damaged':'उँगली का प्रोब खराब है','Reading is not steady':'रीडिंग स्थिर नहीं है','Weak suction':'सक्शन कमज़ोर है','Motor does not start':'मोटर चालू नहीं होती','Jar or tube leaks':'जार या ट्यूब लीक है','Unusual noise':'असामान्य आवाज़','Error message':'एरर संदेश','Physical damage':'टूट-फूट','Cable or plug damaged':'केबल या प्लग खराब है',
'Open fault report':'खुली खराबी रिपोर्ट','Record progress here. To finish, open Tasks and sign off or review the repair.':'प्रगति यहाँ लिखें। पूरा करने के लिए "काम" खोलकर मरम्मत की पुष्टि करें।','Update time (clinic local time)':'अपडेट का समय (स्थानीय समय)','Additional repair cost (₹, optional)':'अतिरिक्त मरम्मत खर्च (₹, ज़रूरी नहीं)','Enter only new costs. This amount is counted once for this update.':'सिर्फ़ नया खर्च लिखें। यह रकम एक बार जोड़ी जाएगी।','What was done?':'क्या काम किया?','Save update':'अपडेट सेव करें',
'Device name':'उपकरण का नाम','Unique asset tag':'अलग एसेट टैग','Clinic location':'अस्पताल में जगह','Manufacturer':'निर्माता','Model':'मॉडल','Serial number':'सीरियल नंबर','Save device':'उपकरण सेव करें',
'Drag to turn · Picture shows the device type':'घुमाने के लिए खींचें · चित्र उपकरण का प्रकार दिखाता है','Edit details':'विवरण बदलें','Add details':'विवरण जोड़ें','Open details':'विवरण खोलें','Use instead':'इसकी जगह लें','Ask the ward first, and check that the device suits the patient.':'पहले वार्ड से पूछें और जाँचें कि उपकरण मरीज़ के लिए सही है।','No other working device of this type is in Relay.':'Relay में इस प्रकार का दूसरा चालू उपकरण नहीं है।','Edit equipment':'उपकरण बदलें','Retire':'सेवा से हटाएँ','Repeat problem.':'बार-बार खराबी।','Availability':'उपलब्धता','Avg. repair':'औसत मरम्मत','Device PDF':'उपकरण PDF','Verify again':'फिर जाँचें','Fault history':'खराबी का इतिहास','No faults recorded.':'कोई खराबी दर्ज नहीं।','Change priority':'प्राथमिकता बदलें','Why is it waiting?':'क्यों रुका है?','Reassign':'दूसरे को सौंपें','Correct time':'समय ठीक करें','Use parts':'पार्ट्स लगाएँ','Add repair update':'मरम्मत अपडेट जोड़ें','Calibration history':'कैलिब्रेशन इतिहास','Record calibration':'कैलिब्रेशन दर्ज करें','Warranty':'वारंटी','Upload manual':'मैनुअल अपलोड करें','Compare costs':'खर्च की तुलना',
'Search Relay':'Relay में खोजें','Device, ward, part or page':'उपकरण, वार्ड, पार्ट या पेज','Fault reports':'खराबी रिपोर्ट','Pages':'पेज','Nothing found. Try a device name, asset tag or ward.':'कुछ नहीं मिला। उपकरण का नाम, एसेट टैग या वार्ड लिखकर देखें।','Closed':'पूरा','Open':'खुला',
'Shift handover':'शिफ्ट हैंडओवर','Check the note and add anything the next shift needs.':'नोट जाँचें और अगली शिफ्ट के लिए ज़रूरी बात जोड़ें।','Do not add patient names or details.':'मरीज़ का नाम या जानकारी न लिखें।','Copy note':'नोट कॉपी करें','Open in WhatsApp':'WhatsApp में खोलें','Copied. Paste it into a message or your handover register.':'कॉपी हो गया। इसे संदेश या हैंडओवर रजिस्टर में पेस्ट करें।',
'Device unavailable':'उपकरण उपलब्ध नहीं','View':'देखें','Dismiss':'हटाएँ','Problem reported. Device marked as down.':'खराबी दर्ज हुई। उपकरण बंद दिखाया गया है।','Repair update saved':'मरम्मत अपडेट सेव हुआ','Device added':'उपकरण जोड़ा गया',
"Technician or Viewer:":"तकनीशियन या केवल देखने वाले:",
"ask your administrator. They open Account, Manage users, Edit access and set a new one.":"अपने एडमिन से कहें। वे खाता, यूज़र प्रबंधन, एक्सेस बदलें खोलकर नया पासवर्ड बनाएँगे।",
"Administrator:":"एडमिन:",
"on the computer that runs Relay, open the Relay folder and double-click":"जिस कंप्यूटर पर Relay चलता है, उसमें Relay फ़ोल्डर खोलें और इस पर डबल-क्लिक करें:",
". Your records stay as they are.":"। आपके रिकॉर्ड वैसे ही रहेंगे।",
"See every hospital machine on one screen.":"अस्पताल की हर मशीन, एक ही स्क्रीन पर।",
"Relay shows which equipment is down, who is fixing it and why it is waiting.":"Relay बताता है कि कौन सा उपकरण बंद है, उसे कौन ठीक कर रहा है और काम क्यों रुका है।",
"Repairs":"मरम्मत",
"Checks":"जाँच",
"Service dates":"सर्विस की तारीखें",
"Every device by ward, with its status.":"हर वार्ड के उपकरण और उनकी स्थिति।",
"Who is fixing what, and what is late.":"कौन क्या ठीक कर रहा है और किसमें देरी है।",
"Records, calibration and contracts that need action.":"रिकॉर्ड, कैलिब्रेशन और अनुबंध जिन पर कार्रवाई चाहिए।",
"The next service for each device.":"हर उपकरण की अगली सर्विस।",
"Target 4 hours":"लक्ष्य 4 घंटे",
"Valve ordered":"वाल्व मँगाया गया",
"Checked":"जाँचा गया",
"Signed off":"पुष्टि हुई",
"Approved":"स्वीकृत",
"By the admin":"एडमिन द्वारा",
"Next service":"अगली सर्विस",
"In 90 days":"90 दिन में",
"Every job has an owner, a deadline and a reason if it is waiting.":"हर काम का एक ज़िम्मेदार, समय सीमा और रुकने का कारण दर्ज होता है।",
"The technician signs off the work. An admin approves it.":"तकनीशियन काम की पुष्टि करता है। एडमिन उसे स्वीकृत करता है।",
"Back in use, with its history, costs and next service date on record.":"फिर इस्तेमाल में। इतिहास, खर्च और अगली सर्विस की तारीख दर्ज।",
"Most urgent":"सबसे ज़रूरी",
"Open this device":"यह उपकरण खोलें",
"Service due":"सर्विस बाकी",
"Every device is working.":"सभी उपकरण चालू हैं।",
"Add your first device to begin.":"शुरू करने के लिए पहला उपकरण जोड़ें।",
"Critical faults are overdue after 4 elapsed hours. Open a card for details.":"अति गंभीर खराबी 4 घंटे बाद देर मानी जाती है। विवरण के लिए कार्ड खोलें।",
"Waiting for vendor visit":"वेंडर का इंतज़ार",
"Waiting for parts":"पार्ट्स का इंतज़ार",
"Waiting for approval or budget":"स्वीकृति या बजट का इंतज़ार",
"Search name, asset tag, or location":"नाम, एसेट टैग या जगह खोजें",
"Last service not recorded":"पिछली सर्विस दर्ज नहीं",
"One time":"एक बार",
"The latest entry sets the next due date. Older certificates stay in device history.":"नई एंट्री से अगली तारीख तय होती है। पुराने प्रमाणपत्र उपकरण के इतिहास में रहते हैं।",
"Use parts from an open task to deduct stock and record usage.":"स्टॉक घटाने और उपयोग दर्ज करने के लिए खुले काम से पार्ट्स लगाएँ।",
"Latest 100 movements":"पिछले 100 बदलाव",
"Verify new devices within 7 days":"नए उपकरण 7 दिन में जाँचें",
"Counts checks that fell due in the period, plus any still outstanding.":"इसमें इस अवधि की और अब तक बाकी जाँच गिनी गई हैं।",
"Working hours lost by weekday over 30 days. Stronger colour means more hours. Monthly columns compare the same elapsed time in each month, capped at month end.":"30 दिन में हर वार के बंद रहे कार्य घंटे। गहरा रंग यानी ज़्यादा घंटे। महीने वाले कॉलम दोनों महीनों के बराबर दिनों की तुलना करते हैं।",
"Uses current departments and active equipment. Location fills in for missing departments.":"इसमें मौजूदा विभाग और चालू सूची के उपकरण हैं। विभाग न हो तो जगह दिखती है।",
"A higher score suggests a closer look at maintenance history. This is not a failure probability or clearance for use.":"ज़्यादा अंक यानी रखरखाव का इतिहास ध्यान से देखें। यह खराब होने की संभावना या इस्तेमाल की मंज़ूरी नहीं है।",
"How scores are calculated":"अंक कैसे बनते हैं",
"Two or more outages earn 10 points each, up to 40. More downtime than the preceding equal period adds 30. Each ₹1,000 of repair costs, rounded up, adds one point, capped at 30.":"दो या ज़्यादा बार बंद होने पर हर बार के 10 अंक, अधिकतम 40। पिछली बराबर अवधि से ज़्यादा बंद समय पर 30 अंक। हर ₹1,000 मरम्मत खर्च पर 1 अंक, अधिकतम 30।",
"Enter a replacement estimate":"नए उपकरण की अनुमानित कीमत लिखें",
"No signals in this period":"इस अवधि में कोई संकेत नहीं",
"Repeat failures are two or more separate outages.":"बार-बार की खराबी यानी दो या ज़्यादा बार बंद होना।",
"CSV exports include the full active fleet. Add expenses when saving repair updates or restoring a device.":"CSV में सभी चालू सूची के उपकरण आते हैं। खर्च मरम्मत अपडेट करते या उपकरण चालू करते समय जोड़ें।",
"Recalls & safety alerts":"रिकॉल और सुरक्षा अलर्ट",
"Find out if a recall or CDSCO alert affects the equipment in your hospital.":"देखें कि कोई रिकॉल या CDSCO अलर्ट आपके अस्पताल के उपकरण पर लागू है या नहीं।",
"Check now":"अभी जाँचें",
"Needs review":"समीक्षा चाहिए",
"Model or serial matches":"मॉडल या सीरियल मिलता है",
"Possible":"संभव",
"Same maker & device type":"वही निर्माता और प्रकार",
"Confirmed affected":"प्रभावित पाए गए",
"Marked by your team":"आपकी टीम ने दर्ज किए",
"Devices checked":"जाँचे गए उपकरण",
"All devices have details":"सभी उपकरणों का विवरण है",
"Your equipment":"आपके उपकरण",
"India notices":"भारत के नोटिस",
"Latest FDA recalls":"नए FDA रिकॉल",
"Real FDA notices":"असली FDA नोटिस",
"Your serial/lot is listed":"आपका सीरियल/लॉट सूची में है",
"Model match":"मॉडल मिलता है",
"Distributed in India":"भारत में वितरित",
"Worldwide distribution":"दुनिया भर में वितरित",
"Affects this device":"इस उपकरण पर लागू है",
"Not our device":"हमारा उपकरण नहीं",
"Same manufacturer":"वही निर्माता",
"Tip: add this device's serial number so Relay can tell you if your exact unit is listed.":"सुझाव: सीरियल नंबर जोड़ें ताकि Relay बता सके कि आपका यही उपकरण सूची में है या नहीं।",
"Reviewed":"समीक्षा हुई",
"No recalls found":"कोई रिकॉल नहीं मिला",
"No recalls found for your equipment":"आपके उपकरणों के लिए कोई रिकॉल नहीं मिला",
"What do recall classes and match types mean?":"रिकॉल की श्रेणी और मिलान का क्या अर्थ है?",
"Could cause serious injury or death. Act immediately.":"गंभीर चोट या मृत्यु हो सकती है। तुरंत कार्रवाई करें।",
"May cause temporary or reversible harm.":"अस्थायी या ठीक हो सकने वाला नुकसान हो सकता है।",
"Unlikely to cause harm, but still not compliant.":"नुकसान की संभावना कम है, पर नियम के अनुसार नहीं है।",
"The recall lists your exact serial or lot number. Treat as affected.":"रिकॉल में आपका यही सीरियल या लॉट नंबर है। इसे प्रभावित मानें।",
"Your model is named. Check the serial/lot ranges in the details.":"आपके मॉडल का नाम है। विवरण में सीरियल/लॉट नंबर देखें।",
"Same maker and device type. Usually not yours, but worth a glance.":"वही निर्माता और प्रकार। अक्सर आपका नहीं होता, फिर भी देख लें।",
"CDSCO alerts and manufacturer field safety notices (FSNs) arrive by email, letter or on the regulator's website. Add each one here and Relay instantly checks it against every device you own.":"CDSCO अलर्ट और निर्माता के सुरक्षा नोटिस (FSN) ईमेल, पत्र या वेबसाइट से आते हैं। उन्हें यहाँ जोड़ें, Relay तुरंत आपके हर उपकरण से मिलान करेगा।",
"CDSCO medical device alerts":"CDSCO मेडिकल डिवाइस अलर्ट",
"CDSCO product recalls":"CDSCO उत्पाद रिकॉल",
"Report an adverse event (MvPI)":"दुष्प्रभाव की सूचना दें (MvPI)",
"Add notice":"नोटिस जोड़ें",
"No notices recorded yet":"अभी कोई नोटिस दर्ज नहीं",
"When you receive a CDSCO alert or a manufacturer field safety notice, choose":"CDSCO अलर्ट या निर्माता का सुरक्षा नोटिस मिलने पर यह चुनें:",
"Only recalls that may reach India":"सिर्फ़ वे रिकॉल जो भारत आ सकते हैं",
"Search maker, product or reason":"निर्माता, उत्पाद या कारण खोजें",
"Details about this recall":"इस रिकॉल का विवरण",
"For recall checks":"रिकॉल जाँच के लिए",
"(from the device label, optional)":"(उपकरण के लेबल से, ज़रूरी नहीं)",
"Optional":"ज़रूरी नहीं",
"Device resources":"उपकरण की सामग्री",
"No troubleshooting notes yet.":"अभी कोई सुधार नोट नहीं।",
"Edit profile":"प्रोफ़ाइल बदलें",
"Edit coverage":"वारंटी/अनुबंध बदलें",
"Edit cost":"खर्च बदलें",
"Mark idle":"खाली दर्ज करें",
"No calibrations recorded.":"कोई कैलिब्रेशन दर्ज नहीं।",
"Vendor":"वेंडर",
"Contact":"संपर्क",
"A technician must sign the checklist.":"तकनीशियन को जाँच सूची की पुष्टि करनी होगी।",
"Your account":"आपका खाता",
"Manage users":"यूज़र प्रबंधन",
"Activity log":"गतिविधि लॉग",
"Database backups":"डेटा बैकअप",
"Change my password":"मेरा पासवर्ड बदलें",
"Clinic working hours":"अस्पताल के काम के घंटे",
"Effective from":"कब से लागू",
"Earlier dates keep their hours. Saving replaces any schedule on this date until the next change. Backdating revises affected reports.":"पिछली तारीखों का समय वही रहेगा। सेव करने पर इस तारीख से अगले बदलाव तक नया समय लागू होगा। पुरानी तारीख चुनने पर रिपोर्ट बदल जाएँगी।",
"Schedule history and planned changes":"समय का इतिहास और आने वाले बदलाव",
"Original hours":"मूल समय",
"Monday":"सोमवार",
"Tuesday":"मंगलवार",
"Wednesday":"बुधवार",
"Thursday":"गुरुवार",
"Friday":"शुक्रवार",
"Saturday":"शनिवार",
"Sunday":"रविवार",
"Save hours":"समय सेव करें",
"Device details for recall checks":"रिकॉल जाँच के लिए उपकरण विवरण",
"Edit device details":"उपकरण विवरण बदलें",
"Copy these from the label or rating plate on the device. Manufacturer is required for checks; model and serial number make them exact.":"ये जानकारी उपकरण के लेबल से लिखें। जाँच के लिए निर्माता ज़रूरी है; मॉडल और सीरियल नंबर से जाँच सटीक होती है।",
"Serial / lot":"सीरियल / लॉट",
"Save and check":"सेव करके जाँचें",
"Add a recall notice":"रिकॉल नोटिस जोड़ें",
"Enter what the notice says. Relay matches it against every device by manufacturer, model and serial/lot number.":"नोटिस की जानकारी लिखें। Relay निर्माता, मॉडल और सीरियल/लॉट नंबर से हर उपकरण का मिलान करता है।",
"Source":"स्रोत",
"CDSCO alert":"CDSCO अलर्ट",
"Manufacturer notice (FSN)":"निर्माता का नोटिस (FSN)",
"Distributor notice":"वितरक का नोटिस",
"State health department":"राज्य स्वास्थ्य विभाग",
"Other":"अन्य",
"Reference number":"संदर्भ नंबर",
"Date issued":"जारी होने की तारीख",
"Product name":"उत्पाद का नाम",
"Affected models (optional)":"प्रभावित मॉडल (ज़रूरी नहीं)",
"Affected serial or lot numbers (optional)":"प्रभावित सीरियल या लॉट नंबर (ज़रूरी नहीं)",
"How serious is it?":"यह कितना गंभीर है?",
"Class I: Serious. Could cause serious injury or death. Act immediately.":"Class I: गंभीर। गंभीर चोट या मृत्यु हो सकती है। तुरंत कार्रवाई करें।",
"Class II: Moderate. May cause temporary or reversible harm.":"Class II: मध्यम। अस्थायी या ठीक हो सकने वाला नुकसान हो सकता है।",
"Class III: Low. Unlikely to cause harm, but still not compliant.":"Class III: कम। नुकसान की संभावना कम है, पर नियम के अनुसार नहीं है।",
"Serious":"गंभीर",
"Moderate":"मध्यम",
"What the notice asks you to do (optional)":"नोटिस में क्या करने को कहा है (ज़रूरी नहीं)",
"Link to the notice (optional)":"नोटिस का लिंक (ज़रूरी नहीं)",
"Separate with commas":"कॉमा से अलग करें",
"Assign multiple tasks":"एक साथ कई काम सौंपें",
"Assign selected":"चुने हुए सौंपें",
"Recall affects this device":"रिकॉल इस उपकरण पर लागू है",
"Take the device out of service now":"उपकरण को अभी सेवा से हटाएँ",
"Logs a fault so lost hours are counted. Close it from the Event log after the manufacturer's fix.":"खराबी दर्ज होगी ताकि बंद समय गिना जाए। निर्माता के सुधार के बाद इसे गतिविधि सूची से पूरा करें।",
"Logs a fault so lost hours are counted. Close it from the Event log after the manufacturer's fix. Recommended for Class I recalls.":"खराबी दर्ज होगी ताकि बंद समय गिना जाए। निर्माता के सुधार के बाद इसे गतिविधि सूची से पूरा करें। Class I रिकॉल में यही सलाह है।",
"Note (optional)":"नोट (ज़रूरी नहीं)",
"Save":"सेव करें",
"Close":"बंद करें",
"Early Alert":"शुरुआती चेतावनी",
"Recall Confirmed":"रिकॉल पक्का",
"Ongoing":"जारी",
"Product":"उत्पाद",
"Reason":"कारण",
"What to do":"क्या करें",
"Affected codes / lots":"प्रभावित कोड / लॉट",
"Distribution":"वितरण",
"Reported":"सूचना की तारीख",
"Open FDA record":"FDA का पेज खोलें",
"Service date":"सर्विस की तारीख",
"Work performed (optional)":"किया गया काम (ज़रूरी नहीं)",
"Next service date":"अगली सर्विस की तारीख",
"Repeat every (days)":"कितने दिन में दोहराएँ",
"Remind me this many days before":"कितने दिन पहले याद दिलाएँ",
"Reminders appear on Overview and Maintenance. Use 0 for a reminder on the due date.":"रिमाइंडर मुख्य पेज और रखरखाव में दिखते हैं। उसी दिन याद दिलाने के लिए 0 लिखें।",
"Cancel this plan":"यह योजना रद्द करें",
"Save plan":"योजना सेव करें",
"Leave blank for one service":"एक बार की सर्विस के लिए खाली छोड़ें",
"Completed on (optional)":"पूरा होने की तारीख (ज़रूरी नहीं)",
"Next due / certificate expiry":"अगली तारीख / प्रमाणपत्र समाप्ति",
"Reminder days":"रिमाइंडर के दिन",
"Certificate · max 4 MiB":"प्रमाणपत्र · अधिकतम 4 MiB",
"Reference or notes":"संदर्भ या नोट",
"Save calibration":"कैलिब्रेशन सेव करें",
"New spare part":"नया स्पेयर पार्ट",
"Minimum quantity":"न्यूनतम मात्रा",
"Quantity":"मात्रा",
"Save stock":"स्टॉक सेव करें",
"Verify record":"रिकॉर्ड जाँचें",
"I have seen this device and its record is correct.":"मैंने यह उपकरण देखा है और इसका रिकॉर्ड सही है।",
"Why is this repair waiting?":"यह मरम्मत क्यों रुकी है?",
"Waiting for":"किसका इंतज़ार",
"Nothing, work is moving":"कुछ नहीं, काम चल रहा है",
"Approval or budget":"स्वीकृति या बजट",
"Spare part":"स्पेयर पार्ट",
"Save reason":"कारण सेव करें",
"Service contact or phone":"सर्विस संपर्क या फ़ोन",
"Service contract number":"सर्विस अनुबंध नंबर",
"Service contract ends":"सर्विस अनुबंध की समाप्ति",
"Leave a field blank to clear it. Renewals are highlighted 30 days in advance.":"जानकारी हटाने के लिए खाली छोड़ें। नवीनीकरण 30 दिन पहले दिखने लगता है।",
"Save coverage":"जानकारी सेव करें",
"In progress":"चल रहा है",
"New":"नया",
"Review":"समीक्षा",
"Resolved":"पूरा",
"In team mode, a technician signs each checklist and a different admin approves the repair.":"टीम मोड में तकनीशियन जाँच सूची की पुष्टि करता है और कोई दूसरा एडमिन मरम्मत स्वीकृत करता है।",
"Restoration policy":"चालू करने का नियम",
"Team approval":"टीम की स्वीकृति",
"Solo demo · direct admin restoration":"अकेले उपयोग · एडमिन सीधे चालू करे",
"Solo mode allows an admin to restore unsigned reports. Policy changes appear in the activity log.":"इस मोड में एडमिन बिना पुष्टि के उपकरण चालू कर सकता है। नियम में बदलाव गतिविधि लॉग में दिखते हैं।",
"Save policy":"नियम सेव करें",
"Hours from the fault start time":"खराबी शुरू होने से कितने घंटे",
"Applies to current and new critical faults, including nights and holidays. Dashboard alerts are always active.":"यह सभी अति गंभीर खराबियों पर लागू है, रात और छुट्टी में भी। स्क्रीन के अलर्ट हमेशा चालू रहते हैं।",
"Email the assigned technician and active admins once per overdue fault":"देरी होने पर तकनीशियन और एडमिन को एक बार ईमेल भेजें",
"Email delivery needs SMTP environment settings. See the README.":"ईमेल के लिए SMTP सेटिंग चाहिए। README देखें।",
"Save settings":"सेटिंग सेव करें",
"Equipment QR label":"उपकरण का QR लेबल",
"Local computer":"यही कंप्यूटर",
"Local label":"इस कंप्यूटर का लेबल",
"· Scan on this computer or enter the printed code.":"· इसी कंप्यूटर पर स्कैन करें या छपा हुआ कोड लिखें।",
"Use a phone on the same Wi-Fi":"उसी Wi-Fi पर फ़ोन इस्तेमाल करें",
"Restart Relay with":"Relay को इससे फिर चालू करें:",
", keeping any database options. Open this label again to get the phone QR code. Use fictional data on trusted Wi-Fi only. The connection uses HTTP.":", डेटाबेस के विकल्प वही रखें। फ़ोन का QR कोड पाने के लिए यह लेबल फिर खोलें। सिर्फ़ भरोसेमंद Wi-Fi पर नमूना डेटा के साथ इस्तेमाल करें। कनेक्शन HTTP है।",
"Print label":"लेबल छापें",
"Save QR (SVG)":"QR सेव करें (SVG)",
"Scan equipment":"उपकरण स्कैन करें",
"Label code or scanned link":"लेबल कोड या स्कैन किया लिंक",
"Open history":"इतिहास खोलें",
"Use camera":"कैमरा इस्तेमाल करें",
"Use a USB scanner or type the code under the QR. Camera scanning needs a browser with QR detection.":"USB स्कैनर लगाएँ या QR के नीचे का कोड लिखें। कैमरे से स्कैन के लिए QR पहचानने वाला ब्राउज़र चाहिए।",
"Enter the 12-character code":"12 अक्षरों का कोड लिखें",
"Import equipment":"उपकरण इंपोर्ट करें",
"Copy the cells from Excel, including the heading row, and paste them here. Or choose a CSV file.":"Excel से शीर्षक वाली पंक्ति सहित सेल कॉपी करके यहाँ पेस्ट करें। या CSV फ़ाइल चुनें।",
"CSV file (optional)":"CSV फ़ाइल (ज़रूरी नहीं)",
"Equipment list":"उपकरणों की सूची",
"Needed: Asset tag, Equipment, Location. Also accepted: Manufacturer, Model, Serial number, Vendor, Contact, Service contract, Warranty ends, Contract ends, Next service, Next calibration. Dates can be 31/01/2027 or 2027-01-31.":"ज़रूरी कॉलम: Asset tag, Equipment, Location. ये भी चलेंगे: Manufacturer, Model, Serial number, Vendor, Contact, Service contract, Warranty ends, Contract ends, Next service, Next calibration. कॉलम के नाम अंग्रेज़ी में रखें। तारीख 31/01/2027 या 2027-01-31 लिखें।",
"Customize overview":"मुख्य पेज बदलें",
"Role overview":"भूमिका के अनुसार सारांश",
"Fleet measures":"मुख्य आँकड़े",
"Status board":"स्थिति बोर्ड",
"Changes are saved in this browser for your account.":"बदलाव इस ब्राउज़र में आपके खाते के लिए सेव होते हैं।",
"Use compact layout":"छोटा लेआउट रखें",
"Restore default layout":"मूल लेआउट वापस लाएँ",
"Recalls come from the US FDA enforcement database and the notices your team records. CDSCO does not publish a data feed, so record its alerts in “India notices”.":"रिकॉल US FDA के डेटाबेस और आपकी टीम के दर्ज नोटिस से आते हैं। CDSCO डेटा फ़ीड नहीं देता, इसलिए उसके अलर्ट “भारत के नोटिस” में दर्ज करें।",
"The 30 most recent US FDA device recalls. Recalls that match your equipment appear under “Your equipment”.":"US FDA के 30 सबसे नए रिकॉल। आपके उपकरण से मिलने वाले रिकॉल “आपके उपकरण” में दिखते हैं।",
"Idle":"खाली",
"Trained staff":"प्रशिक्षित स्टाफ़",
"Choose a device":"उपकरण चुनें",
"Users":"यूज़र",
"Add user":"यूज़र जोड़ें",
"Current password":"मौजूदा पासवर्ड",
"New password":"नया पासवर्ड",
"Type the new password again":"नया पासवर्ड फिर लिखें"
};
const units=t=>t.replace(/\bdays?\b/g,'दिन').replace(/\bmin\b/g,'मिनट').replace(/\bh\b/g,'घंटे');
const MONTHS={Jan:'जनवरी',Feb:'फ़रवरी',Mar:'मार्च',Apr:'अप्रैल',May:'मई',Jun:'जून',Jul:'जुलाई',Aug:'अगस्त',Sep:'सितंबर',Oct:'अक्टूबर',Nov:'नवंबर',Dec:'दिसंबर'};
const MONTH='(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)';
// Both browser date orders: "Jan 4, 2027" and "4 Jan 2027".
const date=text=>text.replace(new RegExp(`\\b${MONTH} (\\d{1,2})(?:, (\\d{4}))?\\b`,'g'),(_,m,d,y)=>`${d} ${MONTHS[m.slice(0,3)]}${y?' '+y:''}`)
  .replace(new RegExp(`\\b(\\d{1,2}) ${MONTH}\\b`,'g'),(_,d,m)=>`${d} ${MONTHS[m.slice(0,3)]}`);
const DATE=`(?:${MONTH} \\d{1,2}(?:, \\d{4})?|\\d{1,2} ${MONTH}(?: \\d{4})?)(?:, \\d{1,2}:\\d{2}(?: ?[APap][Mm])?)?`;
const onDate=(before,after)=>[new RegExp(`^${before}${DATE}$`),text=>after(date(text.replace(new RegExp('^'+before),'')))];
const PATTERNS=[
  onDate('',d=>d),onDate('Due ',d=>d+' को होना है'),onDate('Last service ',d=>'पिछली सर्विस '+d),onDate('Next service ',d=>'अगली सर्विस '+d),onDate('Critical deadline · ',d=>'अति गंभीर समय सीमा · '+d),
  [/^Verified (.+) by (.+)$/,(_,d,who)=>`${date(d)} को ${who} ने जाँचा`],[/^of (\d+) working$/,'$1 में से चालू'],
  [/^(\d+) due today or soon$/,'$1 आज या जल्द'],[/^(\d+) scheduled$/,'$1 तय'],[/^(\d+) without a plan$/,'$1 बिना योजना'],[/^Remind (\d+) days before$/,'$1 दिन पहले याद दिलाएँ'],
  [/^(\d+) calibrations? due$/,'$1 कैलिब्रेशन बाकी'],[/^(\d+) devices? not scheduled$/,'$1 उपकरणों की तारीख तय नहीं'],[/^(\d+) parts? at or below minimum$/,'$1 पार्ट न्यूनतम या कम'],
  [/^(\d+) of (\d+) due in (\d+) days$/,'$3 दिन में बाकी $2 में से $1'],[/^(\d+) of (\d+)$/,'$2 में से $1'],[/^Past target by (\d+) hours?$/,'लक्ष्य से $1 घंटे देर'],
  [/^Warranty ended (\d+) days? ago$/,'वारंटी $1 दिन पहले समाप्त'],[/^Service contract ends in (\d+) days?$/,'सर्विस अनुबंध $1 दिन में समाप्त'],[/^Warranty ends in (\d+) days?$/,'वारंटी $1 दिन में समाप्त'],[/^Service contract ended (\d+) days? ago$/,'सर्विस अनुबंध $1 दिन पहले समाप्त'],
  [/^(Critical|High|Normal|Low) (\d+) h$/,(_,k,n)=>`${HINDI[k]} ${n} घंटे`],[/^([\d.]+) h$/,'$1 घंटे'],
  [/^Downtime rose from (\d+) to (\d+) min$/,'बंद समय $1 से बढ़कर $2 मिनट'],[/^INR ([\d,.]+) spent on repairs$/,'मरम्मत पर ₹$1 खर्च'],[/^₹([\d,.]+) in repairs$/,'मरम्मत पर ₹$1'],[/^₹([\d,.]+) lifetime$/,'अब तक ₹$1'],[/^in (\d+) days$/,'$1 दिन में'],
  [/^Selected devices · last (\d+) days · highest spend first\. Repeat failures are two or more separate outages\.$/,'चुने हुए उपकरण · पिछले $1 दिन · ज़्यादा खर्च पहले। बार-बार की खराबी यानी दो या ज़्यादा बार बंद होना।'],
  [/^All devices · (\d+)$/,'सभी उपकरण · $1'],[/^Repeat failures · (\d+)$/,'बार-बार खराबी · $1'],[/^Expired or due in 30 days · (\d+)$/,'समाप्त या 30 दिन में · $1'],
  [/^(\d+) missing manufacturer$/,'$1 में निर्माता नहीं लिखा'],[/^(\d+) devices? can't be checked yet$/,'$1 उपकरण की जाँच अभी नहीं हो सकती'],[/^(.+): add the manufacturer and model from the device label\.$/,'$1: उपकरण के लेबल से निर्माता और मॉडल जोड़ें।'],
  [/^(\d+) to review$/,'$1 की समीक्षा बाकी'],[/^(\d+) recalls? to review$/,'$1 रिकॉल की समीक्षा बाकी'],[/^(Class I{1,3}) · (Serious|Moderate|Low)$/,(_,c,k)=>`${c} · ${{Serious:'गंभीर',Moderate:'मध्यम',Low:'कम'}[k]}`],
  [/^Model (.+) is named in the recall$/,'रिकॉल में मॉडल $1 का नाम है'],[/^Serial\/lot (.+) is listed$/,'सीरियल/लॉट $1 सूची में है'],[/^Recall covers a (.+) from this maker$/,'रिकॉल इस निर्माता के $1 पर है'],
  [/^(\d+) other (.+) recalls? from the last 3 years\. Usually not yours; open to check\.$/,'पिछले 3 साल के $1 और रिकॉल ($2)। अक्सर आपके नहीं होते; देखने के लिए खोलें।'],
  [/^(\d+) failures? · MTBF is working uptime divided by failures\. A dash means insufficient data\.$/,'$1 खराबी · MTBF यानी चालू समय ÷ खराबियों की संख्या। डैश का मतलब डेटा कम है।'],
  [/^Service history \((\d+)\)$/,'सर्विस इतिहास ($1)'],[/^Move report #(\d+)$/,'रिपोर्ट #$1 की स्थिति बदलें'],[/^Next service will be due (\d+) days after this service\. Open faults stay open\.$/,'अगली सर्विस इसके $1 दिन बाद होगी। खुली खराबियाँ खुली रहेंगी।'],
  [/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(–(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))? (\d\d:\d\d–\d\d:\d\d)$/,(_,a,b,t)=>`${HINDI[a]}${b?'–'+HINDI[b.slice(1)]:''} ${t}`],
  [/^Checked (\d.+) · Live US FDA data$/,'$1 बजे जाँचा · US FDA का ताज़ा डेटा'],
  [/^Fleet overview · (.+)$/,'सभी उपकरण · $1'],[/^Highest review score · (.+)$/,'सबसे ज़्यादा समीक्षा अंक · $1'],[/^(.+) is now unavailable\.$/,'$1 अब उपलब्ध नहीं है।'],[/^(.+) fleet · Updated (.+)$/,'$1 fleet · अपडेट $2'],
  [/^(\d+) unavailable · (\d+) down · (\d+) in repair$/,'$1 उपलब्ध नहीं · $2 बंद · $3 मरम्मत में'],[/^· (\d+) critical overdue$/,'· $1 अति गंभीर में देरी'],
  [/^(\d+) in repair · (\d+) down$/,'$1 मरम्मत में · $2 बंद'],[/^(\d+) of (\d+) devices available$/,'$2 में से $1 उपकरण उपलब्ध'],[/^(\d+) overdue$/,'$1 में देरी'],
  [/^(\d+) departments? · ([\d.]+) h lost this month$/,'$1 विभाग · इस महीने $2 घंटे बंद'],[/^([\d.]+) h lost$/,'$1 घंटे बंद'],[/^(\d+) to review · (\d+) planned$/,'$1 की समीक्षा · $2 तय'],
  [/^Outbox · (\d+)$/,'आउटबॉक्स · $1'],[/^All · (\d+)$/,'सभी · $1'],[/^Down · (\d+)$/,'बंद · $1'],[/^In repair · (\d+)$/,'मरम्मत में · $1'],[/^Working · (\d+)$/,'चालू · $1'],
  [/^All tasks · (\d+)$/,'सभी काम · $1'],[/^Unassigned · (\d+)$/,'बिना सौंपे · $1'],[/^Overdue · (\d+)$/,'देरी · $1'],[/^New · (\d+)$/,'नए · $1'],[/^In progress · (\d+)$/,'चल रहे · $1'],[/^Waiting for parts · (\d+)$/,'पार्ट्स का इंतज़ार · $1'],[/^Review · (\d+)$/,'समीक्षा · $1'],[/^Resolved · (\d+)$/,'पूरे · $1'],
  [/^Unavailable ((?:\d+ (?:days?|h|min) ?)+)$/,(_,t)=>units(t)+' से उपलब्ध नहीं'],[/^(?:\d+ (?:days?|h|min) ?)+$/,t=>units(t)],
  [/^Use instead: (.+)$/,'इसकी जगह लें: $1'],[/^Reliability · (\d+) days$/,'भरोसेमंद स्थिति · $1 दिन'],[/^Every (\d+) days · Remind (\d+) days before$/,'हर $1 दिन · $2 दिन पहले याद दिलाएँ'],
  [/^(\d+) actions? in total$/,'कुल $1 काम'],[/^(Calibration|Maintenance|Record check) overdue by (\d+) days?$/,(_,k,n)=>`${KIND[k]}: ${n} दिन की देरी`],[/^(Calibration|Maintenance|Record check) due in (\d+) days?$/,(_,k,n)=>`${KIND[k]}: ${n} दिन में होना है`],
  [/^(\d+) days left$/,'$1 दिन बाकी'],[/^Report #(\d+) · Open$/,'रिपोर्ट #$1 · खुली'],[/^Report #(\d+) · Closed$/,'रिपोर्ट #$1 · बंद'],
  [/^#(\d+): (.+)\. Report again only if this is a new problem\.$/,'#$1: $2. सिर्फ़ नई खराबी हो तो फिर दर्ज करें।'],
  [/^Reported (\d+) times in (\d+) days\. Ask for a full inspection or consider replacing it\.$/,'$2 दिन में $1 बार दर्ज हुई। पूरी जाँच कराएँ या बदलने पर विचार करें।'],
  [/^device with repeat problems \(.+\)$/,'उपकरण में बार-बार खराबी (90 दिन में 3 या ज़्यादा)'],[/^devices with repeat problems \(.+\)$/,'उपकरणों में बार-बार खराबी (90 दिन में 3 या ज़्यादा)'],[/^devices? to review \(score 40 or more\)$/,'उपकरण की समीक्षा करें (अंक 40 या ज़्यादा)']
];
const KIND={Calibration:'कैलिब्रेशन',Maintenance:'रखरखाव','Record check':'रिकॉर्ड जाँच'};
const ENGLISH=new Map(Object.entries(HINDI).map(([en,hi])=>[hi,en]));
const ATTRIBUTES=['aria-label','title','placeholder'];
const kept=new WeakMap();   // node -> {key: {from, to}}
let hindi=false;
try{hindi=localStorage.getItem('relay-language')==='hi';}catch{}

function toHindi(text){
  const clean=text.trim().replace(/\s+/g,' ');
  if(!clean) return text;
  let result=Object.hasOwn(HINDI,clean)?HINDI[clean]:null;
  if(result===null) for(const [test,value] of PATTERNS) if(test.test(clean)){result=clean.replace(test,value);break;}
  if(result===null&&clean.includes('·')){
    // "Imaging · Last service not recorded": translate the parts Relay wrote and leave the rest.
    const parts=clean.split(/(\s*·\s*)/), turned=parts.map((part,i)=>i%2||!part?part:toHindi(part));
    if(turned.some((part,i)=>part!==parts[i])) result=turned.join('');
  }
  return result===null?text:text.match(/^\s*/)[0]+result+text.match(/\s*$/)[0];
}
function change(node,key,read,write){
  const now=read();
  if(now===null) return;
  const notes=kept.get(node)||{}, last=notes[key];
  if(hindi){
    if(last?.to===now) return;
    const to=toHindi(now);
    if(to===now) return;
    notes[key]={from:now,to}; kept.set(node,notes); write(to);
  }else if(last?.to===now){delete notes[key];write(last.from);}
  else if(ENGLISH.has(now.trim())&&key!=='text') write(ENGLISH.get(now.trim()));
}
function visit(node){
  if(node.nodeType===3){
    const parent=node.parentElement;
    // Text that staff typed is never changed.
    if(!parent||parent.closest('script,style,textarea,#language,[translate=no]')) return;
    if(parent.tagName==='OPTION'&&!parent.hasAttribute('value')) parent.setAttribute('value',parent.textContent);
    change(node,'text',()=>node.nodeValue,value=>{node.nodeValue=value;});
  }else if(node.nodeType===1){
    for(const name of ATTRIBUTES) if(node.hasAttribute(name)) change(node,name,()=>node.getAttribute(name),value=>node.setAttribute(name,value));
    node.childNodes.forEach(visit);
  }
}
const watcher=new MutationObserver(list=>{
  if(!hindi) return;
  for(const m of list) if(m.type==='childList') m.addedNodes.forEach(visit); else if(m.type==='characterData') visit(m.target);
    else change(m.target,m.attributeName,()=>m.target.getAttribute(m.attributeName),value=>m.target.setAttribute(m.attributeName,value));
});
const button=document.querySelector('#language');
function apply(){
  document.documentElement.lang=hindi?'hi':'en';
  button.textContent=hindi?'English':'हिन्दी';
  button.lang=hindi?'en':'hi';
  button.setAttribute('aria-label',hindi?'Show Relay in English':'Relay को हिन्दी में देखें');
  visit(document.body);
}
button.addEventListener('click',()=>{
  hindi=!hindi;
  try{localStorage.setItem('relay-language',hindi?'hi':'en');}catch{}
  apply();
});
watcher.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRIBUTES});
apply();
})();
