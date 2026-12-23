"""Helpers shared by the design blocks: connectors from the spec, fuses, branch data."""

from .model import Part

FP_TB508 = 'kf2:Degson_2EDGRM-5.08_1x%02d_P5.08mm_Horizontal'
FP_TB381 = 'kf2:Degson_15EDGRM-3.81_1x%02d_P3.81mm_Horizontal'
FP_IDC40 = 'Connector_IDC:IDC-Header_2x20_P2.54mm_Vertical'
FP_SOCKET40 = 'Connector_PinSocket_2.54mm:PinSocket_2x20_P2.54mm_Vertical'
FP_FAN4 = 'Connector_Molex:Molex_KK-254_AE-6410-04A_1x04_P2.54mm_Vertical'
FP_XH = 'Connector_JST:JST_XH_B%dB-XH-A_1x%02d_P2.50mm_Vertical'
FP_FUSE = 'kf2:Fuseholder_Cylinder-5x20mm_Littelfuse_646_Horizontal'
FP_FUSE_10A = 'Fuse:Fuseholder_Cylinder-5x20mm_Schurter_0031_8201_Horizontal_Open'

# Littelfuse 218 time-lag glass fuses (LCSC), in a Littelfuse 646 block with the 648 clear cover. The block
# carries 5 A / 1 W with that cover (6.3 A / 2.5 W without, at 23 C): ratings above T5A take the 10 A holder.
FUSE_ORDER = {'T0.5A': ('0218.500MXP', 'C142727'), 'T1A': ('0218001.MXP', 'C142743'), 'T2A': ('0218002.MXP', 'C142702'),
              'T3.15A': ('02183.15MXP', 'C142708'), 'T4A': ('0218004.MXP', 'C142750'), 'T5A': ('0218005.MXP', 'C142728'),
              'T8A': ('0218008.MXP', 'C142703')}
HOLDER_10A = ('T8A',)
# resettable polymer PTCs: rating -> (mpn, lcsc, maker, footprint)
PTC = {'PTC 0.5A': ('1812L050/30PR', 'C151168', 'Littelfuse', 'Fuse:Fuse_1812_4532Metric'),
       'PTC 1.5A': ('MF-SM150/33-2', 'C720640', 'Bourns', 'Fuse:Fuse_Bourns_MF-SM_9.5x6.71mm'),
       'PTC 1.85A': ('MF-SM185/33-2', 'C210847', 'Bourns', 'Fuse:Fuse_Bourns_MF-SM_9.5x6.71mm')}


def connector(d, cid, nets=None, fit=''):
    """Add a spec connector as a part. nets: optional {pin: net} override."""
    c = d.spec_connector(cid)
    n = c['poles']
    if c['family'] == 'TB508-GF':
        fp = FP_TB508 % n
    elif c['family'] == 'TB381-GF':
        fp = FP_TB381 % n
    elif c['family'] == 'JST-XH':
        fp = FP_XH % (n, n)
    elif c['family'] == 'FAN4':
        fp = FP_FAN4
    elif c['family'] == 'SOCKET':
        fp = FP_SOCKET40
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
    lcsc = hdr.get('lcsc') or ''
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
    if rating in PTC:
        mpn, lcsc, mfr, fp = PTC[rating]
        return d.add(Part(ref, 'Device:Polyfuse', rating, fp, {'1': n_in, '2': n_out}, d.sheet.key,
                          lcsc=lcsc, mpn=mpn, mfr=mfr))
    fmpn, fcode = FUSE_ORDER[rating]
    if rating in HOLDER_10A:
        return d.add(Part(ref, 'Device:Fuse', rating, FP_FUSE_10A, {'1': n_in, '2': n_out}, d.sheet.key,
                          mpn='0031.8201; fuse %s %s' % (fmpn, rating), mfr='Schurter', assembly='hand',
                          order='Schurter 0031.8201 (OGN, 10 A) from a distributor + LCSC %s fuse (loose)' % fcode))
    mpn = '64600001003 + cover 64800001009; fuse %s %s' % (fmpn, rating)
    return d.add(Part(ref, 'Device:Fuse', rating, FP_FUSE, {'1': n_in, '2': n_out}, d.sheet.key,
                      lcsc='C206887', mpn=mpn, mfr='Littelfuse', assembly='tht',
                      order='JLC/LCSC C206887 holder + C187509 cover + %s fuse (loose)' % fcode))
