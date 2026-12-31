// Run once in the hospital's Google Apps Script account. This creates an unpublished draft.
function createRelayForm() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('relayTemplate')) {
    console.log(props.getProperty('relayEditor'));
    console.log(props.getProperty('relayTemplate'));
    return;
  }
  const form = FormApp.create('Relay | Equipment downtime report', false);
  form.setDescription('Report an equipment outage. For urgent incidents, follow your hospital escalation procedure. Do not include patient information. Use hospital local time. Check the prefilled equipment details before submitting.');
  const response = form.createResponse();
  function short(title, help, pattern) {
    const question = form.addTextItem().setTitle(title).setRequired(true);
    if (help) question.setHelpText(help);
    if (pattern) question.setValidation(FormApp.createTextValidation().requireTextMatchesPattern(pattern).build());
    return question;
  }
  [['Hospital','RELAY_HOSPITAL'],['Asset tag','RELAY_TAG'],['Device name','RELAY_DEVICE'],['Label code','RELAY_LABEL']].forEach(function(pair) {
    const item = short(pair[0],'Prefilled by Relay. Check against the label.');
    response.withItemResponse(item.createResponse(pair[1]));
  });
  form.addSectionHeaderItem().setTitle('What happened?');
  short('Reported by','Staff name or department, up to 100 characters.');
  form.addParagraphTextItem().setTitle('Issue details').setRequired(true)
    .setHelpText('Describe symptoms, alarms, error codes, where it happened and what stopped working. Up to 500 characters.')
    .setValidation(FormApp.createParagraphTextValidation().requireTextLengthLessThanOrEqualTo(500).build());
  form.addMultipleChoiceItem().setTitle('Priority').setChoiceValues(['Low','Normal','High','Critical']).setRequired(true);
  form.addMultipleChoiceItem().setTitle('Service impact').setChoiceValues(['Service stopped','Backup in use','Service delayed']).setRequired(true);
  form.addParagraphTextItem().setTitle('Checks already tried').setHelpText('Optional. Describe checks or temporary arrangements. Up to 500 characters.');
  form.addSectionHeaderItem().setTitle('When did downtime start and when is a fix needed?');
  const day='[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])';
  const time='([01][0-9]|2[0-3]):[0-5][0-9]';
  short('Downtime date','YYYY-MM-DD',day);
  short('Downtime time','HH:MM, 24-hour clock',time);
  short('Needed by date','YYYY-MM-DD',day);
  short('Needed by time','HH:MM, 24-hour clock',time);
  form.addTextItem().setTitle('Estimated repair minutes').setHelpText('Optional. Total expected repair time in minutes, if known.')
    .setValidation(FormApp.createTextValidation().requireTextMatchesPattern('[1-9][0-9]{0,5}').build());
  form.setConfirmationMessage('Submitted for hospital review. Contact the service desk directly for urgent issues.');
  const template=response.toPrefilledUrl();
  props.setProperties({relayTemplate:template,relayEditor:form.getEditUrl()});
  console.log(form.getEditUrl());
  console.log(template);
}
