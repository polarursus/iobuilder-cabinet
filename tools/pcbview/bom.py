"""Bill of materials of the board view: the KiCad BOM (grouped rows from kicad-cli sch export bom)
joined with the parts list of a board spec (a JSON file with a "parts" list: mpn, lcsc, mfr,
assembly, used_for, unit_price_eur or unit_price_usd_qty1), matched by LCSC number, then MPN, then the
references named in used_for. One BOM has one currency: EUR when the spec gives any EUR price, else USD."""

import csv
import io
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


def _refs_of(part):
    text = part.get('used_for') or ''
    return set(r for r in re.split(r'[,\s]+', text) if re.match(r'^[A-Z]+[0-9]+$', r))


def currency_of(parts):
    return 'EUR' if any(_number(p.get('unit_price_eur')) is not None for p in parts) or not parts else 'USD'


def _number(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _price(part, currency):
    return _number(part.get('unit_price_eur' if currency == 'EUR' else 'unit_price_usd_qty1'))


def _total(price, qty):
    return round(price * qty, 3) if price is not None and isinstance(qty, int) else None


def _norm(s):
    return re.sub(r'[\s,]+', '', str(s or '')).upper()


def merge(rows, parts):
    """Rows with the spec's data added (mfr, mpn, lcsc, assembly, jlc_class, unit price, total)."""
    currency = currency_of(parts)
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
            merged['unit_price'] = _price(part, currency)
            merged['spec'] = part.get('ref') or ''
        else:
            merged.update({'jlc_class': '', 'unit_price': None, 'spec': ''})
        merged['total_price'] = _total(merged['unit_price'], merged['qty'])
        merged['currency'] = currency
        out.append(merged)
    return out


def loose_parts(parts):
    """Spec parts that are not on the board (mating plugs, fuses, hardware): their own rows."""
    currency = currency_of(parts)
    rows = []
    for p in parts:
        assembly = str(p.get('assembly') or '')
        if not (assembly.startswith('loose') or 'plug-in' in assembly or p.get('mpn', '').startswith('10 x M4')):
            continue
        qty = p.get('qty_per_board')
        price = _price(p, currency)
        rows.append({
            'refs': sorted(_refs_of(p)), 'value': p.get('mpn') or '', 'footprint': '', 'qty': qty if isinstance(qty, int) else None,
            'mfr': p.get('mfr') or '', 'mpn': p.get('mpn') or '', 'lcsc': p.get('lcsc') or '', 'assembly': assembly,
            'description': p.get('ref') or '', 'dnp': '', 'jlc_class': p.get('jlc_class') or '',
            'unit_price': price, 'total_price': _total(price, qty), 'currency': currency,
            'spec': p.get('ref') or '', 'loose': True
        })
    return rows


def plugs(connectors, currency):
    """The mating plugs of the spec's connectors, one row per plug, loose in the box."""
    rows = {}
    for c in connectors:
        plug = c.get('mating_plug') or {}
        if not plug.get('mpn') or not plug.get('offers'):
            continue
        price = _number(plug['offers'][0].get('unit_price_%s' % currency.lower()))
        row = rows.setdefault(plug['mpn'], {
            'refs': [], 'value': plug['mpn'], 'footprint': '', 'qty': 0, 'mfr': plug.get('mfr') or '', 'mpn': plug['mpn'],
            'lcsc': plug.get('lcsc') or '', 'assembly': 'loose plug', 'description': plug.get('kind') or '', 'dnp': '',
            'jlc_class': '', 'unit_price': price, 'currency': currency, 'spec': '', 'loose': True})
        row['refs'].append(c['id'])
        row['qty'] += 1
    for row in rows.values():
        row['total_price'] = _total(row['unit_price'], row['qty'])
    return list(rows.values())
