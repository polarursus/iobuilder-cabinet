window.Wiring = window.Wiring || {};

// Chooses the project of the page before any project or engine script runs: the URL parameter
// ?project=<id>, else the viewer's last choice, else the registry default; an id that is not in
// the registry is ignored. loadPage(list) then inserts the page scripts with the project files in
// their places among the engine scripts.
Wiring.projectLoader = (function () {
  'use strict';

  const REG = Wiring.projectRegistry || { default: '', projects: [] };
  const LAST_KEY = 'iobuilder-cabinet-project';

  const entryOf = (id) => REG.projects.find((p) => p.id === id) || null;

  function readLast() {
    try {
      return localStorage.getItem(LAST_KEY);
    } catch (e) {
      return null;
    }
  }

  // Private windows and blocked storage refuse the write; the choice then lasts for this page.
  function remember(id) {
    try {
      localStorage.setItem(LAST_KEY, id);
    } catch (e) {
      return false;
    }
    return true;
  }

  function fromUrl() {
    try {
      return new URLSearchParams(location.search).get('project');
    } catch (e) {
      return null;
    }
  }

  const asked = fromUrl();
  const id = [asked, readLast(), REG.default].find((x) => x && entryOf(x)) || (REG.projects[0] ? REG.projects[0].id : '');
  const entry = entryOf(id) || { id, title: id, files: [] };
  // State file of the project as serve.py keeps it (registry stateDir, else data/projects/<id>/).
  const stateFile = `${entry.stateDir || `data/projects/${entry.id}`}/state.json`;
  if (asked && asked === id) remember(id);

  // Inserts the scripts of the page in order: 'project:<file>' entries become the chosen
  // project's file when the registry lists it, and are skipped otherwise; 'project:*' becomes
  // the project's files that no other entry names, in registry order. Dynamic scripts with
  // async off run in insertion order, one after the other.
  function loadPage(list) {
    const named = new Set(list.filter((i) => i.startsWith('project:') && i !== 'project:*').map((i) => i.slice(8)));
    const expanded = list.flatMap((item) => (item === 'project:*' ? entry.files.filter((f) => !named.has(f)).map((f) => `project:${f}`) : [item]));
    expanded.forEach((item) => {
      let src = item;
      if (item.startsWith('project:')) {
        const name = item.slice(8);
        if (!entry.files.includes(name)) return;
        src = `projects/${entry.id}/${name}`;
      }
      const el = document.createElement('script');
      el.src = src;
      el.async = false;
      document.body.appendChild(el);
    });
  }

  // Address of the page for another project, keeping the open section.
  function urlFor(other) {
    return `${location.pathname}?project=${encodeURIComponent(other)}${location.hash}`;
  }

  return { id, entry, stateFile, projects: REG.projects.slice(), loadPage, remember, urlFor };
})();
