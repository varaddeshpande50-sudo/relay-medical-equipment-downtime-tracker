'use strict';

// Translate interface copy locally, without replacing form nodes or submitting translated values.
const hindiCopy={
  '3D campus':'3D परिसर','Hospital explorer':'अस्पताल दृश्य','Live network':'लाइव नेटवर्क',
  'Safety & training':'सुरक्षा और प्रशिक्षण','Financial review':'वित्तीय समीक्षा','Safety quarantine':'सुरक्षा रोक',
  'Quarantined':'उपयोग पर रोक','Flag safety risk':'सुरक्षा जोखिम दर्ज करें','Training':'प्रशिक्षण',
  'Quarterly inspections':'त्रैमासिक निरीक्षण','Schedule inspection':'निरीक्षण तय करें','Verify certificate':'प्रमाणपत्र सत्यापित करें',
  'Log training':'प्रशिक्षण दर्ज करें','Schedule training':'प्रशिक्षण तय करें','Practical training':'व्यावहारिक प्रशिक्षण',
  'Ask Relay':'रिले से पूछें','Executive slides':'समीक्षा प्रस्तुति','Call centre':'कॉल सेंटर',
  'Five-year capital plan':'पंचवर्षीय पूंजी योजना','Quarterly incentives':'त्रैमासिक प्रोत्साहन',
  'Zonal warehouses':'क्षेत्रीय गोदाम','Purchasing signals':'खरीद संकेत','Room directory':'कक्ष सूची',
  'Quality & loans':'गुणवत्ता और उधार','Saved views':'सहेजे गए दृश्य','Fleet views':'उपकरण दृश्य','TV mode':'टीवी मोड',
  'Annual inventory audit':'वार्षिक भौतिक सत्यापन','Regional reviews':'क्षेत्रीय समीक्षा','Review deadlines':'समीक्षा समय सीमा',
  'Emergency loans':'आपातकालीन उधार','Repair or replace?':'मरम्मत या बदलाव?','Track repair':'मरम्मत की स्थिति',
  'Rate repair':'मरम्मत का मूल्यांकन','Repeat breakdowns':'बार-बार खराबी','District performance':'जिला प्रदर्शन',
  'Dictate issue':'बोलकर शिकायत दर्ज करें','Dictation language':'बोलने की भाषा','Review case':'मामले की समीक्षा',
  'Medical equipment downtime':'चिकित्सा उपकरण डाउनटाइम','Keep care':'देखभाल का सिलसिला','in motion.':'जारी रखें।',
  'Report a breakdown, track repairs and see which devices are ready for use.':'खराबी दर्ज करें, मरम्मत पर नज़र रखें और देखें कि कौन से उपकरण उपयोग के लिए तैयार हैं।',
  'QR issue reporting':'QR से शिकायत दर्ज करें','Repair history':'मरम्मत का इतिहास','Downtime reports':'डाउनटाइम रिपोर्ट',
  'Google sign-in is disabled for this workspace.':'इस कार्यक्षेत्र में Google से साइन इन बंद है।',
  'Detailed issue':'विस्तृत शिकायत','Google Forms setup':'Google Forms सेटअप','Review CSV':'CSV की समीक्षा','Device issue':'उपकरण की शिकायत',
  'Report via Google Form ↗':'Google फ़ॉर्म द्वारा शिकायत ↗','Report device downtime':'उपकरण बंद होने की रिपोर्ट','Reported by':'रिपोर्ट करने वाला',
  'Issue details':'समस्या का विवरण','Service impact':'सेवा पर प्रभाव','Downtime started':'उपकरण बंद होने का समय','Fix requested by':'मरम्मत की अपेक्षित समय सीमा',
  'Estimated repair minutes':'मरम्मत का अनुमानित समय (मिनट)','Checks already tried':'पहले की गई जाँच','Report downtime':'डाउनटाइम दर्ज करें',
  'Service stopped':'सेवा बंद','Service delayed':'सेवा में देरी','Backup in use':'वैकल्पिक उपकरण उपयोग में','Estimated repair time':'मरम्मत का अनुमानित समय',
  'Equipment markers':'उपकरण चिह्न','Hospital markers':'अस्पताल चिह्न','Accept and mark down':'स्वीकार करें और बंद दिखाएँ',
  'Ticket, unit or equipment':'टिकट, इकाई या उपकरण',Enterprise:'उद्यम', 'Field tools':'फ़ील्ड उपकरण','Mobile workspace':'मोबाइल कार्यक्षेत्र','Service desk':'शिकायत केंद्र',
  'Utilisation':'उपयोग','Procurement':'खरीद प्रबंधन','Approvals':'स्वीकृतियाँ','Hospital map':'अस्पताल मानचित्र','Report builder':'रिपोर्ट बनाएँ',
  'Log complaint':'शिकायत दर्ज करें','Complaint desk':'शिकायत कक्ष','Gate passes & standby units':'गेट पास और वैकल्पिक उपकरण',
  'Issue gate pass':'गेट पास जारी करें','Add standby':'वैकल्पिक उपकरण जोड़ें','Daily utilisation':'दैनिक उपयोग','Log usage':'उपयोग दर्ज करें',
  'Daily usage':'दैनिक उपयोग','Usage and idle time':'उपयोग और निष्क्रिय समय','Usage':'उपयोग','Idle hours':'निष्क्रिय घंटे','Cases':'मामले',
  'Equipment supply orders':'उपकरण आपूर्ति आदेश','Supply & renewals':'आपूर्ति और नवीनीकरण','New supply order':'नया आपूर्ति आदेश',
  'AMC & CMC renewals':'AMC और CMC नवीनीकरण','Request renewal':'नवीनीकरण का अनुरोध','Review renewal':'नवीनीकरण की समीक्षा',
  'Compliance & approvals':'अनुपालन और स्वीकृतियाँ','Monthly compliance':'मासिक अनुपालन','Invoice approvals':'चालान स्वीकृतियाँ',
  'Submit invoice':'चालान जमा करें','Invoice PDF':'चालान PDF','Regional officers':'क्षेत्रीय अधिकारी','Add officer':'अधिकारी जोड़ें',
  'Facility network':'अस्पताल नेटवर्क','Enrol hospital':'अस्पताल पंजीकरण','Fit sites':'सभी स्थल देखें','Load OpenStreetMap':'OpenStreetMap खोलें',
  'Custom report':'कस्टम रिपोर्ट','Save layout':'लेआउट सहेजें','Install Relay':'Relay इंस्टॉल करें','Notifications':'सूचनाएँ','Offline setup':'ऑफ़लाइन सेटअप',
  'Open faults':'खुली शिकायतें','My repairs':'मेरे मरम्मत कार्य','Renewals':'नवीनीकरण','Hospital network':'अस्पताल नेटवर्क','Awaiting approval':'स्वीकृति लंबित',
  'Send verification code':'सत्यापन कोड भेजें','Closure code':'समापन कोड','Confirm and sync':'पुष्टि करें और सिंक करें','Approval level':'स्वीकृति स्तर',
  Block:'ब्लॉक',State:'राज्य',Hospital:'अस्पताल',Paid:'भुगतान दर्ज',Submit:'भेजें',Pending:'लंबित',Supplier:'आपूर्तिकर्ता',
  'Report date':'रिपोर्ट दिनांक','Verify return':'वापसी सत्यापित करें','Verify invoice':'चालान सत्यापित करें','Record payment':'भुगतान दर्ज करें',
  'Issue order':'आदेश जारी करें','Mark shipped':'प्रेषण दर्ज करें','Receive device':'उपकरण प्राप्त करें','New end date':'नई समाप्ति तिथि',
  'Capacity in minutes':'क्षमता (मिनट)','Used minutes':'उपयोग के मिनट','Day':'दिन','Notes':'टिप्पणियाँ','No records yet':'अभी कोई रिकॉर्ड नहीं',
  'Order number':'आदेश संख्या','Invoice number':'चालान संख्या','Quantity':'मात्रा','Expected delivery':'अनुमानित डिलीवरी','Expected return':'अपेक्षित वापसी',
  'Channel':'माध्यम','Telephone':'टेलीफ़ोन','Walk-in':'प्रत्यक्ष','Reported at':'रिपोर्ट का समय','Fault details':'खराबी का विवरण','Create ticket':'टिकट बनाएँ',
  'Manage complaints, off-site repairs and replacement units.':'शिकायतें, बाहरी मरम्मत और वैकल्पिक उपकरण संभालें।',
  'Capture field reports and manage offline sync.':'फ़ील्ड रिपोर्ट दर्ज करें और ऑफ़लाइन सिंक प्रबंधित करें।',
  'Log daily activity without patient information.':'मरीज़ की जानकारी के बिना दैनिक गतिविधि दर्ज करें।',
  'Track equipment from order to receipt and review maintenance contracts.':'आदेश से प्राप्ति तक उपकरणों और रखरखाव अनुबंधों की समीक्षा करें।',
  'Review hospital grades and verify invoices.':'अस्पतालों के ग्रेड देखें और चालान सत्यापित करें।',
  'Locate enrolled hospitals and inspect their equipment.':'पंजीकृत अस्पताल और उनके उपकरण देखें।',
  'Choose measures and export a grouped report.':'मापदंड चुनें और समूहवार रिपोर्ट निर्यात करें।',
  'Lifecycle documents':'जीवनचक्र दस्तावेज़','Late milestone':'विलंबित चरण','Live reminders':'ताज़ा अनुस्मारक','No personal notifications.':'कोई व्यक्तिगत सूचना नहीं।',
  'Mark read':'पढ़ा चिह्नित करें','Mark unread':'अपठित चिह्नित करें','Snooze 1 hour':'एक घंटे के लिए टालें','Mention someone':'किसी का उल्लेख करें',
  'Device name':'उपकरण का नाम','Unique asset tag':'विशिष्ट संपत्ति टैग','Clinic location':'क्लिनिक में स्थान','Receipt date (leave blank if unknown)':'प्राप्ति तिथि (अज्ञात हो तो खाली छोड़ें)',
  'For recall checks':'रिकॉल जाँच के लिए','(from the device label, optional)':'(उपकरण के लेबल से, वैकल्पिक)',Manufacturer:'निर्माता',Optional:'वैकल्पिक',
  'Open fault report':'खुली खराबी रिपोर्ट','Out of service since (clinic local time)':'सेवा बंद होने का समय (स्थानीय)','Update time (clinic local time)':'अपडेट का समय (स्थानीय)',
  'What was done?':'क्या काम किया गया?','What is wrong with it?':'क्या खराबी है?','Equipment photo (optional)':'उपकरण का चित्र (वैकल्पिक)',
  'Exclude people and patient information. Offline drafts are stored on this device.':'लोगों या मरीज़ों की जानकारी शामिल न करें। ऑफ़लाइन मसौदे इसी डिवाइस पर सहेजे जाते हैं।',
  'Root cause':'मूल कारण',Unclassified:'अवर्गीकृत','Additional repair cost (₹, optional)':'अतिरिक्त मरम्मत खर्च (₹, वैकल्पिक)',
  'Record progress here. To finish, open Tasks and sign off or review the repair.':'प्रगति यहाँ दर्ज करें। पूरा करने के लिए कार्य खोलें और मरम्मत पर हस्ताक्षर या समीक्षा करें।',
  'Enter only new costs. This amount is counted once for this update.':'केवल नया खर्च डालें। यह राशि इस अपडेट में एक बार जोड़ी जाएगी।',
  'Assign technician':'तकनीशियन नियुक्त करें',Reassign:'फिर आवंटित करें','Change priority':'प्राथमिकता बदलें','Add repair update':'मरम्मत की प्रगति जोड़ें',
  'Correct time':'समय सुधारें','Correct event time':'घटना का समय सुधारें','Reason for correction':'सुधार का कारण','Save correction':'सुधार सहेजें',
  'Fault reported':'खराबी दर्ज','Repair update':'मरम्मत अपडेट',Restored:'बहाल',Report:'रिपोर्ट',Repair:'मरम्मत',Locate:'ढूँढें',Working:'कार्यरत',Down:'बंद',
  'Manage maintenance':'रखरखाव प्रबंधन','Log service':'सेवा दर्ज करें','Schedule service':'सेवा तय करें','Edit plan':'योजना बदलें','Maintenance PDF':'रखरखाव PDF','Device PDF':'उपकरण PDF',
  'Device status board':'उपकरण स्थिति बोर्ड','Every device at a glance. Tap a device to see its history.':'इतिहास देखने के लिए उपकरण चुनें।',
  'Working hours lost across all devices':'सभी उपकरणों के खोए हुए कार्य घंटे','Downtime by equipment':'उपकरण के अनुसार डाउनटाइम','Devices with the most lost working hours':'सबसे अधिक कार्य घंटे खोने वाले उपकरण',
  'Fleet breakdown':'स्थिति का वितरण','Hospital activity':'अस्पताल की गतिविधि',Live:'लाइव',devices:'उपकरण','Live fleet status':'उपकरणों की वर्तमान स्थिति','Fleet overview':'उपकरण सारांश',
  'My work today':'आज का मेरा काम','Turn on recall checks':'रिकॉल जाँच चालू करें','Enable India recall checks for your equipment.':'अपने उपकरणों के लिए भारत की रिकॉल जाँच सक्रिय करें।',
  'Set up':'सेटअप','Avg. repair':'औसत मरम्मत','Edit equipment':'उपकरण संपादित करें',Retire:'सेवा से हटाएँ','Device timeline':'उपकरण का घटनाक्रम',
  'All activity':'सभी गतिविधियाँ',Fault:'खराबी',Progress:'प्रगति',Service:'सेवा',Movement:'आवागमन',Handover:'हस्तांतरण','Part used':'प्रयुक्त पुर्ज़ा',
  'Book':'आरक्षित करें','Move device':'उपकरण स्थानांतरित करें','Compare devices':'उपकरणों की तुलना','Clinic holidays':'क्लिनिक अवकाश','Add holiday':'अवकाश जोड़ें','Save holiday':'अवकाश सहेजें',
  'Review failure patterns, device history and technician capacity.':'खराबी के रुझान, उपकरण इतिहास और तकनीशियनों की क्षमता देखें।',
  'Issue work, coordinate vendors and review signed completions.':'कार्य जारी करें, विक्रेताओं से समन्वय और काम की समीक्षा करें।',
  'Track repair spending and forecasts for the current financial year.':'चालू वित्त वर्ष के मरम्मत खर्च और अनुमान देखें।',
  'Pass unfinished repairs to the next technician and confirm receipt.':'अधूरी मरम्मत अगले तकनीशियन को सौंपें और प्राप्ति की पुष्टि करें।',
  'Review mentions, assignments and reminders.':'उल्लेख, कार्य आवंटन और अनुस्मारक देखें।',
  'Compare quotes, approve requests and track deliveries.':'मूल्य प्रस्तावों की तुलना, अनुरोधों की स्वीकृति और डिलीवरी की स्थिति देखें।',
  'Reserve equipment and schedule technician time.':'उपकरण आरक्षित करें और तकनीशियन का समय तय करें।',
  'Find equipment by room or scan a label to record a move.':'कमरे के अनुसार उपकरण खोजें या स्थानांतरण के लिए लेबल स्कैन करें।',
  'Review downtime, repair costs and department trends.':'डाउनटाइम, मरम्मत खर्च और विभागीय रुझान देखें।',
  'Monitor stock levels and supplies used for each repair.':'स्टॉक और हर मरम्मत में उपयोग की गई सामग्री देखें।',
  'Track upcoming dates, completed calibrations and certificates.':'आगामी तिथियाँ, पूर्ण अंशांकन और प्रमाणपत्र देखें।',
  'Assign open faults, follow deadlines and record repair progress.':'खराबियाँ आवंटित करें, समय-सीमाएँ देखें और मरम्मत की प्रगति दर्ज करें।',
  'Compare repair costs, recurring outages and upcoming renewals.':'मरम्मत खर्च, बार-बार आने वाली खराबियों और नवीनीकरण की तुलना करें।',
  'Find a device, check its status, and review its fault history.':'उपकरण खोजें, उसकी स्थिति और खराबी का इतिहास देखें।',
  'Review service dates, log completed work and schedule the next visit.':'सेवा तिथियाँ देखें, पूर्ण काम दर्ज करें और अगली तारीख तय करें।',
  'Review fault reports and repair updates across the clinic.':'क्लिनिक की खराबी रिपोर्ट और मरम्मत की प्रगति देखें।',
  'Find out if a recall affects your equipment.':'देखें कि किसी रिकॉल का आपके उपकरण पर असर है या नहीं।',
  'Welcome back':'फिर से स्वागत है','Sign in with an account added by your administrator.':'व्यवस्थापक द्वारा जोड़े गए खाते से साइन इन करें।',
  'Create your admin account':'अपना व्यवस्थापक खाता बनाएँ','Setup code':'सेटअप कोड','Your name':'आपका नाम','Create administrator':'व्यवस्थापक बनाएँ',
  'Use the one-time setup code printed in your Relay terminal.':'Relay टर्मिनल में दिखाया गया एक बार का सेटअप कोड डालें।','At least 12 characters':'कम से कम 12 अक्षर',
  'Sign in':'साइन इन','Sign out':'साइन आउट',Email:'ईमेल',Password:'पासवर्ड',Account:'खाता',Light:'हल्का',Dark:'गहरा',System:'सिस्टम',
  'My account':'मेरा खाता','Manage users':'उपयोगकर्ता प्रबंधन',Admin:'व्यवस्थापक',Viewer:'दर्शक',Technician:'तकनीशियन','Super Admin':'मुख्य व्यवस्थापक',
  Workspace:'कार्यक्षेत्र',Operations:'संचालन',Assets:'संपत्तियाँ',Reports:'रिपोर्ट',Favourites:'पसंदीदा',Overview:'सारांश',
  'Equipment overview':'उपकरण सारांश','Fleet health':'उपकरणों की स्थिति','Work orders':'कार्य आदेश',Budgets:'बजट','Department budgets':'विभागीय बजट',
  Handovers:'कार्य हस्तांतरण','Shift handovers':'पाली हस्तांतरण',Inbox:'इनबॉक्स','Notification centre':'सूचना केंद्र',Purchasing:'खरीद',
  'Purchasing & forecasts':'खरीद और पूर्वानुमान',Planner:'योजनाकार','Weekly planner':'साप्ताहिक योजना','Floor plan':'मंज़िल का नक्शा',
  Insights:'विश्लेषण','Equipment insights':'उपकरण विश्लेषण','Spare parts':'पुर्ज़े',Calibration:'अंशांकन','Calibration register':'अंशांकन रजिस्टर',
  Tasks:'कार्य','Repair tasks':'मरम्मत कार्य','Costs & coverage':'खर्च और कवरेज',Equipment:'उपकरण','Equipment register':'उपकरण रजिस्टर',
  Maintenance:'रखरखाव','Preventive maintenance':'निवारक रखरखाव','Event log':'घटना विवरण',Recalls:'रिकॉल','Recalls & safety alerts':'रिकॉल और सुरक्षा सूचनाएँ',
  'Project guide':'परियोजना मार्गदर्शिका',Scan:'स्कैन',Approve:'स्वीकृत करें','Sign off':'हस्ताक्षर',Search:'खोजें',More:'और',Outbox:'आउटबॉक्स',
  'Command centre':'कमान केंद्र',Lifecycle:'जीवनचक्र','Equipment lifecycle':'उपकरण जीवनचक्र','Contracts & audit':'अनुबंध और लेखापरीक्षा',
  'Data table':'डेटा तालिका','Equipment data table':'उपकरण डेटा तालिका','Equipment table':'उपकरण तालिका','Set district':'ज़िला चुनें',
  'Track live availability and critical faults across hospitals.':'अस्पतालों की उपलब्धता और गंभीर खराबियाँ देखें।',
  'Monitor deadlines and review vendor performance.':'समय-सीमाएँ और विक्रेता का प्रदर्शन देखें।',
  'Plan demand, check installation sites and manage custody.':'माँग की योजना बनाएँ, स्थापना स्थल जाँचें और अभिरक्षा संभालें।',
  'Filter, resize, save and export views.':'फ़िल्टर करें, आकार बदलें, सहेजें और निर्यात करें।',
  'Set department':'विभाग बदलें','Save view':'दृश्य सहेजें','Saved views':'सहेजे गए दृश्य','All statuses':'सभी स्थितियाँ','All departments':'सभी विभाग',
  Reset:'रीसेट',Selected:'चयनित','Select all':'सभी चुनें',Name:'नाम','Asset tag':'संपत्ति टैग',Department:'विभाग',Model:'मॉडल',
  'Serial number':'क्रम संख्या','Availability %':'उपलब्धता %','Lifetime repairs (₹)':'कुल मरम्मत खर्च (₹)',
  'Full screen':'पूर्ण स्क्रीन','Exit full screen':'पूर्ण स्क्रीन बंद करें',Rajasthan:'राजस्थान',Availability:'उपलब्धता','Active devices':'सक्रिय उपकरण',
  'Critical faults':'गंभीर खराबियाँ','Hospital SLA breaches':'अस्पताल में SLA उल्लंघन','Schematic · current availability':'सांकेतिक मानचित्र · वर्तमान उपलब्धता',
  'Live alerts':'ताज़ा सूचनाएँ','No active alerts':'कोई सक्रिय चेतावनी नहीं','District ranking':'ज़िला रैंकिंग',Hospitals:'अस्पताल',Departments:'विभाग',
  'All districts':'सभी ज़िले',Unassigned:'आवंटित नहीं','No data':'डेटा नहीं',District:'ज़िला',
  'Demand planning':'माँग योजना','New forecast':'नया पूर्वानुमान','Hospital transfers':'अस्पतालों के बीच हस्तांतरण','Confirm receipt':'प्राप्ति की पुष्टि',
  'Monthly workload ÷ capacity per device, adjusted for growth. Stock matches equipment name or model in the department.':'मासिक कार्यभार को प्रति उपकरण क्षमता से भाग देकर वृद्धि जोड़ें। विभाग में नाम या मॉडल के अनुसार स्टॉक गिना जाता है।',
  'The Super Admin starts transfers from a device passport.':'मुख्य व्यवस्थापक उपकरण पासपोर्ट से हस्तांतरण शुरू करते हैं।',
  'Commissioning & disposal':'संचालन की मंज़ूरी और निपटान','Equipment name or model':'उपकरण का नाम या मॉडल','Monthly workload':'मासिक कार्यभार',
  'Monthly capacity per device':'प्रति उपकरण मासिक क्षमता','Growth %':'वृद्धि %',Required:'आवश्यक','Site readiness':'स्थल की तैयारी',Power:'बिजली',
  Space:'स्थान',Infrastructure:'बुनियादी ढाँचा','Trained operator':'प्रशिक्षित संचालक','Record installation':'स्थापना दर्ज करें','Pass inspection':'निरीक्षण पास करें',
  'Accept commissioning':'संचालन स्वीकार करें','Propose condemnation':'अनुपयोगी घोषित करने का प्रस्ताव','Approve with committee record':'समिति के अभिलेख सहित स्वीकृत करें',
  'Reject proposal':'प्रस्ताव अस्वीकार करें','Record auction':'नीलामी दर्ज करें','Certify disposal':'निपटान प्रमाणित करें','Transfer to hospital':'अस्पताल भेजें',
  'Record reference and notes':'संदर्भ और टिप्पणियाँ','All four checks are required before installation.':'स्थापना से पहले चारों जाँच आवश्यक हैं।',
  'Destination hospital':'प्राप्तकर्ता अस्पताल','Transfer reference':'हस्तांतरण संदर्भ','Approve & dispatch':'स्वीकृत करके भेजें','Cancel transfer':'हस्तांतरण रद्द करें',
  'Auction proceeds (₹)':'नीलामी राशि (₹)','Digital passport':'डिजिटल पासपोर्ट','Lifecycle history':'जीवनचक्र का इतिहास','Purchase cost':'खरीद मूल्य',
  'Lifetime repairs':'कुल मरम्मत खर्च',Registered:'पंजीकृत',Checklist:'जाँच सूची',Ready:'तैयार',Installed:'स्थापित',Inspected:'निरीक्षित',Accepted:'स्वीकृत',
  Proposed:'प्रस्तावित','Committee approval':'समिति की मंज़ूरी',Auction:'नीलामी',Disposed:'निपटान पूर्ण',Rejected:'अस्वीकृत',Received:'प्राप्त',
  'Transfer requested':'हस्तांतरण अनुरोध',Dispatched:'भेजा गया',Requested:'अनुरोधित',Cancelled:'रद्द',
  'Service agreements':'सेवा अनुबंध','Set terms':'शर्तें तय करें','Vendor scorecards':'विक्रेता मूल्यांकन','Deadlines & reviews':'समय-सीमा और समीक्षा',
  'Evidence centre':'साक्ष्य केंद्र','Download inspection ZIP':'निरीक्षण ZIP डाउनलोड करें','Inspection records, approvals and supporting files for this hospital. Keep exports private.':'इस अस्पताल के निरीक्षण, स्वीकृतियाँ और सहायक दस्तावेज़। निर्यात निजी रखें।',
  'Hours from release to acknowledgement, attendance and signed completion. Vendor proposals use the longest delay per order, rounded up to whole hours. No automatic deductions.':'आदेश जारी होने से पुष्टि, उपस्थिति और कार्य पूरा होने तक समय घंटों में है। प्रस्ताव में सबसे लंबी देरी अगले पूरे घंटे तक गिनी जाती है। कोई स्वचालित कटौती नहीं होती।',
  'Saving the same vendor and contract name replaces future terms only. One default per hospital.':'एक ही विक्रेता और अनुबंध नाम की नई शर्तें केवल भविष्य में लागू होंगी। हर अस्पताल का एक डिफ़ॉल्ट है।',
  'No closed vendor orders.':'कोई बंद विक्रेता आदेश नहीं।',Vendor:'विक्रेता',Closed:'बंद','Mean hours':'औसत घंटे','Quality / 10':'गुणवत्ता / 10',Scope:'दायरा',
  'Hospital default':'अस्पताल का डिफ़ॉल्ट','Contract name':'अनुबंध नाम',Contract:'अनुबंध','Acknowledge (h)':'पुष्टि (घंटे)','Attend (h)':'उपस्थिति (घंटे)',
  'Resolve (h)':'समाधान (घंटे)','Penalty per started hour (₹)':'प्रति आरंभित घंटा दंड (₹)','Maximum per order (₹)':'प्रति आदेश अधिकतम (₹)',
  Acknowledge:'पुष्टि करें',Attend:'उपस्थिति',Resolve:'समाधान','Record attendance':'उपस्थिति दर्ज करें','Review penalty':'दंड की समीक्षा',
  'SLA breach':'SLA उल्लंघन','Proposed penalty':'प्रस्तावित दंड',Cap:'सीमा',Waive:'माफ़ करें',Confirm:'पुष्टि करें',Decision:'निर्णय',Reason:'कारण',
  'Record a final decision':'अंतिम निर्णय दर्ज करें','New work order':'नया कार्य आदेश','Approve & release':'स्वीकृत और जारी करें','Sign completion':'कार्य पूर्ण होने पर हस्ताक्षर',
  'Review & close':'समीक्षा करके बंद करें','Return for correction':'सुधार के लिए लौटाएँ','Cancel order':'आदेश रद्द करें','Add update':'अपडेट जोड़ें','Save draft':'मसौदा सहेजें',
  'Internal team':'आंतरिक दल','Work scope':'कार्य का विवरण','Assigned to':'आवंटित','Internal technicians':'आंतरिक तकनीशियन',
  'Fleet availability':'उपकरण उपलब्धता',Unavailable:'अनुपलब्ध',Available:'उपलब्ध','Out of service':'सेवा से बाहर','In repair':'मरम्मत जारी',Retired:'सेवानिवृत्त',
  'Service reminders':'सेवा अनुस्मारक','Working hours lost':'काम के खोए घंटे','Daily downtime':'दैनिक डाउनटाइम','Add equipment':'उपकरण जोड़ें','Scan QR':'QR स्कैन करें',
  'Report a problem':'समस्या दर्ज करें','Report problem':'समस्या दर्ज करें','Mark fixed':'ठीक चिह्नित करें','Update repair':'मरम्मत अपडेट करें',
  'Save device':'उपकरण सहेजें','Save update':'अपडेट सहेजें','Save offline':'ऑफ़लाइन सहेजें',History:'इतिहास','QR label':'QR लेबल','Fault history':'खराबी का इतिहास',
  'No faults recorded.':'कोई खराबी दर्ज नहीं।',Priority:'प्राथमिकता',Critical:'गंभीर',High:'उच्च',Normal:'सामान्य',Low:'कम',New:'नया',Review:'समीक्षा',
  'In progress':'प्रगति में','Waiting for parts':'पुर्ज़ों की प्रतीक्षा',Resolved:'हल हुआ',Location:'स्थान',Status:'स्थिति',Event:'घटना',Details:'विवरण',
  'Recorded at':'दर्ज समय','Export CSV':'CSV निर्यात','Import Excel':'Excel आयात',Save:'सहेजें',Cancel:'रद्द करें',Close:'बंद करें',Print:'प्रिंट',
  'Edit details':'विवरण बदलें','Add details':'विवरण जोड़ें','Edit profile':'प्रोफ़ाइल बदलें','Upload manual':'मार्गदर्शिका अपलोड करें',Certificate:'प्रमाणपत्र',
  'Calibration history':'अंशांकन इतिहास','Record calibration':'अंशांकन दर्ज करें','Compare costs':'खर्च की तुलना',Customize:'अनुकूलित करें','Changes saved':'बदलाव सहेजे गए',
  'Primary hospital':'मुख्य अस्पताल','Hospital workspace':'अस्पताल कार्यक्षेत्र','Add hospital':'अस्पताल जोड़ें','Personalise Relay':'Relay अनुकूलित करें',
  'Local SQLite database':'स्थानीय SQLite डेटाबेस','Toggle sidebar':'साइडबार दिखाएँ या छिपाएँ','All':'सभी','Today':'आज',Refresh:'ताज़ा करें'
};
(()=>{
  let hindi=false;
  try{hindi=localStorage.getItem('relay-language')==='hi';}catch{}
  const button=document.getElementById('language'),original=new WeakMap();
  const translate=s=>{
    const key=s.trim();
    if(Object.hasOwn(hindiCopy,key))return s.replace(key,hindiCopy[key]);
    if(/^\d+ of \d+ devices available$/.test(key))return key.replace(/^(\d+) of (\d+) devices available$/,'$2 में से $1 उपकरण उपलब्ध');
    if(/^\d+ in repair · \d+ down$/.test(key))return key.replace('in repair','मरम्मत जारी').replace('down','बंद');
    if(/^\d+ (overdue|days|critical overdue)$/.test(key))return key.replace('critical overdue','गंभीर विलंबित').replace('overdue','विलंबित').replace('days','दिन');
    if(/^Last \d+ calendar days$/.test(key))return key.replace('Last','पिछले').replace('calendar days','दिन');
    if(/^(Demo fleet|Local workspace) · Updated /.test(key))return key.replace('Demo fleet','नमूना उपकरण').replace('Local workspace','स्थानीय कार्यक्षेत्र').replace('Updated','अंतिम अपडेट');
    const m=key.match(/^(.*?)((?: · \d+| [↑↓]| · max 4 MiB| ▾))$/);
    return m&&Object.hasOwn(hindiCopy,m[1])?s.replace(m[1],hindiCopy[m[1]]):s;
  };
  function apply(root){
    if(root.nodeType===3){
      const parent=root.parentElement;
      if(!parent||parent.closest('textarea,script,style,svg,#language,code,pre,.note,.asset,.work-note p,.tile-name,.bar-name,.log-event p,.rank [data-scope],#saved-sheet option,[data-filter=department] option,td:not(:has(.badge)),[translate=no]'))return;
      const previous=original.get(root);
      const source=previous&&root.data===previous.result?previous.source:root.data;
      const result=hindi?translate(source):source;
      if(result!==root.data){
        if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.value=parent.textContent;
        original.set(root,{source,result});root.data=result;
      }
    }else if(root.nodeType===1){
      for(const attr of ['placeholder','aria-label','title']){
        if(!root.hasAttribute(attr))continue;
        const saved=root.getAttribute('data-en-'+attr)||root.getAttribute(attr);
        if(translate(saved)!==saved){
          root.setAttribute('data-en-'+attr,saved);
          root.setAttribute(attr,hindi?translate(saved):saved);
        }
      }
      root.childNodes.forEach(apply);
    }
  }
  const observer=new MutationObserver(changes=>{
    if(!hindi)return;
    for(const change of changes)if(change.type==='characterData')apply(change.target);else change.addedNodes.forEach(apply);
  });
  function select(){
    document.documentElement.lang=hindi?'hi':'en';
    button.lang=hindi?'en':'hi';button.textContent=hindi?'English':'हिन्दी';
    observer.disconnect();
    apply(document.body);
    if(hindi)observer.observe(document.body,{childList:true,subtree:true,characterData:true});
  }
  button.onclick=()=>{hindi=!hindi;try{localStorage.setItem('relay-language',hindi?'hi':'en');}catch{}select();};
  select();
})();
