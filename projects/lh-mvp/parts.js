window.Wiring = window.Wiring || {};

// Library parts (parts/devices.js) of the devices and rails of the MVP box. Where data.js names
// no part yet, the lh-poc part of the same role stands in for its size (the Acti9 iC60N frame for
// the MCBs, the A6 drive, the Finder 38.51 relay, the type F RCCB); devices not listed are drawn
// from the sizes in cabinet.js.
Wiring.projectParts = {
  devices: {
    SF1: ['schneider-xb5as8444-door', 'schneider-zby9220-door'],
    FC1: 'schneider-acti9-ic60n-1p',
    FC2: 'schneider-acti9-ic60n-1p',
    FC3: 'schneider-acti9-ic60n-1p',
    FC4: 'schneider-acti9-ic60n-1p',
    FC5: 'schneider-acti9-ic60n-1p',
    FC6: 'schneider-acti9-ic60n-1p',
    FB1: 'siemens-5sv3314-3',
    QA1: 'finder-22-74-0-024-1717',
    TB1: 'meanwell-xdr-480e',
    TB2: 'meanwell-xdr-120e',
    TA1: 'stepperonline-a6-ec400h2b1-m17-sto',
    KF5: 'asrock-iep-6020e-5g',
    KF2: 'iobuilder-kf2-rev03',
    TF1: 'teltonika-rutc50',
    QB1: 'schneider-acti9-isw-2p-40a',
    FA1: 'schneider-acti9-iprd20-1pn',
    PG1: 'eastron-sdm120-modbus',
    EC1: 'seifert-oc-5708-570801201',
    EB3: 'stego-cr-027',
    RF1: 'schaffner-fn2090-16-06',
    WD1: 'gland-m20',
    vent: 'stego-da-084',
    'vent-2': 'stego-da-084',
    'ant-1': 'sma-bulkhead-ip68',
    'ant-2': 'sma-bulkhead-ip68',
    'ant-3': 'sma-bulkhead-ip68',
    'ant-4': 'sma-bulkhead-ip68',
    'GQ1-filter': 'mann-cu-1919',
    D1: 'duct-40x60-x550',
    D4: 'duct-40x60-x350',
    D6: 'duct-40x60-x510',
    V1: 'duct-40x60-y710',
    V2: 'duct-40x60-y510'
  },
  // Devices mounted turned against their library part: -TF1 stands on R2 with its length upright,
  // the Ethernet and power front up and the antenna sockets down (cabinet.js R2).
  axes: {
    TF1: ['y', '-x', 'z']
  },
  rails: {
    R1: 'schneider-nsyamrd40357sb',
    R2: 'schneider-nsyamrd40357sb',
    R3: 'schneider-nsyamrd40357sb',
    R4: 'schneider-nsyamrd40357sb'
  }
};
