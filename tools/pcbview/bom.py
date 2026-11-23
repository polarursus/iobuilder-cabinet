"""Bill of materials of the board view: the KiCad BOM (grouped rows from kicad-cli sch export bom)
joined with the parts list of a board spec (a JSON file with a "parts" list: mpn, lcsc, mfr,
assembly, used_for, unit_price_eur, offers), matched by LCSC number, then MPN, then the references
named in used_for."""

import csv
import io
import json
import re

FIELDS = ['Reference', 'Value', 'Footprint', '${QUANTITY}', 'Manufacturer', 'MPN', 'LCSC', 'Assembly', 'Description', '${DNP}']
LABELS = ['refs', 'value', 'footprint', 'qty', 'mfr', 'mpn', 'lcsc', 'assembly', 'description', 'dnp']


def kicad_rows(csv_text):
    rows = []
    for rec in csv.DictReader(io.StringIO(csv_text)):
        row = {k: (rec.get(k) or '').strip() for k in LABELS}
        row['refs'] = [r for r in re.split(r'[,\s]+', row['refs']) if r]
        try:
            row['qty'] = int(float(row['qty'] or len(row['refs'])))
        except ValueError:
            row['qty'] = len(row['refs'])
        rows.append(row)
    return rows


def spec_parts(path):
    if not path:
        return []
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    return doc.get('parts') or []


def _refs_of(part):
    text = part.get('used_for') or ''
    return set(r for r in re.split(r'[,\s]+', text) if re.match(r'^[A-Z]+[0-9]+$', r))


def _norm(s):
    return re.sub(r'[\s,]+', '', str(s or '')).upper()


def merge(rows, parts):
    """Rows with the spec's data added (mfr, mpn, lcsc, assembly, jlc_class, unit price, total)."""
    by_lcsc = {p['lcsc']: p for p in parts if p.get('lcsc')}
    by_mpn = {_norm(p.get('mpn')): p for p in parts if p.get('mpn')}
    out = []
    for row in rows:
        part = by_lcsc.get(row['lcsc']) or by_mpn.get(_norm(row['mpn']))
        if not part:
            refs = set(row['refs'])
            part = next((p for p in parts if refs & _refs_of(p) and not str(p.get('assembly', '')).startswith('loose')), None)
        merged = dict(row)
        if part:
            merged['mfr'] = merged['mfr'] or part.get('mfr') or ''
            merged['mpn'] = merged['mpn'] or part.get('mpn') or ''
            merged['lcsc'] = merged['lcsc'] or part.get('lcsc') or ''
            merged['assembly'] = merged['assembly'] or part.get('assembly') or ''
            merged['jlc_class'] = part.get('jlc_class') or ''
            price = part.get('unit_price_eur')
            merged['unit_eur'] = price if isinstance(price, (int, float)) else None
            merged['spec'] = part.get('ref') or ''
        else:
            merged.update({'jlc_class': '', 'unit_eur': None, 'spec': ''})
        merged['total_eur'] = round(merged['unit_eur'] * merged['qty'], 3) if merged['unit_eur'] is not None else None
        out.append(merged)
    return out


def loose_parts(parts):
    """Spec parts that are not on the board (mating plugs, fuses, hardware): their own rows."""
    rows = []
    for p in parts:
        assembly = str(p.get('assembly') or '')
        if not (assembly.startswith('loose') or 'plug-in' in assembly or p.get('mpn', '').startswith('10 x M4')):
            continue
        qty = p.get('qty_per_board')
        price = p.get('unit_price_eur')
        rows.append({
            'refs': sorted(_refs_of(p)), 'value': p.get('mpn') or '', 'footprint': '', 'qty': qty if isinstance(qty, int) else None,
            'mfr': p.get('mfr') or '', 'mpn': p.get('mpn') or '', 'lcsc': p.get('lcsc') or '', 'assembly': assembly,
            'description': p.get('ref') or '', 'dnp': '', 'jlc_class': p.get('jlc_class') or '',
            'unit_eur': price if isinstance(price, (int, float)) else None,
            'total_eur': round(price * qty, 3) if isinstance(price, (int, float)) and isinstance(qty, int) else None,
            'spec': p.get('ref') or '', 'loose': True
        })
    return rows
