"""Design model: parts with pin-to-net maps, grouped by schematic sheet."""

import json
import os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPEC_PATH = os.path.normpath(os.path.join(HERE, '..', 'kf2-board.json'))

# Passive catalogue: (kind, value, size) -> (LCSC, MPN). Numbers marked 'seen' were checked on the
# LCSC/JLC listing on 2026-11-23; the others are JLC basic parts to confirm in the BOM upload.
PASSIVES = {
    ('R', '0', '0603'): ('C21189', '0603WAF0000T5E'),
    ('R', '10', '1206'): ('C17903', '1206W4F100JT5E'),
    ('R', '33', '0603'): ('C23140', '0603WAF330JT5E'),          # seen
    ('R', '47', '0603'): ('C23182', '0603WAF470JT5E'),          # seen
    ('R', '100', '0603'): ('C22775', '0603WAF1000T5E'),
    ('R', '120', '1206'): ('C17909', '1206W4F1200T5E'),
    ('R', '330', '0603'): ('C23138', '0603WAF3300T5E'),
    ('R', '560', '0603'): ('C23204', '0603WAF5600T5E'),
    ('R', '1k', '0603'): ('C21190', '0603WAF1001T5E'),
    ('R', '1k', '1206'): ('C4410', '1206W4F1001T5E'),
    ('R', '1.2k', '0603'): ('C22765', '0603WAF1201T5E'),
    ('R', '2.2k', '0603'): ('C4190', '0603WAF2201T5E'),          # seen
    ('R', '3.3k', '0603'): ('C22978', '0603WAF3301T5E'),
    ('R', '4.7k', '0603'): ('C23162', '0603WAF4701T5E'),
    ('R', '10k', '0603'): ('C25804', '0603WAF1002T5E'),
    ('R', '10k', '1206'): ('C17902', '1206W4F1002T5E'),
    ('R', '10k 0.1%', '0603'): ('C95204', 'RT0603BRD0710KL'),   # seen, 25 ppm/K thin film
    ('R', '11k', '0603'): ('C25950', '0603WAF1102T5E'),          # seen
    ('R', '12k', '0603'): ('C22790', '0603WAF1202T5E'),
    ('R', '20k', '0603'): ('C4184', '0603WAF2002T5E'),
    ('R', '22k', '0603'): ('C31850', '0603WAF2202T5E'),          # seen
    ('R', '30k', '0603'): ('C22984', '0603WAF3002T5E'),
    ('R', '33k', '0603'): ('C4216', '0603WAF3302T5E'),
    ('R', '47k', '0603'): ('C25819', '0603WAF4702T5E'),
    ('R', '100k', '0603'): ('C25803', '0603WAF1003T5E'),
    ('R', '220k', '0603'): ('C22961', '0603WAF2203T5E'),         # seen (datasheet name)
    ('R', '470k', '0603'): ('C23178', '0603WAF4703T5E'),         # seen
    ('R', '1M', '0603'): ('C22935', '0603WAF1004T5E'),
    ('R', '1M', '1206'): ('C17927', '1206W4F1004T5E'),
    ('C', '10pF', '0603'): ('C1634', 'CL10C100JB8NNNC'),         # seen
    ('C', '100pF', '0603'): ('C14858', 'CC0603JRNPO9BN101'),
    ('C', '1nF', '0603'): ('C1588', 'CC0603KRX7R9BB102'),
    ('C', '2.2nF', '0603'): ('C1604', 'CC0603KRX7R9BB222'),
    ('C', '3.3nF', '0603'): ('C107088', 'CC0603KRX7R9BB332'),     # seen
    ('C', '10nF', '0603'): ('C57112', 'CC0603KRX7R9BB103'),
    ('C', '100nF', '0603'): ('C14663', 'CC0603KRX7R9BB104'),
    ('C', '1uF', '1206'): ('C1848', 'CL31B105KBHNNNE'),
    ('C', '22uF', '0805'): ('C45783', 'CL21A226MAQNNNE'),
    ('C', '4.7uF', '0805'): ('C1779', 'CL21A475KAQNNNE'),
    ('C', '10uF', '1210'): ('C77102', 'GRM32ER71H106KA12L'),
    ('C', '4.7nF 1kV', '1206'): ('C107198', 'CC1206KKX7RCBB472'),  # seen
}

FP_R = {'0603': 'Resistor_SMD:R_0603_1608Metric', '1206': 'Resistor_SMD:R_1206_3216Metric'}
FP_C = {'0603': 'Capacitor_SMD:C_0603_1608Metric', '0805': 'Capacitor_SMD:C_0805_2012Metric',
        '1206': 'Capacitor_SMD:C_1206_3216Metric', '1210': 'Capacitor_SMD:C_1210_3225Metric'}

VOLT = {'C': {'10pF': '50V', '100pF': '50V', '1nF': '50V', '2.2nF': '50V', '10nF': '50V', '100nF': '50V', '1uF': '50V',
              '22uF': '25V', '10uF': '50V', '4.7nF 1kV': '1kV', '3.3nF': '50V', '4.7uF': '25V'}}


class Part:
    def __init__(self, ref, lib_id, value, footprint, pins, sheet, lcsc='', mpn='', mfr='',
                 assembly='smt', fit='', desc='', order='', group=None):
        self.ref = ref
        self.lib_id = lib_id
        self.value = value
        self.footprint = footprint
        self.pins = dict(pins)
        self.sheet = sheet
        self.lcsc = lcsc
        self.mpn = mpn
        self.mfr = mfr
        self.assembly = assembly  # smt | tht | hand | none
        self.fit = fit
        self.desc = desc
        self.order = order
        self.group = group
        self.resolved = None  # pin number -> net, filled by Design.resolve()

    def fields(self):
        out = []
        if self.mpn:
            out.append(('MPN', self.mpn))
        if self.mfr:
            out.append(('Manufacturer', self.mfr))
        if self.lcsc:
            out.append(('LCSC', self.lcsc))
        if self.order:
            out.append(('Order', self.order))
        out.append(('Assembly', {'smt': 'JLC SMT', 'tht': 'JLC THT or hand', 'hand': 'hand (certified part)',
                                 'none': 'not assembled'}[self.assembly]))
        if self.fit:
            out.append(('Fit', self.fit))
        return out


class Sheet:
    def __init__(self, key, number, title, notes=()):
        self.key = key
        self.number = number
        self.title = title
        self.notes = list(notes)
        self.groups = []  # list of (caption, [refs])


class Design:
    def __init__(self):
        self.spec = json.load(open(SPEC_PATH, encoding='utf-8'))
        self.parts = []
        self.by_ref = {}
        self.sheets = []
        self.sheet = None
        self._counters = {}
        self.flags = []  # (sheet key, net) PWR_FLAG placements

    # sheets and references -------------------------------------------------
    def begin_sheet(self, key, title, notes=()):
        sh = Sheet(key, len(self.sheets) + 1, title, notes)
        self.sheets.append(sh)
        self.sheet = sh
        return sh

    def group(self, caption):
        self.sheet.groups.append((caption, []))

    def next_ref(self, prefix):
        key = (self.sheet.key, prefix)
        n = self._counters.get(key, 0) + 1
        self._counters[key] = n
        return '%s%d%02d' % (prefix, self.sheet.number, n)

    def add(self, part):
        if part.ref in self.by_ref:
            raise ValueError('duplicate ref ' + part.ref)
        part.sheet = self.sheet.key
        self.parts.append(part)
        self.by_ref[part.ref] = part
        if not self.sheet.groups:
            self.sheet.groups.append(('', []))
        self.sheet.groups[-1][1].append(part.ref)
        return part

    def flag(self, net):
        self.flags.append((self.sheet.key, net))

    # passive helpers -------------------------------------------------------
    def R(self, value, n1, n2, size='0603', ref=None, desc='', fit=''):
        lcsc, mpn = PASSIVES[('R', value, size)]
        return self.add(Part(ref or self.next_ref('R'), 'Device:R', value, FP_R[size], {'1': n1, '2': n2},
                             self.sheet.key, lcsc=lcsc, mpn=mpn, desc=desc, fit=fit))

    def C(self, value, n1, n2, size='0603', ref=None, desc='', fit=''):
        lcsc, mpn = PASSIVES[('C', value, size)]
        v = value if ' ' in value else value + ' ' + VOLT['C'].get(value, '')
        return self.add(Part(ref or self.next_ref('C'), 'Device:C', v.strip(), FP_C[size], {'1': n1, '2': n2},
                             self.sheet.key, lcsc=lcsc, mpn=mpn, desc=desc, fit=fit))

    def LED(self, ref, anode, cathode, desc='', fit=''):
        return self.add(Part(ref, 'Device:LED', 'green', 'LED_SMD:LED_0603_1608Metric',
                             {'2': anode, '1': cathode}, self.sheet.key, lcsc='C12624', mpn='KT-0603G',
                             mfr='Hubei KENTO', desc=desc, fit=fit))

    def TVS(self, ref, kind, net, gnd='GND', fit=''):
        info = {'SMBJ33CA': ('C83325', 'Diode_SMD:D_SMB'), 'SMBJ15CA': ('C78809', 'Diode_SMD:D_SMB'),
                'SMCJ33CA': ('C224050', 'Diode_SMD:D_SMC'), 'SMCJ15CA': ('C310017', 'Diode_SMD:D_SMC')}[kind]
        return self.add(Part(ref, 'Device:D_TVS', kind, info[1], {'1': net, '2': gnd}, self.sheet.key,
                             lcsc=info[0], mpn=kind, mfr='Littelfuse', fit=fit))

    def NMOS(self, ref, g, d, s='GND', fit=''):
        return self.add(Part(ref, 'Transistor_FET:2N7002', '2N7002', 'Package_TO_SOT_SMD:SOT-23',
                             {'1': g, '3': d, '2': s}, self.sheet.key, lcsc='C8545', mpn='2N7002', mfr='CJ',
                             fit=fit))

    def FB(self, n1, n2, ref=None, desc=''):
        return self.add(Part(ref or self.next_ref('FB'), 'Device:FerriteBead_Small', '600R@100MHz',
                             'Inductor_SMD:L_0603_1608Metric', {'1': n1, '2': n2}, self.sheet.key, lcsc='C1002',
                             mpn='GZ1608D601TF', mfr='Sunlord', desc=desc))

    def ESD4(self, ref, lines, vp, fit=''):
        """SRV05-4 four-line ESD array; vp is the clamp rail of the lines."""
        pins = {'IO%d' % (k + 1): n for k, n in enumerate(lines)}
        for k in range(len(lines), 4):
            pins['IO%d' % (k + 1)] = None
        pins.update({'VP': vp, 'VN': 'GND'})
        return self.add(Part(ref, 'Power_Protection:SRV05-4', 'SRV05-4', 'Package_TO_SOT_SMD:SOT-23-6', pins,
                             self.sheet.key, lcsc='C85364', mpn='SRV05-4', fit=fit))

    def TP(self, ref, net, desc=''):
        return self.add(Part(ref, 'Connector:TestPoint', net if not desc else desc,
                             'TestPoint:TestPoint_Pad_D1.5mm', {'1': net}, self.sheet.key, assembly='none'))

    # resolution --------------------------------------------------------------
    def resolve(self, pin_table):
        """pin_table(lib_id) -> list of Pin. Map pin keys (number or name) to pin numbers."""
        for p in self.parts:
            pins = pin_table(p.lib_id)
            by_num = {}
            for pin in pins:
                by_num.setdefault(pin.number, pin)
            res = {}
            for key, net in p.pins.items():
                key = str(key)
                if key in by_num:
                    res[key] = net
                    continue
                hits = [pin.number for pin in pins if pin.name == key]
                if not hits:
                    raise KeyError('%s: no pin %r in %s' % (p.ref, key, p.lib_id))
                for n in hits:
                    res[n] = net
            missing = [n for n in by_num if n not in res and by_num[n].etype != 'no_connect']
            if missing:
                raise KeyError('%s (%s): pins without a net or NC: %s' % (p.ref, p.lib_id, missing))
            for n in by_num:
                res.setdefault(n, None)
            p.resolved = res

    def nets(self):
        out = {}
        for p in self.parts:
            for num, net in p.resolved.items():
                if net:
                    out.setdefault(net, []).append((p.ref, num))
        return out

    def spec_connector(self, cid):
        for c in self.spec['connectors']:
            if c['id'] == cid:
                return c
        raise KeyError(cid)

    def spec_part(self, ref):
        for p in self.spec['parts']:
            if p['ref'] == ref:
                return p
        raise KeyError(ref)


NC = None
