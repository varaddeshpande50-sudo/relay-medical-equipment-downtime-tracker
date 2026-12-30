"""Downloadable fleet or individual preventive maintenance reports."""
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = '#162D49'
BLUE = '#344DB6'
MUTED = '#526783'
LINE = '#DCE4EF'
WIDTH = A4[0] - 84


def fonts():
    for folder, regular, bold in [
        ('C:/Windows/Fonts', 'arial.ttf', 'arialbd.ttf'),
        ('/System/Library/Fonts/Supplemental', 'Arial.ttf', 'Arial Bold.ttf'),
        ('/usr/share/fonts/truetype/dejavu', 'DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'),
    ]:
        paths = [Path(folder) / name for name in (regular, bold)]
        if all(path.is_file() for path in paths):
            for name, path in zip(('RelayText','RelayBold'), paths):
                if name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(name, str(path)))
            return 'RelayText', 'RelayBold'
    return 'Helvetica', 'Helvetica-Bold'


def maintenance_pdf(report, device_id=None):
    regular, bold = fonts()
    fleet = report['equipment'] + (report.get('retired',[]) if device_id is not None else [])
    devices = [d for d in fleet if device_id is None or d['id'] == device_id]
    if device_id is not None and not devices:
        raise ValueError('Unknown equipment ID.')
    devices.sort(key=lambda d: (d['plan']['due_on'] if d['plan'] else '9999-12-31', d['asset_tag']))
    plans = [d['plan'] for d in devices if d['plan']]
    start, end = report['beginning'], report['as_of'][:10]
    completed = [(d, s) for d in devices for s in d['services'] if start <= s['completed_on'] <= end]
    completed.sort(key=lambda pair: (pair[1]['completed_on'], pair[1]['id']), reverse=True)
    buf = BytesIO()
    document = SimpleDocTemplate(buf, pagesize=A4, topMargin=86, bottomMargin=64,
                                 leftMargin=36, rightMargin=36, title='Relay maintenance report')

    def frame(canvas, doc):
        canvas.setFillColor(HexColor(INK))
        canvas.rect(0, A4[1]-60, A4[0], 60, fill=1, stroke=0)
        canvas.setFillColor(HexColor('#65E0C0'))
        canvas.setFont(bold, 19)
        canvas.drawString(42, A4[1]-37, 'Relay')
        canvas.setFillColor(HexColor('#FFFFFF'))
        canvas.setFont(bold, 10)
        canvas.drawRightString(A4[0]-42, A4[1]-35, 'PREVENTIVE MAINTENANCE')
        canvas.setStrokeColor(HexColor(LINE))
        canvas.line(42, 48, A4[0]-42, 48)
        canvas.setFillColor(HexColor(MUTED))
        canvas.setFont(regular, 8)
        canvas.drawString(42, 32, 'Generated ' + report['as_of'].replace('T',' ') + '   /   Clinic local time')
        canvas.drawRightString(A4[0]-42, 32, f'Page {doc.page}')

    def para(text, size=9, strong=False, color=INK, **kwargs):
        style = ParagraphStyle('text', fontName=bold if strong else regular, fontSize=size,
                               leading=size*1.38, textColor=HexColor(color), **kwargs)
        clean = ' '.join(str(text).split())
        return Paragraph(escape(clean).replace('\n','<br/>'), style)

    def table(headings, rows, widths):
        header = [para(h, 8, True, MUTED) for h in headings]
        result = Table([header]+rows, colWidths=[WIDTH*w for w in widths], repeatRows=1)
        result.setStyle(TableStyle([
            ('VALIGN',(0,0),(-1,-1),'TOP'),
            ('BACKGROUND',(0,0),(-1,0),HexColor('#EAF0F8')),
            ('ROWBACKGROUNDS',(0,1),(-1,-1),[HexColor('#FFFFFF'),HexColor('#F7F9FC')]),
            ('LINEBELOW',(0,0),(-1,-1),.4,HexColor(LINE)),
            ('TOPPADDING',(0,0),(-1,-1),8), ('BOTTOMPADDING',(0,0),(-1,-1),8),
            ('LEFTPADDING',(0,0),(-1,-1),8), ('RIGHTPADDING',(0,0),(-1,-1),8),
        ]))
        return result

    def identity(d):
        return [para(d['name'], 9, True), para(d['asset_tag']+' / '+d['location'], 8, False, MUTED)]

    title = 'Fleet maintenance' if device_id is None else devices[0]['name']
    scope = 'All equipment' if device_id is None else devices[0]['asset_tag']
    story = [para(title, 21, True), para(f'{scope}   /   {start} to {end}   /   {report["days"]} days', 10, False, MUTED),
             Spacer(1, 16)]
    totals = [('Devices',len(devices),BLUE), ('Overdue',sum(p['days_left']<0 for p in plans),'#B33F24'),
              ('Due today or soon',sum(0<=p['days_left']<=p['remind_days'] for p in plans),'#976100'),
              ('Services logged',len(completed),'#05705F')]
    story.append(table([t[0] for t in totals], [[para(n, 17, True, c) for _, n, c in totals]], [.25]*4))
    story.append(para('Current service schedule', 13, True, spaceBefore=20, spaceAfter=9, keepWithNext=True))
    rows = []
    for d in devices:
        plan = d['plan']
        state = plan['state'] if plan else 'No plan'
        interval = 'One time' if plan else '—'
        if plan and plan['repeat_days']:
            interval = f"Every {plan['repeat_days']} days"
        rows.append([identity(d), para(plan['due_on'] if plan else '—'),
                     para(state, 9, True, '#B33F24' if state=='Overdue' else BLUE),
                     para(interval), para(d['services'][0]['completed_on'] if d['services'] else '—')])
    story.append(table(['Equipment','Next date','Status','Interval','Last service'], rows,
                       [.32,.16,.17,.19,.16]) if rows else para('No equipment registered.'))
    def measure(value, unit):
        return f'{value:g}{unit}' if value is not None else '—'
    if devices:
        rows = []
        for d in devices:
            r = d['reliability']
            rows.append([identity(d), para(measure(r['availability'],'%')), para(r['failures']),
                         para(measure(r['mttr'],' h')), para(measure(r['mtbf'],' h'))])
        story.append(para('Equipment reliability', 13, True, spaceBefore=18, spaceAfter=7, keepWithNext=True))
        story.append(table(['Equipment','Availability','Failures','Avg. repair','MTBF'],rows,[.36,.18,.13,.17,.16]))
        story.append(para('Working hours only. Overlapping faults count once. MTBF divides uptime by failures. '
                          'Average repair uses outages opened and closed in this period. A dash means insufficient data.',
                          8,False,MUTED,spaceBefore=7))
        story.append(para('Repair costs and coverage', 13, True, spaceBefore=18, spaceAfter=7, keepWithNext=True))
        rows = []
        for d in devices:
            c = d['coverage']
            rows.append([identity(d), para(f"{d['cost_paise']/100:,.2f}"),
                         para(c.get('vendor') or '—'), para(c.get('warranty_end') or '—'),
                         para(c.get('contract_end') or '—')])
        story.append(table(['Equipment','Period INR','Vendor','Warranty ends','Contract ends'],
                           rows,[.29,.16,.21,.17,.17]))
        story.append(para(f"Total repair cost for this period   INR {sum(d['cost_paise'] for d in devices)/100:,.2f}",
                          10, True, spaceBefore=8))
    if device_id is not None:
        d = devices[0]
        c = d['coverage']
        if c.get('contact') or c.get('contract'):
            story.append(para(f"Vendor contact   {c.get('contact') or '—'}   /   Contract   {c.get('contract') or '—'}",
                              9, spaceBefore=6))
        story.append(para('Device record',13,True,spaceBefore=18,spaceAfter=7,keepWithNext=True))
        story.append(para(' · '.join(str(x) for x in (d['status'],d['manufacturer'],d['model'],d['serial_number']) if x)))
        rows = []
        for f in report['faults']:
            if f['equipment_id'] != device_id:
                continue
            rows.append([para(f['started_at'].replace('T',' ')),para(f['priority'],9,True),
                         para('Closed' if f['closed'] else 'Open'),para(f['description'])])
            for u in f['updates']:
                rows.append([para(u['occurred_at'].replace('T',' ')),para(''),para(u['kind'].title()),para(u['note'] + (
                    f" / INR {u['paise']/100:,.2f}" if u['paise'] is not None else ''))])
        if rows:
            story.append(para('All fault and repair history',11,True,spaceBefore=10,spaceAfter=6,keepWithNext=True))
            story.append(table(['Local date and time','Priority','Status','Details'],rows,[.24,.13,.16,.47]))
    story.append(para('Completed services in this period', 13, True, spaceBefore=20, spaceAfter=9, keepWithNext=True))
    log = []
    for device, service in completed:
        # Split long, multi-line notes across rows so one entry cannot exceed a page.
        lines = service['note'].splitlines() or ['No work note recorded.']
        for offset in range(0, len(lines), 24):
            log.append([identity(device) if not offset else para('Continued', 8, False, MUTED),
                        para(service['due_on'] if not offset else ''), para(service['completed_on'] if not offset else ''),
                        para('\n'.join(lines[offset:offset+24]))])
    story.append(table(['Equipment','Due date','Completed','Work performed'], log, [.27,.16,.16,.41])
                 if log else para('No completed services recorded in this period.', 10, False, MUTED))
    document.build(story, onFirstPage=frame, onLaterPages=frame)
    return buf.getvalue()
