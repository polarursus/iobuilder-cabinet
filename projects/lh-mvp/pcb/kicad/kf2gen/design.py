"""Builds the complete -KF2 design (all sheets) from the spec."""

import functools

from . import symlib
from .model import Design
from .design_power import power_inputs, logic_supply
from .design_buck import bucks
from .design_switches import switches_24, switches_safe, switches_12, outputs
from .design_control import up_link, expanders, monitoring
from .design_watchdog import watchdog
from .design_sensors import sensors
from .design_io import fans, rs485, inputs, crosslink, mechanical

SHEET_BUILDERS = [power_inputs, bucks, logic_supply, switches_24, switches_safe, switches_12, outputs, up_link,
                  watchdog, expanders, monitoring, sensors, fans, rs485, inputs, crosslink, mechanical]


@functools.lru_cache(None)
def pin_table(lib_id):
    return symlib.pins(symlib.flat_symbol(lib_id))


def build():
    d = Design()
    for fn in SHEET_BUILDERS:
        fn(d)
    d.resolve(pin_table)
    return d
