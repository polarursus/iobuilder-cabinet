window.Wiring = window.Wiring || {};

// Choices of the 3D view that survive a reload (the renderer, Render on or off): kept in the page
// address (?param=value), which wins, and in this browser's storage. A sandboxed microsite may
// refuse storage or lose it on the reload, so the address carries the choice there.
//   get(param, key, values) -> the value from the address, else from storage, else null
//   keep(param, key, value)  stores it and puts it in the address without a reload (null takes
//                            it out of the address)
//   href(param, value)       the page address with it set, for a reload
//   render() / keepRender(on) View > Render on or off (?render=1), for either renderer
Wiring.cabinet3dChoice = (function () {
  'use strict';

  function get(param, key, values) {
    try {
      const v = new URLSearchParams(window.location.search).get(param);
      if (values.indexOf(v) >= 0) return v;
    } catch (err) {
      // no address to read: storage below
    }
    try {
      const v = localStorage.getItem(key);
      return values.indexOf(v) >= 0 ? v : null;
    } catch (err) {
      return null;
    }
  }

  function href(param, value) {
    const url = new URL(window.location.href);
    if (value === null || value === undefined) url.searchParams.delete(param);
    else url.searchParams.set(param, value);
    return url.href;
  }

  function keep(param, key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (err) {
      // storage refused: the address carries the choice
    }
    try {
      const next = href(param, value);
      if (next !== window.location.href) window.history.replaceState(window.history.state, '', next);
    } catch (err) {
      // an address that cannot be rewritten keeps the stored choice only
    }
  }

  const RENDER = { param: 'render', key: 'iobuilder-c3d-render' };
  const render = () => get(RENDER.param, RENDER.key, ['1', '0']) === '1';
  const keepRender = (on) => keep(RENDER.param, RENDER.key, on ? '1' : '0');

  return { get, keep, href, render, keepRender };
})();
