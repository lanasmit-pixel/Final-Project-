(() => {
  'use strict';

  const CENTER = [42.2808, -83.743];
  const ANN_ARBOR_BOUNDS = [[42.205, -83.83], [42.34, -83.65]];
  const TYPE_COLORS = Object.freeze({
    'Housing': '#f08a3c',
    'Mixed-use': '#8e63c9',
    'Commercial': '#ee6a7c',
    'Institutional': '#3fa0dd',
    'Open space': '#4fb87a',
    'Not yet established': '#8993a1'
  });
  const elements = {
    area: document.querySelector('#area-filter'),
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
    live: document.querySelector('#live-status')
  };
  let map;
  let data = [];
  let markers = new Map();
  let enabledTypes = new Set();
  let youMarker = null;
  let returnFocus = null;
  let searchResults = null;

  const known = (value) => typeof value === 'string' && value.trim() ? value.trim() : null;
  const hasCoordinates = (project) => Number.isFinite(project.lat) && Number.isFinite(project.lng) && project.lat >= 42.15 && project.lat <= 42.40 && project.lng >= -83.95 && project.lng <= -83.50;
  const projectType = (project) => TYPE_COLORS[known(project.type)] ? known(project.type) : 'Not yet established';
  const projectColor = (project) => TYPE_COLORS[projectType(project)];
  const statusName = (project) => known(project.status) || 'Not yet established';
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

  function initMap() {
    if (!window.L) throw new Error('The map library could not be loaded. Check your internet connection and reload.');
    map = L.map('map', { zoomControl: false, scrollWheelZoom: true, preferCanvas: true }).setView(CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      subdomains: 'abc', maxZoom: 19
    }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
  }

  function projectList() {
    if (searchResults) return searchResults.map((result) => result.project);
    const area = elements.area.value;
    return data.filter((project) => (area === 'all' || project.area === area) && enabledTypes.has(projectType(project)));
  }

  function updateCount() {
    const filtered = projectList();
    const mappedCount = filtered.filter(hasCoordinates).length;
    const suffix = mappedCount === 1 ? 'mapped site' : 'mapped sites';
    elements.count.textContent = data.length ? `${mappedCount} ${suffix} · ${filtered.length} records shown` : 'No project records loaded';
  }

  function updateMarkers() {
    if (!map) return;
    for (const [id, marker] of markers) {
      const project = data.find((item) => item.id === id);
      const areaMatches = elements.area.value === 'all' || (project && project.area === elements.area.value);
      const typeMatches = project && enabledTypes.has(projectType(project));
      if (areaMatches && typeMatches && project && hasCoordinates(project)) marker.addTo(map);
      else marker.remove();
    }
    updateCount();
  }

  function makeMarker(project) {
    const typeClass = projectType(project).toLowerCase().replace(/[^a-z]+/g, '-');
    const icon = L.divIcon({ className: `project-marker-host marker-${typeClass}`, html: '<span class="project-pin" aria-hidden="true"></span>', iconSize: [31, 39], iconAnchor: [16, 37] });
    const marker = L.marker([project.lat, project.lng], { icon, keyboard: true, title: known(project.name) || 'Development site' });
    marker.on('click', () => openProject(project, marker.getElement()));
    marker.on('keypress', (event) => { if (event.originalEvent && (event.originalEvent.key === 'Enter' || event.originalEvent.key === ' ')) openProject(project, marker.getElement()); });
    markers.set(project.id, marker);
  }

  function fillFilters() {
    const areas = [...new Set(data.map((item) => known(item.area)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    for (const area of areas) {
      const option = document.createElement('option');
      option.value = area;
      option.textContent = area;
      elements.area.append(option);
    }
    const presentTypes = [...new Set(data.map(projectType))];
    enabledTypes = new Set(presentTypes);
    for (const type of presentTypes) {
      const button = make('button', 'legend-chip');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'true');
      button.setAttribute('aria-label', `Show or hide ${type} projects`);
      const swatch = make('span', 'legend-swatch');
      swatch.style.setProperty('--swatch', TYPE_COLORS[type]);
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
  }

  function openDrawer(contentNode, trigger) {
    returnFocus = trigger || document.activeElement;
    elements.content.replaceChildren(contentNode);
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
    const status = make('span', 'status-tag' + (statusName(project) === 'Not yet established' ? ' status-unknown' : ''), statusName(project));
    return status;
  }

  function makeType(project) {
    const type = make('span', 'type-tag', projectType(project));
    type.style.setProperty('--project-color', projectColor(project));
    return type;
  }

  function makeProjectCard(project, distance) {
    const button = make('button', 'project-card');
    button.type = 'button';
    button.setAttribute('aria-label', `Open ${known(project.name) || 'development record'}${distance === undefined ? '' : `, ${distance.toFixed(1)} kilometers away`}`);
    const top = make('div', 'project-card-top');
    const text = make('div');
    text.append(make('h3', 'project-card-name', known(project.name) || 'Not yet established'));
    appendEstablished(text, project.address, 'project-card-address');
    top.append(text, makeType(project));
    button.append(top);
    if (Number.isFinite(distance)) button.append(make('div', 'project-card-address', `${distance.toFixed(1)} km from your search`));
    const summary = known(project.summary);
    if (summary) button.append(make('p', 'project-card-summary', summary));
    else button.append(make('p', 'project-card-summary not-established', 'Not yet established'));
    const tags = make('div', 'tag-row');
    tags.append(makeStatus(project));
    button.append(tags, make('span', 'view-project', 'View project details  ↗'));
    button.addEventListener('click', () => openProject(project, button));
    return button;
  }

  function showList(options = {}) {
    const content = make('div');
    const heading = make('h1', 'drawer-title', options.title || 'Development records');
    content.append(heading);
    const intro = make('p', 'drawer-intro', options.intro || 'Choose a site to compare what is known about the property today with what has been proposed. Missing details are shown plainly, not filled in by guesswork.');
    content.append(intro);
    const projects = options.results || projectList();
    if (options.nearest) {
      content.append(sectionTitle('Closest mapped projects'));
      if (!projects.length) {
        const note = make('p', 'empty-note');
        note.textContent = 'No mapped project records are close to this address yet. Project locations haven’t been established in the current sample data.';
        content.append(note);
      }
    } else {
      content.append(sectionTitle(`${projects.length} ${projects.length === 1 ? 'record' : 'records'}`));
    }
    const list = make('div', 'project-list');
    for (const entry of projects) {
      const project = options.nearest ? entry.project : entry;
      list.append(makeProjectCard(project, options.nearest ? entry.distance : undefined));
    }
    if (!projects.length && !options.nearest) {
      const note = make('p', 'empty-note');
      note.textContent = 'No records match these filters. Choose another area or turn a project type back on in the legend.';
      list.append(note);
    }
    content.append(list);
    if (!data.length) {
      const note = make('p', 'empty-note');
      note.textContent = 'Project records could not be loaded. Check that data/developments.json is present, then reload the page.';
      content.append(note);
    }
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
      image.addEventListener('error', () => {
        const fallback = make('span', '', placeholder);
        slot.replaceChildren(fallback);
      }, { once: true });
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

  function openProject(project, trigger) {
    const content = make('article');
    const back = make('button', 'back-button', '←  Back to list');
    back.type = 'button';
    back.addEventListener('click', () => showList({ title: searchResults ? 'Projects near your address' : 'Development records', results: searchResults || undefined, nearest: Boolean(searchResults) }));
    content.append(back);

    const header = make('header', 'detail-header');
    const tags = make('div', 'tag-row');
    tags.append(makeType(project), makeStatus(project));
    header.append(tags, make('h1', 'drawer-title', known(project.name) || 'Not yet established'));
    const address = make('p', 'detail-address');
    appendEstablished(address, project.address);
    header.append(address);
    const summary = make('p', 'detail-summary');
    appendEstablished(summary, project.summary);
    header.append(summary);
    const learn = make('button', 'learn-more', 'Explore the full project  ↓');
    learn.type = 'button';
    learn.addEventListener('click', () => document.querySelector('#project-details').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }));
    header.append(learn);
    content.append(header);

    const details = make('div');
    details.id = 'project-details';
    const plain = make('section', 'plain-language');
    plain.append(make('h2', '', 'In plain language'));
    const explanation = make('p');
    appendEstablished(explanation, project.plain_language);
    plain.append(explanation);
    details.append(plain);

    details.append(sectionTitle('The original notice'));
    const quote = make('blockquote', 'notice-quote');
    quote.append(make('span', 'notice-label', 'Legal notice text'));
    appendEstablished(quote, project.notice_text);
    details.append(quote);

    details.append(sectionTitle('Today & proposed'));
    const compare = make('div', 'comparison-grid');
    const existing = project.existing || {};
    const proposed = project.proposed || {};
    compare.append(
      makeComparisonBox('Today', existing.use, existing.photo, 'Photo not yet established', 'Photo of the existing site'),
      makeComparisonBox('Proposed', proposed.use, proposed.rendering, 'Rendering not yet established', 'Rendering of the proposed project')
    );
    details.append(compare);

    details.append(sectionTitle('Zoning'));
    const zoning = project.zoning || {};
    const zoningGrid = make('div', 'info-pair');
    for (const [label, value] of [['Current district', zoning.current], ['Proposed change', zoning.proposed_change]]) {
      const box = make('div', 'info-box');
      box.append(make('h3', '', label));
      const valueNode = make('p');
      appendEstablished(valueNode, value);
      box.append(valueNode);
      zoningGrid.append(box);
    }
    details.append(zoningGrid);

    details.append(sectionTitle('Timeline'));
    const timeline = make('ol', 'timeline');
    const dates = Array.isArray(project.dates) ? project.dates : [];
    for (const stage of dates) {
      const row = make('li');
      appendEstablished(row, stage && stage.date, 'timeline-date');
      appendEstablished(row, stage && stage.label);
      timeline.append(row);
    }
    if (!dates.length) {
      const row = make('li');
      row.textContent = 'Not yet established';
      row.classList.add('not-established');
      timeline.append(row);
    }
    details.append(timeline);

    details.append(sectionTitle('Official documents'));
    const documents = make('ul', 'doc-list');
    const docs = Array.isArray(project.documents) ? project.documents : [];
    if (docs.length) for (const documentItem of docs) appendDocument(documents, documentItem);
    else {
      const li = make('li');
      appendEstablished(li, '');
      documents.append(li);
    }
    details.append(documents);

    details.append(sectionTitle('Public meetings'));
    const meeting = make('div', 'meetings-box');
    const meetingText = make('p');
    appendEstablished(meetingText, project.meetings);
    meeting.append(meetingText);
    details.append(meeting);
    content.append(details);
    openDrawer(content, trigger);
    announce(`${known(project.name) || 'Project'} details opened`);
  }

  function haversineKm(a, b) {
    const toRad = (degrees) => degrees * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lng - a.lng);
    const value = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  }

  function showSearchResults(latitude, longitude) {
    const origin = { lat: latitude, lng: longitude };
    const closest = data.filter(hasCoordinates)
      .map((project) => ({ project, distance: haversineKm(origin, { lat: project.lat, lng: project.lng }) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5);
    searchResults = closest;
    if (youMarker) map.removeLayer(youMarker);
    youMarker = L.marker([latitude, longitude], {
      icon: L.divIcon({ className: 'you-marker-host', html: '<span class="you-marker" aria-hidden="true"></span>', iconSize: [24, 24], iconAnchor: [12, 12] }),
      keyboard: true, title: 'Your searched address'
    }).addTo(map);
    map.flyTo([latitude, longitude], Math.max(15, map.getZoom()), { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.7 });
    showList({ title: 'Projects near your address', intro: 'Mapped records closest to this address, ordered by distance. Only projects with verified coordinates appear in this nearby list.', results: closest, nearest: true });
    announce(`Address found. ${closest.length} mapped projects nearby.`);
  }

  async function searchAddress(event) {
    event.preventDefault();
    const query = elements.search.value.trim();
    elements.searchMessage.textContent = '';
    if (!query) {
      elements.searchMessage.textContent = 'Enter an address, or choose an area from the dropdown.';
      elements.search.focus();
      return;
    }
    const button = elements.form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Searching…';
    try {
      const params = new URLSearchParams({
        q: `${query}, Ann Arbor, MI`,
        format: 'jsonv2',
        limit: '1',
        countrycodes: 'us',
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
      elements.area.value = 'all';
      for (const toggle of elements.legend.querySelectorAll('.legend-chip')) {
        toggle.setAttribute('aria-pressed', 'true');
      }
      enabledTypes = new Set(data.map(projectType));
      updateMarkers();
      showSearchResults(latitude, longitude);
    } catch (_) {
      elements.searchMessage.textContent = 'Address search isn’t available right now. Check your connection or choose an area from the dropdown instead.';
    } finally {
      button.disabled = false;
      button.textContent = 'Search';
    }
  }

  async function loadData() {
    try {
      const response = await fetch('./data/developments.json');
      if (!response.ok) throw new Error('Project data could not be loaded');
      const loaded = await response.json();
      if (!Array.isArray(loaded)) throw new Error('Project data must be a list');
      data = loaded.filter((project) => project && typeof project === 'object' && typeof project.id === 'string');
      fillFilters();
      for (const project of data) if (hasCoordinates(project)) makeMarker(project);
      updateMarkers();
      const mapped = data.filter(hasCoordinates).length;
      elements.count.textContent = `${mapped} mapped ${mapped === 1 ? 'site' : 'sites'} · ${data.length} records shown`;
      announce(`${data.length} development records loaded. ${mapped} have mapped locations.`);
    } catch (_) {
      data = [];
      elements.count.textContent = 'Project records could not be loaded';
      showList({ title: 'Project records unavailable' });
    }
  }

  function bindControls() {
    elements.area.addEventListener('change', () => {
      searchResults = null;
      if (youMarker) { map.removeLayer(youMarker); youMarker = null; }
      updateMarkers();
      if (elements.drawer.classList.contains('is-open')) showList();
    });
    elements.form.addEventListener('submit', searchAddress);
    elements.browse.addEventListener('click', () => showList());
    elements.close.addEventListener('click', closeDrawer);
    elements.backdrop.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && elements.drawer.classList.contains('is-open')) closeDrawer(); });
  }

  try {
    initMap();
    bindControls();
    loadData();
  } catch (error) {
    elements.count.textContent = 'Map unavailable';
    elements.searchMessage.textContent = error instanceof Error ? error.message : 'The map could not be loaded. Check your connection and reload.';
    showList({ title: 'Map unavailable' });
  }
})();
