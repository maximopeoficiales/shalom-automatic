const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const script = readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const agencies = [
  {
    id: "first",
    name: "First Branch",
    address: "First Street",
    coordinateStatus: "verified",
    latitude: -12,
    longitude: -77,
  },
  {
    id: "second",
    name: "Second Branch",
    address: "Second Street",
    coordinateStatus: "verified",
    latitude: -13,
    longitude: -72,
  },
];

function node() {
  return {
    children: [],
    classList: { add() {}, remove() {}, toggle() {} },
    attributes: {},
    disabled: false,
    hidden: false,
    value: "",
    textContent: "",
    listeners: {},
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    click() { this.listeners.click?.({ target: this }); },
    focus(options) { this.focusOptions = options; this.focusCount = (this.focusCount || 0) + 1; },
    scrollIntoView(options) { this.scrollOptions = options; this.scrollCount = (this.scrollCount || 0) + 1; },
  };
}

async function setup({ mapAvailable = true, reducedMotion = false, agencyCatalog = agencies } = {}) {
  const elements = new Map();
  const get = (selector) => {
    if (!elements.has(selector)) elements.set(selector, node());
    return elements.get(selector);
  };
  const map = {
    views: [],
    zoom: 5,
    center: null,
    invalidations: 0,
    listeners: {},
    setView(...args) {
      this.views.push(args);
      this.center = args[0];
      this.zoom = args[1] || this.zoom;
      return this;
    },
    fitBounds() { return this; },
    invalidateSize() { this.invalidations += 1; },
    getZoom() { return this.zoom; },
    getBounds() { return { contains() { return true; } }; },
    on(event, listener) { this.listeners[event] = listener; },
  };
  const markers = [];
  const userMarkers = [];
  let tileError;
  const leaflet = {
    map: () => map,
    divIcon: (options) => options,
    tileLayer: () => ({
      addTo: () => {},
      on(event, listener) { if (event === "tileerror") tileError = listener; },
    }),
    marker: ([lat, lon], options) => {
      const marker = {
        point: [lat, lon],
        icon: options?.icon,
        listeners: {},
        addTo() { if (!markers.includes(this)) markers.push(this); return this; },
        remove() {
          const index = markers.indexOf(this);
          if (index >= 0) markers.splice(index, 1);
        },
        bindPopup(content) { this.popup = content; return this; },
        on(event, listener) { this.listeners[event] = listener; },
        getLatLng() { return this.point; },
        openPopup() { this.openCount = (this.openCount || 0) + 1; },
        closePopup() { this.closeCount = (this.closeCount || 0) + 1; },
        setIcon(icon) { this.icon = icon; return this; },
      };
      return marker;
    },
    circleMarker: () => ({
      addTo() { userMarkers.push(this); return this; },
      bindPopup() { return this; },
      remove() {},
    }),
  };
  const document = {
    querySelector: get,
    querySelectorAll: () => [],
    createElement: node,
  };
  get("#confirm-agency").disabled = true;
  get("#phone-country-code").disabled = true;
  get("#agency-map").parentElement = get(".map-panel");
  let locationSuccess;
  const context = {
    document,
    window: {
      L: mapAvailable ? leaflet : undefined,
      isSecureContext: true,
      matchMedia: () => ({ matches: reducedMotion }),
      setTimeout() {},
    },
    L: mapAvailable ? leaflet : undefined,
    navigator: {
      geolocation: {
        getCurrentPosition(success) { locationSuccess = success; },
      },
    },
    fetch: async () => ({ ok: true, json: async () => ({ agencies: agencyCatalog }) }),
    FormData: class {
      constructor() {}
      get(key) {
        return {
          fullName: "Test User",
          dni: "12345678",
          phone: "912345678",
          privacyConsent: "on",
        }[key];
      }
    },
    Map,
    Date,
    Intl,
    console,
  };
  vm.runInNewContext(script, context);
  await new Promise((resolve) => setImmediate(resolve));
  return {
    get,
    map,
    markers,
    userMarkers,
    geolocate: (coords) => locationSuccess({ coords }),
    failMapTile: () => tileError?.(),
    zoomMap: () => {
      map.zoom = 10;
      map.listeners["zoomend moveend"]?.();
    },
  };
}

test("list choice announces selection and advances only to map", async () => {
  const { get, map, markers } = await setup({ reducedMotion: true });
  get("#agency-list").children[0].children[0].click();

  assert.match(get("#selection-summary").children[1].textContent, /First Branch/);
  assert.equal(get("#confirm-agency").disabled, false);
  assert.equal(get("#step-2-title").scrollCount, 1);
  assert.equal(get("#form-title").scrollCount || 0, 0);
  assert.equal(get("#step-2-title").scrollOptions.behavior, "instant");
  assert.equal(get("#step-2-title").focusOptions.preventScroll, true);
  assert.equal(map.views.length, 2);
  assert.equal(markers[0].openCount, 1);
  assert.match(markers[0].icon.className, /is-selected/);
  assert.equal(get(".form-section").hidden, true);
  assert.equal(get("#progress-review").attributes["aria-current"], "step");
});

test("map avoids a country-wide marker pile until zoomed into a local area", async () => {
  const { markers, zoomMap } = await setup();
  assert.equal(markers.length, 0);
  zoomMap();
  assert.equal(markers.length, agencies.length);
});

test("marker and popup selection require explicit confirmation before details", async () => {
  const { get, map, markers, zoomMap } = await setup();
  zoomMap();
  const initialViews = map.views.length;
  markers[0].listeners.click();
  assert.equal(map.views.length, initialViews + 1);
  assert.deepEqual(map.center, markers[0].getLatLng());
  assert.equal(get("#step-2-title").scrollCount || 0, 0);
  assert.equal(get("#form-title").scrollCount || 0, 0);

  markers[1].popup.children[2].children[0].click();
  assert.equal(map.views.length, initialViews + 2);
  assert.deepEqual(map.center, markers[1].getLatLng());
  assert.match(get("#selection-summary").children[1].textContent, /Second Branch/);
  assert.equal(get("#form-title").scrollCount || 0, 0);
  assert.equal(get(".form-section").hidden, true);
  get("#confirm-agency").click();
  assert.equal(get("#form-title").scrollCount, 1);
  assert.equal(get("#form-title").focusOptions.preventScroll, true);
  assert.equal(get(".form-section").hidden, false);
});

test("geolocation ranks without selecting, even when map unavailable", async () => {
  const { get, geolocate } = await setup({ mapAvailable: false });
  get("#find-nearby").click();
  geolocate({ latitude: -13, longitude: -72 });
  assert.match(get("#agency-list").children[0].children[0].attributes["aria-label"], /Second Branch/);
  assert.equal(get("#confirm-agency").disabled, true);
  assert.equal(get("#selection-summary").children.length, 0);
  assert.equal(get("#step-2-title").scrollCount || 0, 0);
});

test("geolocation adds user marker without choosing agency", async () => {
  const { get, userMarkers, geolocate } = await setup();
  get("#find-nearby").click();
  geolocate({ latitude: -13, longitude: -72 });
  assert.equal(userMarkers.length, 1);
  assert.equal(get("#confirm-agency").disabled, true);
  assert.match(get("#agency-list").children[0].children[0].attributes["aria-label"], /Second Branch/);
});

test("confirmation required for submit, switching branch invalidates confirmation", async () => {
  const { get, markers, zoomMap } = await setup();
  zoomMap();
  const form = get("#customer-form");
  const modal = get("#confirmation-modal");
  modal.showModal = () => { modal.open = true; };
  markers[0].listeners.click();
  form.listeners.submit({ preventDefault() {} });
  assert.equal(modal.open, undefined);
  assert.match(get("#form-error").textContent, /Confirma la sede seleccionada/);
  assert.equal(get("#form-title").scrollCount || 0, 0);

  get("#confirm-agency").click();
  assert.equal(get("#form-title").scrollCount, 1);
  assert.match(get("#confirmed-agency").textContent, /First Branch/);
  markers[1].listeners.click();
  assert.equal(get(".form-section").hidden, true);
  form.listeners.submit({ preventDefault() {} });
  assert.equal(modal.open, undefined);
  get("#confirm-agency").click();
  form.listeners.submit({ preventDefault() {} });
  assert.equal(modal.open, true);
  assert.equal(get("#progress-message").attributes["aria-current"], "step");
});

test("map fallback still allows confirmation from the text summary", async () => {
  const { get } = await setup({ mapAvailable: false });
  const form = get("#customer-form");
  const modal = get("#confirmation-modal");
  modal.showModal = () => { modal.open = true; };

  assert.match(get("#agency-map").textContent, /resumen de abajo/);
  assert.match(get("#map-status").textContent, /Sin mapa disponible/);
  get("#agency-list").children[0].children[0].click();
  assert.match(get("#selection-summary").children[1].textContent, /First Branch/);
  assert.equal(get("#confirm-agency").disabled, false);

  get("#confirm-agency").click();
  form.listeners.submit({ preventDefault() {} });
  assert.equal(modal.open, true);
});

test("map tile failure tells buyers to rely on the written address", async () => {
  const { get, failMapTile } = await setup();
  failMapTile();
  assert.match(get("#map-status").textContent, /No se pudo cargar el mapa completo/);
  assert.match(get("#map-status").textContent, /dirección escrita/);
});

test("agency without verified coordinates replaces the map with an address fallback", async () => {
  const pendingAgency = {
    ...agencies[0],
    coordinateStatus: "pending",
    latitude: null,
    longitude: null,
  };
  const { get } = await setup({ agencyCatalog: [pendingAgency] });
  get("#agency-list").children[0].children[0].click();
  assert.match(get("#map-status").textContent, /no tiene ubicación verificada/);
  assert.match(get("#selection-summary").children[1].textContent, /Ubicación pendiente/);
});

test("change agency reopens search and invalidates the prior confirmation", async () => {
  const { get, markers } = await setup();
  get("#agency-list").children[0].children[0].click();
  assert.match(markers[0].icon.className, /is-selected/);
  get("#confirm-agency").click();
  get("#change-confirmed-agency").click();
  assert.doesNotMatch(markers[0].icon.className, /is-selected/);
  assert.equal(get("#confirm-agency").disabled, true);
  assert.equal(get(".form-section").hidden, true);
  assert.equal(get("#progress-search").attributes["aria-current"], "step");
  assert.equal(get("#agency-search").scrollCount, 1);
  get("#customer-form").listeners.submit({ preventDefault() {} });
  assert.match(get("#form-error").textContent, /Selecciona una agencia/);
});

test("new agency selection recenters map after changing from a moved view", async () => {
  const { get, map, markers } = await setup();
  map.center = [-16.4, -71.5];
  map.zoom = 18;

  get("#change-agency").click();
  get("#agency-list").children[1].children[0].click();

  assert.deepEqual(map.center, markers[1].getLatLng());
  assert.equal(map.zoom, 13);
  assert.ok(map.invalidations > 0);
});
