(() => {
  'use strict';

  /* ------------------------------------------------------------------
     DATA SOURCE
     The map reads the "Projects" tab of the team's Google Sheet live.
     If the Sheet can't be reached, it falls back to developments.json
     (a saved copy in this repo). To switch Sheets, change SHEET_ID.
     The Sheet must be shared as "Anyone with the link can view".
  ------------------------------------------------------------------ */
  const SHEET_ID = '1C7I2ePadMoOT3ncXLzTYvKJLEVz74O-zX7cwZ37CtiI';
  const SHEET_TAB = 'Projects';
  const SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_TAB)}`;
  const LOCAL_DATA_URL = './developments.json';

  const CENTER = [42.2808, -83.743];
  const START_ZOOM = 13;
  const ANN_ARBOR_BOUNDS = [[42.205, -83.83], [42.34, -83.65]];
  /* Colors come from the Okabe-Ito palette (designed to stay distinguishable for the
     common kinds of color blindness). Every type ALSO has its own shape, so color is never
     the only clue. `plain` and `desc` feed the "What do these mean?" explainer. */
  const TYPE_INFO = Object.freeze({
    'Luxury apartments': { color: '#CC79A7', glyph: 'diamond', plain: 'High-end apartments',
      desc: 'Apartments with premium finishes and extras like a gym or rooftop deck. Rents are usually well above the local average. We only use this label when the developer or news coverage calls a project luxury or high-end.' },
    'Market-rate apartments': { color: '#E69F00', glyph: 'square', plain: 'Apartments at regular market rent',
      desc: 'Apartments rented for whatever the local market will pay. There are no income limits and no rent cap.' },
    'Student housing': { color: '#F0E442', glyph: 'triangle', plain: 'Apartments built for students',
      desc: 'Buildings designed mainly for university students, often rented by the bedroom and close to campus.' },
    'Affordable housing': { color: '#009E73', glyph: 'circle', plain: 'Income-restricted affordable homes',
      desc: 'Homes with rent or price limits for people under a certain income, usually set as a share of the area’s median income.' },
    'Mixed-use': { color: '#0072B2', glyph: 'hexagon', plain: 'Homes, shops or offices in one development',
      desc: 'One development that combines several uses, such as apartments above stores, or housing next to a public building.' },
    'University / institutional': { color: '#56B4E9', glyph: 'star', plain: 'University or hospital project',
      desc: 'A project by the University of Michigan or another large institution like a hospital. U-M projects are not subject to city zoning.' },
    'Data center': { color: '#4A4A4A', glyph: 'cross', plain: 'Computer data center',
      desc: 'A building full of computers that store and process online data. These use a lot of electricity and water.' },
    'Hotel': { color: '#D55E00', glyph: 'triangle-down', plain: 'Hotel',
      desc: 'A building with rooms rented by the night to visitors.' },
    'Office & commercial': { color: '#8B6B4A', glyph: 'ring', plain: 'Offices or business space',
      desc: 'Buildings for businesses: offices, labs, stores or similar space.' },
    'Parks & open space': { color: '#8CBF3F', glyph: 'plus', plain: 'Park or open space',
      desc: 'Public parks, trails, plazas and green space.' },
    'Not yet established': { color: '#8A8A8A', glyph: 'dot', plain: 'Project type not confirmed yet',
      desc: 'We haven’t confirmed what kind of project this is yet.' }
  });
  const TYPE_COLORS = Object.freeze(Object.fromEntries(Object.entries(TYPE_INFO).map(([name, info]) => [name, info.color])));
  const GLYPHS = Object.freeze({
    diamond: '<path d="M14 8.6 18.9 13.6 14 18.6 9.1 13.6z"/>',
    square: '<rect x="10" y="9.6" width="8" height="8"/>',
    triangle: '<path d="M14 8.8 19 17.8H9z"/>',
    'triangle-down': '<path d="M9 9.4H19L14 18.4z"/>',
    circle: '<circle cx="14" cy="13.6" r="4.4"/>',
    hexagon: '<path d="M14 8.6 18.3 11.1V16.1L14 18.6 9.7 16.1V11.1z"/>',
    star: '<path d="M14.0 8.2 L15.4 11.7 L19.1 11.9 L16.2 14.3 L17.2 18.0 L14.0 15.9 L10.8 18.0 L11.8 14.3 L8.9 11.9 L12.6 11.7z"/>',
    cross: '<path transform="rotate(45 14 13.6)" d="M12.7 8.4h2.6v3.9h3.9v2.6h-3.9v3.9h-2.6v-3.9H8.8v-2.6h3.9z"/>',
    plus: '<path d="M12.7 8.4h2.6v3.9h3.9v2.6h-3.9v3.9h-2.6v-3.9H8.8v-2.6h3.9z"/>',
    ring: '<circle cx="14" cy="13.6" r="3.6" fill="none" stroke="currentColor" stroke-width="2.2"/>',
    dot: '<circle cx="14" cy="13.6" r="2.4"/>'
  });
  const typeInfo = (type) => TYPE_INFO[type] || TYPE_INFO['Not yet established'];
  const STAGES = ['Proposed', 'Approved', 'Under construction', 'Recently completed', 'Long-range plan', 'Denied or withdrawn'];
  const ZONE_ORDER = [
    'Downtown / Main Street',
    'Central Campus / State St / South U',
    'Kerrytown / Lower Town / North Side',
    'North Campus / Plymouth Rd',
    'South State / Briarwood / Eisenhower',
    'East Side: Packard / Washtenaw',
    'West Side: Jackson / Stadium / Maple',
    'Nearby (outside Ann Arbor)'
  ];
  const DEFAULT_MEETINGS = 'Ann Arbor City Planning Commission and City Council agendas are posted at a2gov.legistar.com. Active private developments are listed on engage.a2gov.org.';
  const TOUR_KEY = 'a2-explorer-tour-seen';
  const TEXT_KEY = 'a2-explorer-text-size';
  const PHOTON_URL = 'https://photon.komoot.io/api/';
  const PHOTON_BBOX = '-83.95,42.15,-83.50,42.40';

  const elements = {
    area: document.querySelector('#area-filter'),
    stage: document.querySelector('#stage-filter'),
    browse: document.querySelector('#browse-button'),
    close: document.querySelector('#close-drawer'),
    content: document.querySelector('#drawer-content'),
    drawer: document.querySelector('#detail-drawer'),
    backdrop: document.querySelector('#drawer-backdrop'),
    legend: document.querySelector('#legend'),
    count: document.querySelector('#site-count'),
    form: document.querySelector('#search-form'),
    search: document.querySelector('#address-search'),
    searchMessage: document.querySelector('#search-message'),
    live: document.querySelector('#live-status'),
    tourButton: document.querySelector('#tour-button'),
    suggestions: document.querySelector('#search-suggestions'),
    typeHelp: document.querySelector('#type-help-list'),
    textSizeButtons: document.querySelectorAll('.text-size-btn')
  };
  let map;
  let streetLayer;
  let satelliteLayers;
  let data = [];
  let dataSource = '';
  let markers = new Map();
  let enabledTypes = new Set();
  let youMarker = null;
  let returnFocus = null;
  let searchResults = null;

  const known = (value) => typeof value === 'string' && value.trim() ? value.trim() : null;
  const hasCoordinates = (project) => Number.isFinite(project.lat) && Number.isFinite(project.lng) && project.lat >= 42.0 && project.lat <= 42.45 && project.lng >= -84.1 && project.lng <= -83.4;
  const projectType = (project) => TYPE_COLORS[known(project.type)] ? known(project.type) : 'Not yet established';
  const projectColor = (project) => TYPE_COLORS[projectType(project)];
  const statusName = (project) => known(project.status) || 'Not yet established';
  /* Plain names: if the Sheet has a `plain_name` column, it becomes the headline and the
     official name is shown underneath. Without it, the official name is used. */
  const displayName = (project) => known(project.plain_name) || known(project.name) || 'Not yet established';
  const officialName = (project) => (known(project.plain_name) && known(project.name) && project.plain_name.trim() !== project.name.trim()) ? project.name.trim() : null;
  const plainKind = (project) => typeInfo(projectType(project)).plain;
  const heroPhotoUrl = (project) => safeHttpUrl(known((project.existing || {}).photo) || known((project.proposed || {}).rendering));
  const glyphSvg = (type) => `<svg viewBox="0 0 28 28" focusable="false"><circle cx="14" cy="14" r="13" fill="${typeInfo(type).color}"/><circle cx="14" cy="14" r="8.8" fill="#fff"/><g class="pin-glyph" transform="translate(0 .4)">${GLYPHS[typeInfo(type).glyph]}</g></svg>`;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const safeHttpUrl = (candidate) => {
    if (typeof candidate !== 'string' || !candidate.trim()) return null;
    try {
      const parsed = new URL(candidate, window.location.href);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
    } catch (_) {
      return null;
    }
  };
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };
  const appendEstablished = (parent, value, className = '') => {
    const content = known(value);
    const node = make('span', className + (content ? '' : ' not-established'), content || 'Not yet established');
    parent.append(node);
    return node;
  };
  const announce = (message) => { elements.live.textContent = message; };
  const storage = {
    get(key) { try { return window.localStorage.getItem(key); } catch (_) { return null; } },
    set(key, value) { try { window.localStorage.setItem(key, value); } catch (_) { /* storage unavailable */ } }
  };

  /* ---------------- Data loading (Google Sheet → fallback JSON) ---------------- */

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (inQuotes) {
        if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
        else if (char === '"') inQuotes = false;
        else field += char;
      } else if (char === '"') inQuotes = true;
      else if (char === ',') { row.push(field); field = ''; }
      else if (char === '\n' || char === '\r') {
        if (char === '\r' && text[i + 1] === '\n') i += 1;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += char;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((cell) => cell.trim()));
  }

  function splitList(value) {
    return String(value || '').split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
      const index = part.indexOf('|');
      return index === -1 ? [part, ''] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
    });
  }

  function rowToProject(r) {
    const yes = (v) => String(v || '').trim().toLowerCase() === 'yes';
    return {
      id: known(r.id) || known(r.name) || '',
      name: r.name, plain_name: r.plain_name, area: r.zone, address: r.address,
      lat: parseFloat(r.lat), lng: parseFloat(r.lng), location_note: r.location_note,
      type: r.type, status: r.status,
      outside_city: yes(r.outside_city), university_project: yes(r.university_project),
      developer: r.developer, size: r.size, summary: r.summary, plain_language: r.plain_language,
      notice_text: r.notice_text || '',
      existing: { use: r.today_use, photo: r.photo_url },
      proposed: { use: r.proposed_use, rendering: r.rendering_url },
      photo_credit: r.photo_credit,
      zoning: { current: r.zoning_current, proposed_change: r.zoning_change },
      dates: splitList(r.timeline).map(([date, label]) => ({ date, label })),
      documents: splitList(r.sources).map(([title, url]) => ({ title, url })),
      meetings: r.meetings, last_checked: r.last_checked
    };
  }

  async function fetchWithTimeout(url, ms) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), ms);
    try { return await fetch(url, { signal: controller.signal, cache: 'no-store' }); }
    finally { window.clearTimeout(timer); }
  }

  async function loadFromSheet() {
    const response = await fetchWithTimeout(SHEET_CSV_URL, 7000);
    if (!response.ok) throw new Error('Sheet unavailable');
    const text = await response.text();
    if (/^\s*</.test(text)) throw new Error('Sheet is not shared publicly');
    const rows = parseCsv(text);
    const header = (rows.shift() || []).map((h) => h.trim());
    if (!header.includes('name')) throw new Error('Sheet header row not found');
    return rows.map((cells) => Object.fromEntries(header.map((key, i) => [key, (cells[i] || '').trim()])))
      .filter((r) => known(r.name))
      .map(rowToProject);
  }

  async function loadFromLocal() {
    const response = await fetch(LOCAL_DATA_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error('Saved project data could not be loaded');
    const loaded = await response.json();
    if (!Array.isArray(loaded)) throw new Error('Project data must be a list');
    return loaded;
  }

  async function loadData() {
    let loaded = [];
    try {
      loaded = await loadFromSheet();
      dataSource = 'live Google Sheet';
      if (!loaded.length) throw new Error('Sheet is empty');
    } catch (_) {
      try {
        loaded = await loadFromLocal();
        dataSource = 'saved copy';
      } catch (__) {
        loaded = [];
      }
    }
    data = loaded.filter((project) => project && typeof project === 'object' && typeof project.id === 'string' && project.id);
    if (!data.length) {
      elements.count.textContent = 'Project records could not be loaded';
      showList({ title: 'Project records unavailable' });
      return;
    }
    fillFilters();
    for (const project of data) if (hasCoordinates(project)) makeMarker(project);
    updateMarkers();
    announce(`${data.length} development records loaded.`);
    maybeStartTour();
  }

  /* ---------------- Map ---------------- */

  function initMap() {
    if (!window.L) throw new Error('The map library could not be loaded. Check your internet connection and reload.');
    map = L.map('map', { zoomControl: false, scrollWheelZoom: true }).setView(CENTER, START_ZOOM);
    streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      subdomains: 'abc', maxZoom: 19
    }).addTo(map);
    satelliteLayers = L.layerGroup([
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics', maxZoom: 19
      }),
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 })
    ]);
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const ViewToggle = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const wrap = L.DomUtil.create('div', 'view-toggle');
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', 'Map style');
        const mapBtn = L.DomUtil.create('button', 'view-toggle-btn', wrap);
        mapBtn.type = 'button';
        mapBtn.textContent = 'Map';
        mapBtn.setAttribute('aria-pressed', 'true');
        const satBtn = L.DomUtil.create('button', 'view-toggle-btn', wrap);
        satBtn.type = 'button';
        satBtn.textContent = 'Satellite';
        satBtn.setAttribute('aria-pressed', 'false');
        const set = (satellite) => {
          if (satellite) { map.removeLayer(streetLayer); satelliteLayers.addTo(map); }
          else { map.removeLayer(satelliteLayers); streetLayer.addTo(map); }
          mapBtn.setAttribute('aria-pressed', String(!satellite));
          satBtn.setAttribute('aria-pressed', String(satellite));
          document.querySelector('.map-shell').classList.toggle('is-satellite', satellite);
        };
        L.DomEvent.on(mapBtn, 'click', (e) => { L.DomEvent.stop(e); set(false); });
        L.DomEvent.on(satBtn, 'click', (e) => { L.DomEvent.stop(e); set(true); });
        L.DomEvent.disableClickPropagation(wrap);
        return wrap;
      }
    });
    new ViewToggle().addTo(map);
  }

  function matchesFilters(project) {
    const area = elements.area.value;
    const stage = elements.stage.value;
    return (area === 'all' || project.area === area)
      && (stage === 'all' || statusName(project) === stage)
      && enabledTypes.has(projectType(project));
  }

  function projectList() {
    if (searchResults) return searchResults.map((result) => result.project);
    return data.filter(matchesFilters);
  }

  function updateCount() {
    const filtered = projectList();
    const mappedCount = filtered.filter(hasCoordinates).length;
    elements.count.textContent = data.length
      ? `${mappedCount} ${mappedCount === 1 ? 'site' : 'sites'} on the map · ${filtered.length} ${filtered.length === 1 ? 'record' : 'records'}`
      : 'No project records loaded';
  }

  function updateMarkers() {
    if (!map) return;
    for (const [id, marker] of markers) {
      const project = data.find((item) => item.id === id);
      if (project && hasCoordinates(project) && matchesFilters(project)) marker.addTo(map);
      else marker.remove();
    }
    updateCount();
  }

  function fitToFiltered() {
    const area = elements.area.value;
    if (area === 'all') { map.flyTo(CENTER, START_ZOOM, { duration: reducedMotion() ? 0 : 0.6 }); return; }
    const points = projectList().filter(hasCoordinates).map((p) => [p.lat, p.lng]);
    if (!points.length) return;
    if (points.length === 1) map.flyTo(points[0], 15, { duration: reducedMotion() ? 0 : 0.6 });
    else map.flyToBounds(points, { padding: [80, 80], maxZoom: 15, duration: reducedMotion() ? 0 : 0.6 });
  }

  function makeMarker(project) {
    const color = projectColor(project);
    const info = typeInfo(projectType(project));
    const icon = L.divIcon({
      className: 'project-marker-host',
      html: `<span class="project-pin${project.outside_city ? ' is-outside' : ''}" style="--pin-color:${color}" aria-hidden="true"><svg viewBox="0 0 28 38"><path class="pin-body" d="M14 1.5C7.1 1.5 1.5 7 1.5 13.8c0 9.2 11.1 21 11.6 21.5a1.2 1.2 0 0 0 1.8 0c.5-.5 11.6-12.3 11.6-21.5C26.5 7 20.9 1.5 14 1.5z"/><circle class="pin-disc" cx="14" cy="13.6" r="8"/><g class="pin-glyph">${GLYPHS[info.glyph]}</g></svg></span>`,
      iconSize: [28, 38], iconAnchor: [14, 37]
    });
    const marker = L.marker([project.lat, project.lng], { icon, keyboard: true, title: `${displayName(project)} (${projectType(project)})` });
    marker.on('click', () => openProject(project, marker.getElement()));
    marker.on('keypress', (event) => { if (event.originalEvent && (event.originalEvent.key === 'Enter' || event.originalEvent.key === ' ')) openProject(project, marker.getElement()); });
    markers.set(project.id, marker);
  }

  function fillFilters() {
    const present = [...new Set(data.map((item) => known(item.area)).filter(Boolean))];
    const ordered = [...ZONE_ORDER.filter((z) => present.includes(z)), ...present.filter((z) => !ZONE_ORDER.includes(z)).sort()];
    for (const area of ordered) {
      const option = document.createElement('option');
      option.value = area;
      option.textContent = area;
      elements.area.append(option);
    }
    const presentStages = new Set(data.map(statusName));
    for (const stage of [...STAGES.filter((s) => presentStages.has(s)), ...[...presentStages].filter((s) => !STAGES.includes(s))]) {
      const option = document.createElement('option');
      option.value = stage;
      option.textContent = stage;
      elements.stage.append(option);
    }
    const presentTypes = Object.keys(TYPE_COLORS).filter((type) => data.some((p) => projectType(p) === type));
    enabledTypes = new Set(presentTypes);
    for (const type of presentTypes) {
      const button = make('button', 'legend-chip');
      button.type = 'button';
      button.dataset.type = type;
      button.setAttribute('aria-pressed', 'true');
      button.setAttribute('aria-label', `Show or hide ${type} projects`);
      const swatch = make('span', 'legend-swatch');
      swatch.innerHTML = glyphSvg(type);
      swatch.setAttribute('aria-hidden', 'true');
      button.append(swatch, document.createTextNode(type));
      button.addEventListener('click', () => {
        if (enabledTypes.has(type)) enabledTypes.delete(type);
        else enabledTypes.add(type);
        button.setAttribute('aria-pressed', String(enabledTypes.has(type)));
        searchResults = null;
        updateMarkers();
        if (elements.drawer.classList.contains('is-open')) showList();
      });
      elements.legend.append(button);
    }
    buildTypeHelp(presentTypes);
  }

  function buildTypeHelp(types) {
    if (!elements.typeHelp) return;
    elements.typeHelp.replaceChildren();
    for (const type of types) {
      const term = make('dt');
      const swatch = make('span', 'legend-swatch');
      swatch.innerHTML = glyphSvg(type);
      swatch.setAttribute('aria-hidden', 'true');
      term.append(swatch, document.createTextNode(type));
      elements.typeHelp.append(term, make('dd', '', typeInfo(type).desc));
    }
  }

  /* ---------------- Drawer ---------------- */

  function openDrawer(contentNode, trigger) {
    returnFocus = trigger || document.activeElement;
    elements.content.replaceChildren(contentNode);
    elements.content.scrollTop = 0;
    elements.drawer.classList.add('is-open');
    elements.drawer.setAttribute('aria-hidden', 'false');
    elements.drawer.inert = false;
    elements.backdrop.classList.add('is-visible');
    elements.browse.setAttribute('aria-expanded', 'true');
    window.setTimeout(() => elements.close.focus(), 70);
  }

  function closeDrawer() {
    elements.drawer.classList.remove('is-open');
    elements.drawer.setAttribute('aria-hidden', 'true');
    elements.drawer.inert = true;
    elements.backdrop.classList.remove('is-visible');
    elements.browse.setAttribute('aria-expanded', 'false');
    if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
  }

  function sectionTitle(text) { return make('h2', 'drawer-section-title', text); }

  function makeStatus(project) {
    const name = statusName(project);
    return make('span', 'status-tag' + (name === 'Not yet established' ? ' status-unknown' : '') + (name === 'Denied or withdrawn' ? ' status-denied' : ''), name);
  }

  function makeType(project) {
    const type = make('span', 'type-tag', projectType(project));
    type.style.setProperty('--project-color', projectColor(project));
    return type;
  }

  function makeFlags(project) {
    const flags = [];
    if (project.outside_city) flags.push(make('span', 'flag-tag flag-outside', 'Outside Ann Arbor city limits'));
    if (project.university_project) flags.push(make('span', 'flag-tag flag-um', 'U-M project · not subject to city zoning'));
    return flags;
  }

  function makeProjectCard(project, distance) {
    const button = make('button', 'project-card');
    button.type = 'button';
    button.setAttribute('aria-label', `Open ${displayName(project)}${distance === undefined ? '' : `, ${distance.toFixed(1)} miles away`}`);
    const top = make('div', 'project-card-top');
    const text = make('div');
    text.append(make('h3', 'project-card-name', displayName(project)));
    text.append(make('p', 'project-card-plain', plainKind(project)));
    appendEstablished(text, project.address, 'project-card-address');
    top.append(text, makeType(project));
    button.append(top);
    const cardPhoto = heroPhotoUrl(project);
    if (cardPhoto) {
      const img = document.createElement('img');
      img.className = 'card-photo';
      img.src = cardPhoto;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove(), { once: true });
      button.append(img);
    }
    if (Number.isFinite(distance)) button.append(make('div', 'project-card-address', `${distance.toFixed(1)} mi from your search`));
    const summary = known(project.summary);
    button.append(make('p', 'project-card-summary' + (summary ? '' : ' not-established'), summary || 'Not yet established'));
    const tags = make('div', 'tag-row');
    tags.append(makeStatus(project), ...makeFlags(project));
    button.append(tags, make('span', 'view-project', 'View project details  ↗'));
    button.addEventListener('click', () => openProject(project, button));
    return button;
  }

  function showList(options = {}) {
    const content = make('div');
    content.append(make('h1', 'drawer-title', options.title || 'Development records'));
    content.append(make('p', 'drawer-intro', options.intro || 'Choose a site to compare what’s there today with what’s proposed. Missing details are shown plainly, not filled in by guesswork.'));
    const projects = options.results || projectList();
    if (options.nearest) {
      content.append(sectionTitle('Closest mapped projects'));
      if (!projects.length) content.append(make('p', 'empty-note', 'No mapped project records are close to this address yet.'));
    } else {
      content.append(sectionTitle(`${projects.length} ${projects.length === 1 ? 'record' : 'records'}`));
    }
    const list = make('div', 'project-list');
    for (const entry of projects) {
      const project = options.nearest ? entry.project : entry;
      list.append(makeProjectCard(project, options.nearest ? entry.distance : undefined));
    }
    if (!projects.length && !options.nearest) list.append(make('p', 'empty-note', 'No records match these filters. Choose another area or stage, or turn a project type back on in the legend.'));
    content.append(list);
    if (!data.length) content.append(make('p', 'empty-note', 'Project records could not be loaded. Check your connection and reload the page.'));
    else content.append(make('p', 'source-note', `Data: ${dataSource}. Built by students from public records and local news. Always check the official sources linked in each record.`));
    openDrawer(content, document.activeElement);
  }

  function displayImageOrPlaceholder(parent, url, placeholder, alt) {
    const safe = safeHttpUrl(url);
    const slot = make('div', 'image-slot');
    if (safe) {
      const image = document.createElement('img');
      image.src = safe;
      image.alt = alt;
      image.loading = 'lazy';
      image.addEventListener('error', () => slot.replaceChildren(make('span', '', placeholder)), { once: true });
      slot.append(image);
    } else {
      slot.textContent = placeholder;
    }
    parent.append(slot);
  }

  function makeComparisonBox(title, use, image, placeholder, alt) {
    const box = make('section', 'comparison-box');
    box.append(make('h3', 'comparison-label', title));
    const useLine = make('div', 'comparison-use');
    appendEstablished(useLine, use);
    box.append(useLine);
    displayImageOrPlaceholder(box, image, placeholder, alt);
    return box;
  }

  function appendDocument(parent, item) {
    const li = make('li');
    const title = known(item && item.title) || 'Not yet established';
    const url = safeHttpUrl(item && item.url);
    if (url) {
      const link = make('a', '', title);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      li.append(link);
    } else {
      appendEstablished(li, title);
    }
    parent.append(li);
  }

  function externalLink(label, href, className) {
    const link = make('a', className, label);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function makeSiteViewer(project) {
    const wrap = make('div', 'site-viewer');
    if (!hasCoordinates(project)) {
      wrap.append(make('p', 'empty-note', 'This site doesn’t have a map location yet.'));
      return wrap;
    }
    const ll = `${project.lat},${project.lng}`;
    const frame = document.createElement('iframe');
    frame.className = 'mini-map';
    frame.title = `Google map of ${displayName(project)}`;
    frame.loading = 'lazy';
    frame.referrerPolicy = 'no-referrer-when-downgrade';
    const views = {
      aerial: `https://maps.google.com/maps?q=${encodeURIComponent(ll)}&t=h&z=17&output=embed`,
      street: `https://maps.google.com/maps?layer=c&cbll=${encodeURIComponent(ll)}&cbp=11,0,0,0,0&output=svembed`
    };
    frame.src = views.aerial;
    const tabs = make('div', 'view-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Site view');
    const tabButtons = [];
    for (const [key, label] of [['aerial', 'Aerial map'], ['street', 'Street view']]) {
      const tab = make('button', 'view-tab', label);
      tab.type = 'button';
      tab.setAttribute('aria-pressed', String(key === 'aerial'));
      tab.addEventListener('click', () => {
        frame.src = views[key];
        for (const other of tabButtons) other.setAttribute('aria-pressed', String(other === tab));
      });
      tabButtons.push(tab);
      tabs.append(tab);
    }
    wrap.append(tabs, frame);
    const buttons = make('div', 'map-links');
    buttons.append(
      externalLink('Open in Google Maps ↗', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ll)}`, 'map-link'),
      externalLink('Street View ↗', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(ll)}`, 'map-link'),
      externalLink('Google Earth ↗', `https://earth.google.com/web/search/${encodeURIComponent(ll)}`, 'map-link')
    );
    wrap.append(buttons);
    const note = known(project.location_note) || 'Pin placed at approximate site location.';
    wrap.append(make('p', 'fine-print', note));
    return wrap;
  }

  function foldable(title, nodes, open = false) {
    const details = make('details', 'fold');
    if (open) details.open = true;
    details.append(make('summary', 'fold-summary', title), ...nodes);
    return details;
  }

  function makeHeroPhoto(project, url) {
    const figure = make('figure', 'hero-photo');
    const img = document.createElement('img');
    img.src = url;
    img.alt = `Photo of ${displayName(project)}`;
    img.loading = 'lazy';
    img.addEventListener('error', () => figure.remove(), { once: true });
    figure.append(img);
    if (known(project.photo_credit)) figure.append(make('figcaption', '', `Photo: ${project.photo_credit}`));
    return figure;
  }

  function openProject(project, trigger) {
    const content = make('article');
    const back = make('button', 'back-button', '←  Back to list');
    back.type = 'button';
    back.addEventListener('click', () => showList({ title: searchResults ? 'Projects near your address' : 'Development records', results: searchResults || undefined, nearest: Boolean(searchResults) }));
    content.append(back);

    const header = make('header', 'detail-header');
    const tags = make('div', 'tag-row');
    tags.append(makeType(project), makeStatus(project), ...makeFlags(project));
    header.append(tags, make('h1', 'drawer-title', displayName(project)));
    header.append(make('p', 'plain-kind', plainKind(project)));
    const official = officialName(project);
    if (official) header.append(make('p', 'fine-print', `Official name: ${official}`));
    const address = make('p', 'detail-address');
    appendEstablished(address, project.address);
    header.append(address);
    const summary = make('p', 'detail-summary');
    appendEstablished(summary, project.summary);
    header.append(summary);
    const learn = make('button', 'learn-more', 'Explore the full project  ↓');
    learn.type = 'button';
    learn.addEventListener('click', () => document.querySelector('#project-details').scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'start' }));
    header.append(learn);
    content.append(header);
    const heroUrl = heroPhotoUrl(project);
    if (heroUrl) content.append(makeHeroPhoto(project, heroUrl));

    const details = make('div');
    details.id = 'project-details';
    const plain = make('section', 'plain-language');
    plain.append(make('h2', '', 'In plain language'));
    const explanation = make('p');
    appendEstablished(explanation, project.plain_language);
    plain.append(explanation);
    details.append(plain);

    details.append(sectionTitle('Key facts'));
    const facts = make('div', 'info-pair');
    for (const [label, value] of [['Developer', project.developer], ['Size', project.size]]) {
      const box = make('div', 'info-box');
      box.append(make('h3', '', label));
      const valueNode = make('p');
      appendEstablished(valueNode, value);
      box.append(valueNode);
      facts.append(box);
    }
    details.append(facts);

    details.append(sectionTitle('See the site'));
    details.append(makeSiteViewer(project));

    if (known(project.notice_text)) {
      const quote = make('blockquote', 'notice-quote');
      quote.append(make('span', 'notice-label', 'Legal notice text'));
      appendEstablished(quote, project.notice_text);
      details.append(foldable('The original notice', [quote]));
    }

    details.append(sectionTitle('Today & proposed'));
    const compare = make('div', 'comparison-grid');
    const existing = project.existing || {};
    const proposed = project.proposed || {};
    compare.append(
      makeComparisonBox('Today', existing.use, existing.photo, 'No photo yet. Try Street View above.', 'Photo of the existing site'),
      makeComparisonBox('Proposed', proposed.use, proposed.rendering, 'Rendering not yet added', 'Rendering of the proposed project')
    );
    details.append(compare);
    if (known(project.photo_credit)) details.append(make('p', 'fine-print', `Images: ${project.photo_credit}`));

    const zoning = project.zoning || {};
    if (known(zoning.current) || known(zoning.proposed_change)) {
      const zoningGrid = make('div', 'info-pair');
      for (const [label, value] of [['Current district', zoning.current], ['Proposed change', zoning.proposed_change]]) {
        const box = make('div', 'info-box');
        box.append(make('h3', '', label));
        const valueNode = make('p');
        appendEstablished(valueNode, value);
        box.append(valueNode);
        zoningGrid.append(box);
      }
      details.append(foldable('Zoning (how the land can be used)', [zoningGrid]));
    }

    const timeline = make('ol', 'timeline');
    const dates = Array.isArray(project.dates) ? project.dates : [];
    for (const stage of dates) {
      const row = make('li');
      appendEstablished(row, stage && stage.date, 'timeline-date');
      appendEstablished(row, stage && stage.label);
      timeline.append(row);
    }
    if (!dates.length) {
      const row = make('li', 'not-established', 'Not yet established');
      timeline.append(row);
    }
    details.append(foldable('Timeline', [timeline], true));

    const documents = make('ul', 'doc-list');
    const docs = Array.isArray(project.documents) ? project.documents : [];
    if (docs.length) for (const documentItem of docs) appendDocument(documents, documentItem);
    else { const li = make('li'); appendEstablished(li, ''); documents.append(li); }
    details.append(foldable('Sources & official documents', [documents]));

    const meeting = make('div', 'meetings-box');
    meeting.append(make('p', '', known(project.meetings) || DEFAULT_MEETINGS));
    details.append(foldable('Public meetings & how to weigh in', [meeting]));
    if (known(project.last_checked)) details.append(make('p', 'fine-print', `Last checked ${project.last_checked}.`));
    content.append(details);
    openDrawer(content, trigger);
    if (map && hasCoordinates(project) && !map.getBounds().pad(-0.2).contains([project.lat, project.lng])) {
      map.flyTo([project.lat, project.lng], Math.max(map.getZoom(), 14), { duration: reducedMotion() ? 0 : 0.6 });
    }
    announce(`${displayName(project)} details opened`);
  }

  /* ---------------- Search ---------------- */

  function haversineMiles(a, b) {
    const toRad = (degrees) => degrees * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lng - a.lng);
    const value = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 3958.8 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  }

  function showSearchResults(latitude, longitude) {
    const origin = { lat: latitude, lng: longitude };
    const closest = data.filter(hasCoordinates)
      .map((project) => ({ project, distance: haversineMiles(origin, { lat: project.lat, lng: project.lng }) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5);
    searchResults = closest;
    if (youMarker) map.removeLayer(youMarker);
    youMarker = L.marker([latitude, longitude], {
      icon: L.divIcon({ className: 'you-marker-host', html: '<span class="you-marker" aria-hidden="true"></span>', iconSize: [24, 24], iconAnchor: [12, 12] }),
      keyboard: true, title: 'Your searched address'
    }).addTo(map);
    map.flyTo([latitude, longitude], Math.max(15, map.getZoom()), { duration: reducedMotion() ? 0 : 0.7 });
    showList({ title: 'Projects near your address', intro: 'The five mapped projects closest to this address, nearest first.', results: closest, nearest: true });
    announce(`Address found. ${closest.length} mapped projects nearby.`);
  }

  function resetFilters() {
    elements.area.value = 'all';
    elements.stage.value = 'all';
    for (const toggle of elements.legend.querySelectorAll('.legend-chip')) toggle.setAttribute('aria-pressed', 'true');
    enabledTypes = new Set(data.map(projectType));
    updateMarkers();
  }

  async function searchAddress(event) {
    event.preventDefault();
    const query = elements.search.value.trim();
    elements.searchMessage.textContent = '';
    hideSuggestions();
    if (!query) {
      elements.searchMessage.textContent = 'Enter an address or project name, or choose an area from the dropdown.';
      elements.search.focus();
      return;
    }
    const lower = query.toLowerCase();
    const byName = query.length >= 3 && data.find((p) => [p.name, p.plain_name].some((v) => (known(v) || '').toLowerCase().includes(lower)));
    if (byName && !/^\d+\s/.test(query)) {
      resetFilters();
      searchResults = null;
      openProject(byName, elements.search);
      if (hasCoordinates(byName)) map.flyTo([byName.lat, byName.lng], 16, { duration: reducedMotion() ? 0 : 0.7 });
      return;
    }
    const button = elements.form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Searching…';
    try {
      const params = new URLSearchParams({
        q: `${query}, Ann Arbor, MI`, format: 'jsonv2', limit: '1', countrycodes: 'us',
        viewbox: `${ANN_ARBOR_BOUNDS[0][1]},${ANN_ARBOR_BOUNDS[1][0]},${ANN_ARBOR_BOUNDS[1][1]},${ANN_ARBOR_BOUNDS[0][0]}`,
        bounded: '1'
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, { headers: { 'Accept': 'application/json' } });
      if (!response.ok) throw new Error('Address lookup unavailable');
      const results = await response.json();
      if (!Array.isArray(results) || !results.length) {
        elements.searchMessage.textContent = 'We couldn’t find that address in Ann Arbor. Check the spelling, or choose an area from the dropdown instead.';
        return;
      }
      const latitude = Number(results[0].lat);
      const longitude = Number(results[0].lon);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < 42.15 || latitude > 42.40 || longitude < -83.95 || longitude > -83.50) {
        elements.searchMessage.textContent = 'That result is outside the Ann Arbor area. Try a nearby Ann Arbor address, or choose an area from the dropdown.';
        return;
      }
      resetFilters();
      showSearchResults(latitude, longitude);
    } catch (_) {
      elements.searchMessage.textContent = 'Address search isn’t available right now. Check your connection or choose an area from the dropdown instead.';
    } finally {
      button.disabled = false;
      button.textContent = 'Search';
    }
  }

  /* ---------------- Address autocomplete ----------------
     As you type, matching projects appear instantly (from our own data) and address
     suggestions come from Photon, a free OpenStreetMap search built for type-ahead.
     (The Nominatim service used by "Search" does not allow type-ahead, so it is only
     used when someone presses Search.) */

  const suggest = { items: [], active: -1, timer: null, controller: null, token: 0 };

  function hideSuggestions() {
    window.clearTimeout(suggest.timer);
    if (suggest.controller) suggest.controller.abort();
    suggest.token += 1;
    suggest.items = [];
    suggest.active = -1;
    elements.suggestions.hidden = true;
    elements.suggestions.replaceChildren();
    elements.search.setAttribute('aria-expanded', 'false');
    elements.search.removeAttribute('aria-activedescendant');
  }

  function setActiveSuggestion(index) {
    suggest.active = index;
    [...elements.suggestions.children].forEach((node, i) => node.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) elements.search.setAttribute('aria-activedescendant', `suggestion-${index}`);
    else elements.search.removeAttribute('aria-activedescendant');
  }

  function renderSuggestions() {
    elements.suggestions.replaceChildren();
    suggest.items.forEach((item, i) => {
      const row = make('li', 'suggestion');
      row.id = `suggestion-${i}`;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      const text = make('span');
      text.append(make('span', 'suggestion-main', item.label));
      if (item.sub) text.append(make('span', 'suggestion-sub', item.sub));
      row.append(text, make('span', 'suggestion-kind', item.kind === 'project' ? 'Project' : 'Address'));
      row.addEventListener('mousedown', (event) => { event.preventDefault(); chooseSuggestion(item); });
      elements.suggestions.append(row);
    });
    elements.suggestions.hidden = suggest.items.length === 0;
    elements.search.setAttribute('aria-expanded', String(suggest.items.length > 0));
    suggest.active = -1;
    elements.search.removeAttribute('aria-activedescendant');
  }

  function projectSuggestions(query) {
    const lower = query.toLowerCase();
    return data
      .filter((p) => [p.name, p.plain_name, p.address].some((v) => (known(v) || '').toLowerCase().includes(lower)))
      .slice(0, 3)
      .map((project) => ({ kind: 'project', label: displayName(project), sub: known(project.address) || plainKind(project), project }));
  }

  async function addressSuggestions(query, signal) {
    const params = new URLSearchParams({
      q: /ann arbor/i.test(query) ? query : `${query} Ann Arbor`,
      limit: '8', lang: 'en', bbox: PHOTON_BBOX, lat: String(CENTER[0]), lon: String(CENTER[1])
    });
    const response = await fetch(`${PHOTON_URL}?${params.toString()}`, { signal });
    if (!response.ok) throw new Error('Suggestions unavailable');
    const json = await response.json();
    const seen = new Set();
    const out = [];
    for (const feature of (json.features || [])) {
      const props = feature.properties || {};
      const coords = feature.geometry && feature.geometry.coordinates;
      if (!Array.isArray(coords)) continue;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 42.15 || lat > 42.40 || lng < -83.95 || lng > -83.50) continue;
      const label = (props.housenumber && props.street) ? `${props.housenumber} ${props.street}` : (props.name || props.street || '');
      if (!label) continue;
      const sub = [props.city || props.district || props.locality, props.state].filter(Boolean).join(', ');
      const key = `${label}|${sub}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: 'address', label, sub, lat, lng });
      if (out.length >= 5) break;
    }
    return out;
  }

  function onSearchInput() {
    const query = elements.search.value.trim();
    elements.searchMessage.textContent = '';
    window.clearTimeout(suggest.timer);
    if (suggest.controller) suggest.controller.abort();
    if (query.length < 2) { hideSuggestions(); return; }
    const local = projectSuggestions(query);
    suggest.items = local;
    renderSuggestions();
    if (query.length < 3) return;
    const token = suggest.token + 1;
    suggest.token = token;
    suggest.timer = window.setTimeout(async () => {
      suggest.controller = new AbortController();
      try {
        const addresses = await addressSuggestions(query, suggest.controller.signal);
        if (token !== suggest.token) return;
        suggest.items = [...local, ...addresses];
        renderSuggestions();
      } catch (_) { /* offline or rate-limited: project matches (and the Search button) still work */ }
    }, 300);
  }

  function chooseSuggestion(item) {
    hideSuggestions();
    elements.searchMessage.textContent = '';
    elements.search.value = item.label;
    resetFilters();
    if (item.kind === 'project') {
      searchResults = null;
      openProject(item.project, elements.search);
      if (hasCoordinates(item.project)) map.flyTo([item.project.lat, item.project.lng], 16, { duration: reducedMotion() ? 0 : 0.7 });
    } else {
      showSearchResults(item.lat, item.lng);
    }
  }

  function onSearchKeydown(event) {
    const count = suggest.items.length;
    if (!count || elements.suggestions.hidden) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveSuggestion((suggest.active + 1) % count); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActiveSuggestion((suggest.active - 1 + count) % count); }
    else if (event.key === 'Enter' && suggest.active >= 0) { event.preventDefault(); chooseSuggestion(suggest.items[suggest.active]); }
    else if (event.key === 'Escape') { event.stopPropagation(); hideSuggestions(); }
  }

  /* ---------------- Text size ---------------- */

  function applyTextSize(size, silent) {
    const value = size === 'large' || size === 'xlarge' ? size : 'normal';
    if (value === 'normal') delete document.documentElement.dataset.text;
    else document.documentElement.dataset.text = value;
    for (const button of elements.textSizeButtons) button.setAttribute('aria-pressed', String(button.dataset.size === value));
    storage.set(TEXT_KEY, value);
    if (!silent) announce(`Text size ${value === 'normal' ? 'normal' : value === 'large' ? 'large' : 'extra large'}`);
    if (tour.active) window.requestAnimationFrame(placeTour);
  }

  /* ---------------- Guided tour ---------------- */

  const tour = { index: 0, active: false, layer: null, spot: null, card: null, lastFocus: null };

  function firstVisibleMarkerElement() {
    const bounds = map.getBounds();
    for (const [id, marker] of markers) {
      const project = data.find((p) => p.id === id);
      if (project && map.hasLayer(marker) && bounds.contains(marker.getLatLng())) return marker.getElement();
    }
    return null;
  }

  const TOUR_STEPS = [
    { title: 'Welcome to Groundwork', body: 'This map shows what’s being proposed or built around Ann Arbor, explained in plain language for neighbors and students. Here’s a 30-second tour.', target: null },
    { title: 'Search your address', body: 'Start typing an Ann Arbor address or a project name. Pick a suggestion to see the closest projects.', target: () => elements.form },
    { title: 'Narrow it down', body: 'Pick a neighborhood or campus area, and a stage: proposed, approved, under construction or done.', target: () => document.querySelector('.filter-group') },
    { title: 'Filter by type', body: 'Tap a type to hide or show it. Each type has its own color and shape, so you never have to rely on color alone. Not sure what a type means? Open “What do these mean?”. Colors show type, not approval.', target: () => elements.legend },
    { title: 'Tap any pin', body: 'Each pin opens a plain-language summary, key facts, a mini Google Map with Street View, a timeline and links to the official sources.', target: () => firstVisibleMarkerElement(), pad: 14 },
    { title: 'Browse everything', body: 'Prefer a list? Browse records shows every project that matches your filters.', target: () => elements.browse },
    { title: 'Switch to satellite', body: 'See the actual buildings and lots from above.', target: () => document.querySelector('.view-toggle') },
    { title: 'That’s it!', body: 'You can replay this tour any time with the “How it works” button.', target: () => elements.tourButton }
  ];

  function buildTour() {
    tour.layer = make('div', 'tour-layer');
    tour.spot = make('div', 'tour-spot');
    tour.card = make('div', 'tour-card');
    tour.card.setAttribute('role', 'dialog');
    tour.card.setAttribute('aria-modal', 'true');
    tour.card.setAttribute('aria-labelledby', 'tour-title');
    tour.layer.append(tour.spot, tour.card);
    tour.layer.addEventListener('click', (event) => { if (event.target === tour.layer) nextTourStep(); });
    document.querySelector('.map-shell').append(tour.layer);
  }

  function placeTour() {
    const step = TOUR_STEPS[tour.index];
    const target = step.target ? step.target() : null;
    const card = tour.card;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    card.style.left = card.style.top = card.style.bottom = '';
    if (!target) {
      tour.spot.classList.add('is-hidden');
      card.classList.add('is-centered');
      return;
    }
    card.classList.remove('is-centered');
    const pad = step.pad || 6;
    const rect = target.getBoundingClientRect();
    tour.spot.classList.remove('is-hidden');
    Object.assign(tour.spot.style, {
      left: `${rect.left - pad}px`, top: `${rect.top - pad}px`,
      width: `${rect.width + pad * 2}px`, height: `${rect.height + pad * 2}px`
    });
    const cardWidth = Math.min(320, vw - 24);
    const cardHeight = card.offsetHeight || 180;
    let left = rect.left + rect.width / 2 - cardWidth / 2;
    left = Math.max(12, Math.min(left, vw - cardWidth - 12));
    let top = rect.bottom + pad + 12;
    if (top + cardHeight > vh - 12) top = rect.top - pad - 12 - cardHeight;
    if (top < 12) {
      // Not enough room above or below (e.g. tall target on a phone): put the card beside or at the bottom.
      if (rect.right + cardWidth + 24 < vw) { left = rect.right + pad + 12; top = Math.max(12, Math.min(rect.top, vh - cardHeight - 12)); }
      else top = vh - cardHeight - 12;
    }
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  function renderTourStep() {
    const step = TOUR_STEPS[tour.index];
    const total = TOUR_STEPS.length;
    const card = tour.card;
    card.replaceChildren();
    card.append(make('div', 'tour-stripe'));
    card.append(make('p', 'tour-count', `Step ${tour.index + 1} of ${total}`));
    const title = make('h2', 'tour-title', step.title);
    title.id = 'tour-title';
    card.append(title, make('p', 'tour-body', step.body));
    const dots = make('div', 'tour-dots');
    for (let i = 0; i < total; i += 1) dots.append(make('span', i === tour.index ? 'is-active' : ''));
    const actions = make('div', 'tour-actions');
    const skip = make('button', 'tour-skip', tour.index === total - 1 ? '' : 'Skip tour');
    skip.type = 'button';
    skip.addEventListener('click', endTour);
    const nav = make('div', 'tour-nav');
    if (tour.index > 0) {
      const back = make('button', 'tour-back', 'Back');
      back.type = 'button';
      back.addEventListener('click', () => { tour.index -= 1; renderTourStep(); });
      nav.append(back);
    }
    const next = make('button', 'tour-next', tour.index === total - 1 ? 'Start exploring' : (tour.index === 0 ? 'Show me' : 'Next'));
    next.type = 'button';
    next.addEventListener('click', nextTourStep);
    nav.append(next);
    actions.append(skip.textContent ? skip : make('span'), nav);
    card.append(dots, actions);
    placeTour();
    window.requestAnimationFrame(placeTour);
    next.focus();
  }

  function nextTourStep() {
    if (tour.index >= TOUR_STEPS.length - 1) { endTour(); return; }
    tour.index += 1;
    renderTourStep();
  }

  function startTour() {
    if (!tour.layer) buildTour();
    if (elements.drawer.classList.contains('is-open')) closeDrawer();
    tour.lastFocus = document.activeElement;
    tour.index = 0;
    tour.active = true;
    tour.layer.classList.add('is-active');
    renderTourStep();
  }

  function endTour() {
    if (!tour.active) return;
    tour.active = false;
    tour.layer.classList.remove('is-active');
    storage.set(TOUR_KEY, '1');
    if (tour.lastFocus && typeof tour.lastFocus.focus === 'function') tour.lastFocus.focus();
  }

  function maybeStartTour() {
    if (storage.get(TOUR_KEY) || /[?&]notour\b/.test(window.location.search)) return;
    window.setTimeout(startTour, 600);
  }

  /* ---------------- Wiring ---------------- */

  function bindControls() {
    const onFilterChange = () => {
      searchResults = null;
      if (youMarker) { map.removeLayer(youMarker); youMarker = null; }
      updateMarkers();
      if (elements.drawer.classList.contains('is-open')) showList();
    };
    elements.area.addEventListener('change', () => { onFilterChange(); fitToFiltered(); });
    elements.stage.addEventListener('change', onFilterChange);
    elements.form.addEventListener('submit', searchAddress);
    elements.search.addEventListener('input', onSearchInput);
    elements.search.addEventListener('keydown', onSearchKeydown);
    elements.search.addEventListener('focusout', () => window.setTimeout(hideSuggestions, 120));
    for (const button of elements.textSizeButtons) button.addEventListener('click', () => applyTextSize(button.dataset.size));
    elements.browse.addEventListener('click', () => showList());
    elements.close.addEventListener('click', closeDrawer);
    elements.backdrop.addEventListener('click', closeDrawer);
    elements.tourButton.addEventListener('click', startTour);
    window.addEventListener('resize', () => { if (tour.active) placeTour(); });
    document.addEventListener('keydown', (event) => {
      if (tour.active) {
        if (event.key === 'Escape') endTour();
        else if (event.key === 'ArrowRight') nextTourStep();
        else if (event.key === 'ArrowLeft' && tour.index > 0) { tour.index -= 1; renderTourStep(); }
        return;
      }
      if (event.key === 'Escape' && elements.drawer.classList.contains('is-open')) closeDrawer();
    });
  }

  try {
    applyTextSize(storage.get(TEXT_KEY), true);
    initMap();
    bindControls();
    loadData();
  } catch (error) {
    elements.count.textContent = 'Map unavailable';
    elements.searchMessage.textContent = error instanceof Error ? error.message : 'The map could not be loaded. Check your connection and reload.';
    showList({ title: 'Map unavailable' });
  }
})();
