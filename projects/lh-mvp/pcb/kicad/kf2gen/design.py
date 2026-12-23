"""Builds the complete -KF2 design (all sheets) from the spec."""

import functools

from . import symlib
from .model import Design
from .design_power import power_inputs, logic_supply
from .design_switches import switches_24, switches_12, outputs
from .design_can import can
from .design_mcu import mcu, up_link, analog
from .design_io import fans, rs485, inputs, mechanical
from .design_restart import up_reset, relays, router

SHEET_BUILDERS = [power_inputs, logic_supply, switches_24, can, switches_12, outputs, mcu, up_link, analog,
                  fans, rs485, inputs, up_reset, relays, router, mechanical]


@functools.lru_cache(None)
def pin_table(lib_id):
    return symlib.pins(symlib.flat_symbol(lib_id))


def build():
    d = Design()
    for fn in SHEET_BUILDERS:
        fn(d)
    d.resolve(pin_table)
    return d
