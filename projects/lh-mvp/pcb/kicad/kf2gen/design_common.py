"""Helpers shared by the design blocks: connectors from the spec, fuses, branch data."""

from .model import Part

FP_MSTB = 'Connector_Phoenix_MSTB:PhoenixContact_MSTB_2,5_%d-GF-5,08_1x%02d_P5.08mm_Horizontal_ThreadedFlange'
FP_MC = 'Connector_Phoenix_MC:PhoenixContact_MC_1,5_%d-GF-3.81_1x%02d_P3.81mm_Horizontal_ThreadedFlange'
FP_IDC40 = 'Connector_IDC:IDC-Header_2x20_P2.54mm_Vertical'
FP_XH = 'Connector_JST:JST_XH_B%dB-XH-A_1x%02d_P2.50mm_Vertical'
FP_FUSE = 'Fuse:Fuseholder_Cylinder-5x20mm_Schurter_0031_8201_Horizontal_Open'

FUSE_ORDER = {'T0.5A': '0001.2501', 'T1A': '0001.2504', 'T2A': '0001.2507', 'T3.15A': '0001.2509',
              'T4A': '0001.2510', 'T5A': '0001.2511'}
BLACK_COVER = ('F03', 'F09', 'F13', 'F14', 'F15')


def connector(d, cid, nets=None, fit=''):
    """Add a spec connector as a part. nets: optional {pin: net} override."""
    c = d.spec_connector(cid)
    n = c['poles']
    if c['family'] == 'MSTB-GF':
        fp = FP_MSTB % (n, n)
    elif c['family'] == 'MC-GF':
        fp = FP_MC % (n, n)
    elif c['family'] == 'JST-XH':
        fp = FP_XH % (n, n)
    else:
        fp = FP_IDC40
    pins = {str(p['pin']): p['net'] for p in c['pins']}
    if nets:
        pins.update({str(k): v for k, v in nets.items()})
    lib = 'Connector_Generic:Conn_02x20_Odd_Even' if n == 40 else 'Connector_Generic:Conn_01x%02d' % n
    hdr = c['header']
    order = ''
    for off in hdr.get('offers', []):
        if off.get('order_no'):
            order = '%s %s' % (off['source'], off['order_no'])
            break
    asm = 'tht' if hdr.get('jlc_class') not in (None, 'none') else 'hand'
    lcsc = 'C9138' if n == 40 else hdr.get('lcsc') or ''
    value = '%s %s' % (cid, c['short_label'])
    return d.add(Part(cid, lib, value, fp, pins, d.sheet.key, lcsc=lcsc, mpn=hdr.get('mpn', ''),
                      mfr=hdr.get('mfr', ''), assembly=asm, order=order, fit=fit,
                      desc=c['function']))


def branch(d, bid):
    for b in d.spec['branches']:
        if b['id'] == bid:
            return b
    raise KeyError(bid)


def fuse(d, ref, rating, n_in, n_out):
    cover = '0853.0575 black' if ref in BLACK_COVER else '0853.0551 transparent'
    mpn = 'OGN 0031.8201 + cover %s; fuse SPT %s %s' % (cover, FUSE_ORDER[rating], rating)
    return d.add(Part(ref, 'Device:Fuse', rating, FP_FUSE, {'1': n_in, '2': n_out}, d.sheet.key,
                      mpn=mpn, mfr='Schurter', assembly='hand', order='farnell 1162740 + 1176774'))
