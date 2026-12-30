"""Bounded, values-only Excel and CSV import. Preview and commit share validation."""
import base64
import csv
import io
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import workshop

COLUMNS={'equipment':['asset_tag','name','location'],'parts':['sku','name','quantity','minimum']}


def excel(raw):
    """Read the first worksheet, including inline and shared strings, without evaluating formulas."""
    with ZipFile(io.BytesIO(raw)) as archive:
        names=archive.namelist()
        if len(names)>200 or sum(i.file_size for i in archive.infolist())>12_000_000:
            raise ValueError('Workbook too large.')

        def xml(name):
            blob=archive.read(name)
            if b'\x00' in blob or b'<!' in blob:
                raise ValueError('Unsupported workbook XML.')
            return ET.fromstring(blob)

        def content(node):
            return ''.join(
                t.text or '' for t in node.findall('.//{*}t'))

        shared=[]
        if 'xl/sharedStrings.xml' in names:
            shared=[content(n) for n in xml('xl/sharedStrings.xml').findall('{*}si')]
        first=xml('xl/workbook.xml').find('{*}sheets/{*}sheet')
        rid=next(v for k,v in first.attrib.items() if k.endswith('}id'))
        target=next(n.get('Target') for n in xml('xl/_rels/workbook.xml.rels') if n.get('Id')==rid)
        path=target.lstrip('/') if target.startswith('/') else 'xl/'+target
        if not re.fullmatch(r'xl/worksheets/[^/]+\.xml',path):
            raise ValueError('Choose a worksheet.')
        for row in xml(path).findall('.//{*}sheetData/{*}row'):
            cells={}
            for cell in row.findall('{*}c'):
                kind=cell.get('t','n')
                v=cell.findtext('{*}v','')
                if cell.find('{*}f') is not None:
                    raise ValueError('Convert formulas to values before importing.')
                if kind=='inlineStr':
                    v=content(cell)
                elif kind=='s':
                    v=shared[workshop.number(int(v),0,len(shared)-1)]
                elif kind not in ('n','str'):
                    raise ValueError('Use text or whole numbers.')
                if not v:
                    continue
                col=re.fullmatch(r'([A-D])[0-9]+',cell.get('r',''))
                if not col:
                    raise ValueError('Unexpected column.')
                cells[ord(col[1])-65]=v
            yield int(row.get('r',0)),[cells.get(i,'') for i in range(max(cells,default=-1)+1)]


def load(db, data, user):
    kind=data.get('kind')
    if kind not in ('equipment','parts') or type(data.get('commit')) is not bool:
        raise ValueError('Select an import type and preview the file.')
    try:
        raw=base64.b64decode(data['file'].split(',',1)[1],validate=True)
        if len(raw)>4194304:
            raise ValueError()
        source=excel(raw) if raw.startswith(b'PK') else enumerate(csv.reader(io.StringIO(raw.decode('utf-8-sig'))),1)
        rows=[]
        for line,values in source:
            if any(v.strip() for v in values):
                rows.append((line,[v.strip() for v in values]))
            if len(rows)>501:
                raise ValueError()
    except Exception as exc:
        raise ValueError('Use a values-only .xlsx or UTF-8 CSV with up to 500 rows and 4 MiB.') from exc
    fields=COLUMNS[kind]
    if not rows or [v.lower().replace(' ','_') for v in rows[0][1]]!=fields:
        raise ValueError('Expected headers in this order — '+', '.join(fields))
    if len(rows)<2:
        raise ValueError('No data rows.')
    sql='SELECT asset_tag FROM equipment' if kind=='equipment' else 'SELECT sku FROM stores'
    seen={r[0].casefold() for r in db.execute(sql)}
    preview=[]
    for line,values in rows[1:]:
        item=dict(zip(fields,values))
        error=''
        try:
            if len(values)!=len(fields):
                raise ValueError('Check the column count.')
            key=workshop.text(values[0],30 if kind=='equipment' else 40).casefold()
            if key in seen:
                raise ValueError('Duplicate code.')
            seen.add(key)
            workshop.text(item['name'],80 if kind=='equipment' else 160)
            if kind=='equipment':
                workshop.text(item['location'],80)
            else:
                for field in ('quantity','minimum'):
                    if not re.fullmatch(r'[0-9]{1,7}',item[field]):
                        raise ValueError('Enter whole numbers for quantity and minimum.')
                    item[field]=workshop.number(int(item[field]),0)
        except ValueError as exc:
            error=str(exc)
        preview.append(dict(line=line,values=item,error=error))
    errors=sum(bool(r['error']) for r in preview)
    if data['commit']:
        if errors:
            raise ValueError('Import cancelled. Resolve duplicate or invalid rows and preview again.')
        for row in preview:
            item=row['values']
            if kind=='equipment':
                db.execute('INSERT INTO equipment(asset_tag,name,location) VALUES(:asset_tag,:name,:location)',item)
            else:
                workshop.change(db,'parts',item,user)
    return dict(rows=preview,errors=errors,count=len(preview),saved=data['commit'])
