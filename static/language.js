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
'Shift handover':'शिफ्ट हैंडओवर','Check the note and add anything the next shift needs.':'नोट जाँचें और अगली शिफ्ट के लिए ज़रूरी बात जोड़ें।','Do not add patient names or details.':'मरीज़ का नाम या जानकारी न लिखें।','Copy note':'नोट कॉपी करें','Open in WhatsApp':'WhatsApp में खोलें','Copied. Paste it into a message or your handover register.':'कॉपी हो गया। इसे संदेश या हैंडओवर रजिस्टर में पेस्ट करें।',
'Device unavailable':'उपकरण उपलब्ध नहीं','View':'देखें','Dismiss':'हटाएँ','Problem reported. Device marked as down.':'खराबी दर्ज हुई। उपकरण बंद दिखाया गया है।','Repair update saved':'मरम्मत अपडेट सेव हुआ','Device added':'उपकरण जोड़ा गया'
};
const units=t=>t.replace(/\bdays?\b/g,'दिन').replace(/\bmin\b/g,'मिनट').replace(/\bh\b/g,'घंटे');
const PATTERNS=[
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
