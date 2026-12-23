"""Connectors and functions of the board view: what each connector is for, its pins, fuse, load and
state without firmware, the functions on the board and the open points, from a board spec (JSON with
"connectors", "service_connectors", "page_groups", "branches", "board_functions", "board_tables",
"open_questions"). A board table has a title, columns, rows of cells and an optional note."""

import re
from collections import Counter


def _contact_rating(text):
    m = re.search(r'IEC (\d+(?:\.\d+)?) A', text or '')
    return float(m.group(1)) if m else None


def _branches_of(connector, branches):
    ids = [b for b in re.split(r'[+,\s]+', connector.get('branch') or '') if b]
    return [branches[b] for b in ids if b in branches]


def _order(row, groups):
    """Groups as the spec lists them, then the connector number."""
    group = groups.index(row['group']) if row['group'] in groups else len(groups)
    m = re.match(r'([A-Z]+)(\d+)', row['id'])
    return (group, m.group(1) != 'X', m.group(1), int(m.group(2))) if m else (group, True, row['id'], 0)


def _branch(b, shared):
    fuse = b.get('fuse') or {}
    switch = b.get('switch') or {}
    return {
        'id': b['id'],
        'fuse': ' '.join(v for v in (fuse.get('ref'), fuse.get('rating')) if v),
        'shared': shared,
        'switch': switch.get('ic') or '',
        'default': re.split(r'\s*\(', str(b.get('default_at_board_reset') or ''))[0],
        'max_a': b.get('est_current_max_a'),
    }


def connectors(doc):
    branches = {b['id']: b for b in doc.get('branches') or []}
    listed = (doc.get('connectors') or []) + (doc.get('service_connectors') or [])
    users = Counter(b['id'] for c in listed for b in _branches_of(c, branches))
    rows = []
    for c in listed:
        rows.append({
            'id': c['id'],
            'label': c.get('silk_label') or c.get('short_label') or '',
            'group': c.get('page_group') or c.get('group') or 'Connectors',
            'status': c.get('status') or 'used',
            'use': c.get('use') or c.get('function') or '',
            'poles': c.get('poles'),
            'pins': [{'pin': p['pin'], 'signal': p.get('signal') or p.get('net') or '', 'net': p.get('net') or '',
                      'note': p.get('note') or ''} for p in c.get('pins') or []],
            'plug': (c.get('mating_plug') or {}).get('mpn') or '',
            'contact_a': _contact_rating(c.get('rating')),
            'branches': [_branch(b, users[b['id']] > 1) for b in _branches_of(c, branches)],
        })
    groups = doc.get('page_groups') or []
    return sorted(rows, key=lambda r: _order(r, groups))


def document(doc):
    """The page's data, or None for a spec without connectors."""
    rows = connectors(doc)
    if not rows:
        return None
    return {
        'connectors': rows,
        'functions': [{'title': f.get('title') or '', 'text': f.get('text') or '', 'refs': f.get('refs') or []}
                      for f in doc.get('board_functions') or []],
        'tables': [{'title': t.get('title') or '', 'columns': [str(c) for c in t.get('columns') or []],
                    'rows': [[str(v) for v in row] for row in t.get('rows') or []], 'note': t.get('note') or ''}
                   for t in doc.get('board_tables') or []],
        'open': [str(q) for q in doc.get('open_questions') or []],
    }
