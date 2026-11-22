window.Wiring = window.Wiring || {};

// Library parts (parts/devices.js) of the devices and rails of this cabinet. Devices not listed
// keep their boxes in the 3D view and leave their conductors from the box faces. A device built
// from several parts lists them all; models are drawn in this order.
Wiring.projectParts = {
  devices: {
    FC1: 'schneider-acti9-ic60n-1p',
    FC2: 'schneider-acti9-ic60n-1p',
    FC3: 'schneider-acti9-ic60n-1p',
    TA1: 'stepperonline-a6-ec400h2b1-m17-sto',
    SF1: ['schneider-xb5as8444', 'schneider-zby9220'],
    GQ1: 'sunon-mf92252v3-1000u-a99',
    XF1: 'dsize-rj45-feedthrough',
    XF2: 'dsize-usb3-feedthrough',
    XF3: 'dsize-rj45-feedthrough',
    XF4: 'dsize-hdmi-feedthrough',
    XF6: 'dsize-hdmi-feedthrough',
    KF3: 'finder-38-51-7-024-0050',
    XF5: 'dsize-usbc-feedthrough',
    TB1: 'meanwell-xdr-120e',
    TB2: 'meanwell-xdr-120e',
    FB1: 'siemens-5sv3314-3',
    BT1: 'stego-kts-011'
  },
  rails: {
    R1: 'schneider-nsyamrd40357sb',
    R2: 'schneider-nsyamrd40357sb',
    R3: 'schneider-nsyamrd40357sb'
  }
};
