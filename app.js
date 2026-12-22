const WHATSAPP_NUMBER = "51908692392";
const PERU_CENTER = [-9.19, -75.0152];
const PERU_BOUNDS = [
  [-18.35, -81.35],
  [0.1, -68.65],
];

const elements = {
  search: document.querySelector("#agency-search"),
  list: document.querySelector("#agency-list"),
  count: document.querySelector("#result-count"),
  locationButton: document.querySelector("#find-nearby"),
  locationStatus: document.querySelector("#location-status"),
  phoneNumber: document.querySelector("#phone-number"),
  phonePrefix: document.querySelector("#phone-prefix"),
  internationalPhoneToggle: document.querySelector("#international-phone-toggle"),
  internationalPhoneFields: document.querySelector("#international-phone-fields"),
  phoneCountryCode: document.querySelector("#phone-country-code"),
  selectionSummary: document.querySelector("#selection-summary"),
  map: document.querySelector("#agency-map"),
  mapStatus: document.querySelector("#map-status"),
  finderLayout: document.querySelector(".finder-layout"),
  formSection: document.querySelector(".form-section"),
  changeAgency: document.querySelector("#change-agency"),
  changeConfirmedAgency: document.querySelector("#change-confirmed-agency"),
  confirmedAgency: document.querySelector("#confirmed-agency"),
  progress: [
    document.querySelector("#progress-search"),
    document.querySelector("#progress-review"),
    document.querySelector("#progress-details"),
    document.querySelector("#progress-message"),
  ],
  step2Title: document.querySelector("#step-2-title"),
  step2Hint: document.querySelector("#step-2-hint"),
  confirmAgency: document.querySelector("#confirm-agency"),
  formTitle: document.querySelector("#form-title"),
  form: document.querySelector("#customer-form"),
  formError: document.querySelector("#form-error"),
  confirmationModal: document.querySelector("#confirmation-modal"),
  confirmationDetails: document.querySelector("#confirmation-details"),
  confirmationMapsLink: document.querySelector("#confirmation-maps-link"),
  whatsappConfirmLink: document.querySelector("#whatsapp-confirm-link"),
  submitButton: document.querySelector(".submit-button"),
  closeConfirmation: document.querySelector("#close-confirmation"),
  backToForm: document.querySelector("#back-to-form"),
};

let agencies = [];
let selectedAgencyId = null;
let confirmedAgencyId = null;
let currentLocation = null;
let map;
let userLocationMarker = null;
let markerByAgencyId = new Map();
let visibleMarkerIds = new Set();

document.querySelector("#year").textContent = new Date().getFullYear();
elements.search.addEventListener("input", renderAgencyList);
elements.locationButton.addEventListener("click", findNearbyAgencies);
elements.internationalPhoneToggle.addEventListener("click", toggleInternationalPhone);
elements.form.addEventListener("submit", handleFormSubmit);
elements.closeConfirmation.addEventListener("click", closeConfirmationModal);
elements.backToForm.addEventListener("click", closeConfirmationModal);
elements.confirmAgency.addEventListener("click", confirmAgency);
elements.changeAgency.addEventListener("click", changeAgency);
elements.changeConfirmedAgency.addEventListener("click", changeAgency);
elements.confirmationModal.addEventListener("click", (event) => {
  if (event.target === elements.confirmationModal) closeConfirmationModal();
});

initialize();

async function initialize() {
  let payload;
  try {
    const response = await fetch("./data/agencies.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`No se pudo cargar el catálogo (${response.status}).`);
    }

    payload = await response.json();
    agencies = Array.isArray(payload.agencies) ? payload.agencies : [];
  } catch (error) {
    elements.count.textContent = "Sin catálogo";
    elements.list.innerHTML = "";
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "No se pudo cargar el catálogo. Intenta actualizar la página.";
    elements.list.append(message);
    elements.locationButton.disabled = true;
    showError(error.message);
    return;
  }

  renderAgencyList();
  try {
    initializeMap();
  } catch {
    const mapContainer = elements.map;
    mapContainer.replaceChildren();
    mapContainer.classList.add("map-unavailable");
    mapContainer.textContent =
      "El mapa no está disponible. Revisa la sede y su dirección en el resumen de abajo.";
    elements.mapStatus.textContent =
      "Sin mapa disponible. Comprueba la dirección escrita para confirmar la sede.";
    elements.locationStatus.textContent =
      "El mapa no está disponible. Puedes buscar una sede en la lista y confirmarla desde el resumen.";
  }
}

function initializeMap() {
  if (!window.L) {
    throw new Error("No se pudo cargar el mapa. Revisa tu conexión e intenta actualizar.");
  }

  const agencyIcon = createAgencyMarkerIcon(false);
  map = L.map("agency-map", {
    scrollWheelZoom: false,
    minZoom: 4,
    maxZoom: 18,
  }).setView(PERU_CENTER, 5);

  const tileLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  tileLayer.on?.("tileerror", () => {
    elements.mapStatus.textContent =
      "No se pudo cargar el mapa completo. Revisa la dirección escrita antes de confirmar.";
  });
  tileLayer.addTo(map);

  map.fitBounds(PERU_BOUNDS, { padding: [20, 20] });

  const mappedAgencies = agencies.filter(hasVerifiedCoordinates);

  for (const agency of mappedAgencies) {
    const marker = L.marker([agency.latitude, agency.longitude], { icon: agencyIcon });
    marker.bindPopup(createPopupContent(agency));
    marker.on("click", () => selectAgency(agency.id, "map"));
    markerByAgencyId.set(agency.id, marker);
  }

  map.on("zoomend moveend", updateVisibleMarkers);
  updateVisibleMarkers();
  window.setTimeout(() => map.invalidateSize(), 0);
}

function createAgencyMarkerIcon(selected) {
  return L.divIcon({
    className: selected ? "agency-map-marker is-selected" : "agency-map-marker",
    html:
      '<svg viewBox="0 0 32 42" aria-hidden="true" focusable="false">' +
      '<path d="M16 40S2 22 2 16a14 14 0 1 1 28 0c0 6-14 24-14 24Z" />' +
      '<circle cx="16" cy="16" r="5.5" />' +
      "</svg>",
    iconSize: [32, 42],
    iconAnchor: [16, 41],
    popupAnchor: [0, -36],
  });
}

function updateVisibleMarkers() {
  if (!map) return;

  const detailedView = map.getZoom() >= 9;
  const bounds = detailedView ? map.getBounds() : null;
  for (const [agencyId, marker] of markerByAgencyId) {
    const visible = detailedView && bounds.contains(marker.getLatLng());
    const alreadyVisible = visibleMarkerIds.has(agencyId);
    if (visible && !alreadyVisible) {
      marker.addTo(map);
      visibleMarkerIds.add(agencyId);
    } else if (!visible && alreadyVisible) {
      marker.remove();
      visibleMarkerIds.delete(agencyId);
    }
  }

  if (!selectedAgencyId) {
    elements.mapStatus.textContent = detailedView
      ? "Sedes cercanas visibles. Elige una para revisar su dirección."
      : "Acerca el mapa para ver sedes. También puedes buscarlas por nombre o dirección.";
  }
}

function createPopupContent(agency) {
  const wrapper = document.createElement("div");
  const title = document.createElement("strong");
  const address = document.createElement("p");
  const actions = document.createElement("div");
  const selectButton = document.createElement("button");

  title.textContent = agency.name;
  address.textContent = agency.address || "Dirección no disponible";
  selectButton.type = "button";
   selectButton.textContent = "Revisar esta sede";
  selectButton.className = "popup-select";
  selectButton.addEventListener("click", () => {
    selectAgency(agency.id, "popup");
    scrollToStep(elements.step2Title);
  });

  actions.className = "popup-actions";
  actions.append(selectButton);
  if (hasVerifiedCoordinates(agency)) {
    actions.append(createGoogleMapsLink(agency, "Ver en Google Maps"));
  }
  wrapper.append(title, address, actions);
  return wrapper;
}

function renderAgencyList() {
  const query = normalize(elements.search.value);
  const filtered = agencies
    .filter((agency) => normalize(searchableText(agency)).includes(query))
    .map((agency) => ({
      agency,
      distance:
        currentLocation && hasVerifiedCoordinates(agency)
          ? distanceKm(
              currentLocation.latitude,
              currentLocation.longitude,
              agency.latitude,
              agency.longitude,
            )
          : null,
    }))
    .sort((left, right) => {
      if (left.distance !== null && right.distance !== null) {
        return left.distance - right.distance;
      }
      if (left.distance !== null) return -1;
      if (right.distance !== null) return 1;
      return left.agency.name.localeCompare(right.agency.name, "es");
    });

  elements.list.replaceChildren();
  elements.count.textContent = `${filtered.length} ${filtered.length === 1 ? "sede" : "sedes"}`;

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No encontramos sedes con esa búsqueda.";
    elements.list.append(empty);
    return;
  }

  for (const result of filtered) {
    const { agency, distance } = result;
    const card = document.createElement("article");
    const selectButton = document.createElement("button");
    const top = document.createElement("span");
    const name = document.createElement("strong");
    const distanceLabel = document.createElement("span");
    const address = document.createElement("p");
    const location = document.createElement("p");
    const status = document.createElement("span");

    card.className = "agency-card";
    card.classList.toggle("is-selected", agency.id === selectedAgencyId);
    selectButton.type = "button";
    selectButton.className = "agency-card-select";
    selectButton.setAttribute("aria-pressed", String(agency.id === selectedAgencyId));
    selectButton.setAttribute(
      "aria-label",
      `Elegir ${agency.name}${agency.address ? `, ${agency.address}` : ""}`,
    );
    selectButton.addEventListener("click", () => selectAgency(agency.id, "list"));

    top.className = "agency-card-top";
    name.textContent = agency.name;
    distanceLabel.className = "agency-distance";
    distanceLabel.textContent = distance === null ? "" : `${distance.toFixed(1)} km`;
    top.append(name, distanceLabel);

    address.textContent = agency.address || "Dirección pendiente de confirmar";
    const adminParts = [
      agency.district,
      agency.province,
      agency.department,
      agency.serviceSize,
    ].filter(Boolean);
    location.textContent = adminParts.join(", ");

    status.className = "coordinate-tag";
    if (hasVerifiedCoordinates(agency)) {
      status.textContent = "● Ubicación verificada";
    } else {
      status.classList.add("is-pending");
      status.textContent = "◷ Sin coordenadas verificadas";
    }

    selectButton.append(top, address, location, status);
    card.append(selectButton);
    if (hasVerifiedCoordinates(agency)) {
      const mapsLink = createGoogleMapsLink(agency, "Ver en Google Maps");
      mapsLink.classList.add("card-maps-link");
      card.append(mapsLink);
    }
    elements.list.append(card);
  }
}

function createGoogleMapsLink(agency, label) {
  const link = document.createElement("a");
  const query = `${agency.latitude},${agency.longitude}`;
  link.className = "google-maps-link";
  link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = label;
  link.setAttribute("aria-label", `${label}: ${agency.name}`);
  return link;
}

function focusStep(target) {
  target.focus({ preventScroll: true });
}

function scrollToStep(target) {
  target.setAttribute("tabindex", "-1");
  target.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    block: "start",
  });
  focusStep(target);
}

function setProgress(step) {
  elements.progress.forEach((item, index) => {
    if (index === step) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
}

function changeAgency() {
  const previousMarker = markerByAgencyId.get(selectedAgencyId);
  if (previousMarker) {
    previousMarker.closePopup();
    previousMarker.setIcon(createAgencyMarkerIcon(false));
  }
  selectedAgencyId = null;
  confirmedAgencyId = null;
  elements.confirmAgency.disabled = true;
  elements.changeAgency.hidden = true;
  elements.formSection.hidden = true;
  elements.finderLayout.classList.remove("is-reviewing");
  elements.finderLayout.classList.remove("is-confirmed");
  elements.selectionSummary.classList.remove("has-selection");
  elements.map.parentElement.classList.remove("has-unverified-selection");
  elements.mapStatus.textContent =
    "Acerca el mapa para ver sedes. También puedes buscarlas por nombre o dirección.";
  elements.step2Title.textContent = "Encuentra y revisa una sede";
  elements.step2Hint.textContent =
    "Busca una agencia o acerca el mapa para ver ubicaciones cercanas.";
  elements.selectionSummary.textContent = "Selecciona una sede de la lista o del mapa para revisar su dirección.";
  elements.formError.hidden = true;
  setProgress(0);
  renderAgencyList();
  scrollToStep(elements.search);
}

function selectAgency(agencyId, source) {
  const agency = agencies.find((item) => item.id === agencyId);
  if (!agency) return;

  const previousMarker = markerByAgencyId.get(selectedAgencyId);
  if (previousMarker && selectedAgencyId !== agency.id) {
    previousMarker.closePopup();
    previousMarker.setIcon(createAgencyMarkerIcon(false));
  }
  if (selectedAgencyId !== agency.id) confirmedAgencyId = null;
  selectedAgencyId = agency.id;
  elements.confirmAgency.disabled = false;
  elements.changeAgency.hidden = false;
  elements.finderLayout.classList.add("is-reviewing");
  elements.finderLayout.classList.remove("is-confirmed");
  if (map) window.setTimeout(() => map.invalidateSize(), 0);
  elements.formSection.hidden = true;
  setProgress(1);
  renderAgencyList();
  elements.selectionSummary.replaceChildren();
  elements.selectionSummary.classList.add("has-selection");

  const icon = document.createElement("span");
  const details = document.createElement("span");
  icon.className = "selection-pin";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "⌖";

  const coordinatesNote = hasVerifiedCoordinates(agency)
    ? "Coordenadas verificadas"
    : "Ubicación pendiente de verificación";
  elements.mapStatus.textContent = hasVerifiedCoordinates(agency)
    ? "Comprueba también el nombre y la dirección escritos antes de confirmar."
    : "Esta sede no tiene ubicación verificada en el mapa. Confirma usando la dirección escrita.";
  elements.map.parentElement.classList.toggle(
    "has-unverified-selection",
    !hasVerifiedCoordinates(agency),
  );
  elements.step2Title.textContent = "¿Es esta la sede correcta?";
  elements.step2Hint.textContent = "Comprueba el nombre y la dirección antes de confirmar.";
  details.textContent =
    `Por confirmar: ${agency.name} — ${agency.address || "dirección pendiente"} · ${coordinatesNote}`;
  elements.selectionSummary.append(icon, details);
  elements.formError.hidden = true;
  if (elements.confirmationModal.open) closeConfirmationModal();

  const marker = markerByAgencyId.get(agency.id);
  if (marker && map) {
    marker.setIcon(createAgencyMarkerIcon(true));
    map.invalidateSize({ pan: false });
    const reviewZoom = source === "list" ? 13 : Math.max(map.getZoom(), 13);
    map.setView(marker.getLatLng(), reviewZoom, { animate: false });
    updateVisibleMarkers();
    marker.openPopup();
  }
  if (source === "list") scrollToStep(elements.step2Title);
}

function confirmAgency() {
  if (!selectedAgencyId) return;
  confirmedAgencyId = selectedAgencyId;
  const agency = agencies.find((item) => item.id === selectedAgencyId);
  elements.confirmedAgency.textContent =
    `Sede confirmada: ${agency.name} — ${agency.address || "dirección pendiente"}`;
  elements.formSection.hidden = false;
  elements.finderLayout.classList.add("is-confirmed");
  setProgress(2);
  elements.formError.hidden = true;
  scrollToStep(elements.formTitle);
}

function findNearbyAgencies() {
  if (!window.isSecureContext) {
    elements.locationStatus.textContent =
      "Para usar tu ubicación, abre la página mediante HTTPS. Mientras tanto, busca y elige la sede manualmente.";
    return;
  }

  if (!navigator.geolocation) {
    elements.locationStatus.textContent =
      "Este navegador no permite obtener ubicación. Busca la sede por nombre o ciudad.";
    return;
  }

  elements.locationButton.disabled = true;
  elements.locationStatus.textContent = "Buscando tu ubicación…";

  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      currentLocation = {
        latitude: coords.latitude,
        longitude: coords.longitude,
      };
      renderAgencyList();

      if (agencies.some(hasVerifiedCoordinates)) {
        elements.locationStatus.textContent =
          "Resultados ordenados por distancia aproximada en línea recta. Elige una sede.";
        if (map && window.L) {
          map.setView([coords.latitude, coords.longitude], 10);
          updateVisibleMarkers();
          if (userLocationMarker) {
            userLocationMarker.remove();
          }
          userLocationMarker = L.circleMarker([coords.latitude, coords.longitude], {
            radius: 7,
            color: "#ffffff",
            weight: 3,
            fillColor: "#794900",
            fillOpacity: 1,
          })
            .addTo(map)
            .bindPopup("Tu ubicación actual");
        }
      } else {
        elements.locationStatus.textContent =
          "No hay sedes con coordenadas verificadas. Puedes buscar y elegir una sede manualmente.";
      }

      elements.locationButton.disabled = false;
    },
    (error) => {
      currentLocation = null;
      renderAgencyList();
      elements.locationButton.disabled = false;
      elements.locationStatus.textContent = geolocationErrorMessage(error);
    },
    {
      enableHighAccuracy: false,
      maximumAge: 60_000,
      timeout: 12_000,
    },
  );
}

function geolocationErrorMessage(error) {
  if (error.code === error.PERMISSION_DENIED) {
    return "No compartiste tu ubicación. Busca la sede manualmente por nombre o ciudad.";
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return "No pudimos obtener tu ubicación. Puedes buscar la sede manualmente.";
  }
  return "La búsqueda de ubicación tardó demasiado. Intenta de nuevo o busca manualmente.";
}

function handleFormSubmit(event) {
  event.preventDefault();
  elements.formError.hidden = true;
  clearFieldErrors();

  const formData = new FormData(elements.form);
  const fullName = String(formData.get("fullName") || "").trim();
  const dni = String(formData.get("dni") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const phoneCountryCode = String(formData.get("phoneCountryCode") || "").trim();
  const consent = formData.get("privacyConsent") === "on";
  const agency = agencies.find((item) => item.id === selectedAgencyId);
  let valid = true;

  if (fullName.length < 2) {
    setFieldError("fullName", "Ingresa tu nombre completo.");
    valid = false;
  }
  if (!/^\d{8}$/.test(dni)) {
    setFieldError("dni", "Ingresa los 8 dígitos de tu DNI.");
    valid = false;
  }
  const phoneDigits = phone.replace(/\D/g, "");
  let formattedPhone;
  if (elements.phoneCountryCode.disabled) {
    if (!/^[\d\s().-]+$/.test(phone) || !/^9\d{8}$/.test(phoneDigits)) {
      setFieldError("phone", "Ingresa un celular peruano de 9 dígitos.");
      valid = false;
    } else {
      formattedPhone = `+51 ${phoneDigits}`;
    }
  } else {
    const countryCodeDigits = phoneCountryCode.replace(/\D/g, "");
    if (!/^\+\d{1,3}$/.test(phoneCountryCode) ||
        phoneCountryCode !== `+${countryCodeDigits}` ||
        !/^[\d\s().-]+$/.test(phone) ||
        phoneDigits.length < 6 ||
        phoneDigits.length + countryCodeDigits.length > 15) {
      setFieldError("phone", "Ingresa un código de país válido y revisa el número.");
      valid = false;
    } else {
      formattedPhone = `${phoneCountryCode} ${phoneDigits}`;
    }
  }
  if (!consent) {
    setFieldError("privacyConsent", "Necesitamos tu confirmación para abrir WhatsApp con estos datos.");
    valid = false;
  }
  if (!agency) {
    elements.formError.textContent = "Selecciona una agencia antes de continuar.";
    elements.formError.hidden = false;
    valid = false;
  } else if (confirmedAgencyId !== agency.id) {
    elements.formError.textContent = "Confirma la sede seleccionada antes de continuar.";
    elements.formError.hidden = false;
    valid = false;
  }
  if (!valid) return;

  const message = [
    seasonalGreeting(),
    "",
    `👤 Nombre completo: ${fullName}`,
    `🪪 DNI: ${dni}`,
    `📞 Teléfono: ${formattedPhone}`,
    `📍 Agencia Shalom: ${agency.name}`,
    `🏠 Dirección: ${agency.address || "Por confirmar"}`,
    `🗺️ Ubicación: ${[agency.district, agency.province, agency.department].filter(Boolean).join(", ") || "Por confirmar"}`,
    hasVerifiedCoordinates(agency) ? `🔗 Google Maps: ${googleMapsUrl(agency)}` : null,
    agency.coordinateStatus === "pending"
      ? "Nota: dirección seleccionada; coordenadas pendientes de verificación."
      : null,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const summaryRows = [
    ["Nombre", fullName],
    ["DNI", dni],
    ["Teléfono", formattedPhone],
    ["Agencia", agency.name],
    ["Dirección", agency.address || "Por confirmar"],
    [
      "Ubicación",
      [agency.district, agency.province, agency.department].filter(Boolean).join(", ") ||
        "Por confirmar",
    ],
  ];
  elements.confirmationDetails.replaceChildren();
  for (const [label, value] of summaryRows) {
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = value;
    elements.confirmationDetails.append(term, detail);
  }

  elements.confirmationMapsLink.hidden = !hasVerifiedCoordinates(agency);
  if (hasVerifiedCoordinates(agency)) {
    elements.confirmationMapsLink.href = googleMapsUrl(agency);
    elements.confirmationMapsLink.setAttribute(
      "aria-label",
      `Ver ubicación de ${agency.name} en Google Maps`,
    );
  } else {
    elements.confirmationMapsLink.removeAttribute("href");
  }
  elements.whatsappConfirmLink.href =
    `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  setProgress(3);
  elements.confirmationModal.showModal();
}

function closeConfirmationModal() {
  if (elements.confirmationModal.open) elements.confirmationModal.close();
  setProgress(2);
  elements.submitButton.focus();
}

function googleMapsUrl(agency) {
  const query = `${agency.latitude},${agency.longitude}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function seasonalGreeting(now = new Date()) {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const month = Number(dateParts.find((part) => part.type === "month")?.value);
  const day = Number(dateParts.find((part) => part.type === "day")?.value);

  if (month === 12 && day >= 20 && day <= 25) {
    return "🎄 ¡Felices fiestas! Quiero coordinar un envío con Shalom.";
  }
  if ((month === 12 && day >= 30) || (month === 1 && day <= 1)) {
    return "🎆 ¡Feliz Año Nuevo! Quiero coordinar un envío con Shalom.";
  }
  if (month === 7 && day >= 27 && day <= 29) {
    return "🇵🇪 ¡Felices Fiestas Patrias! Quiero coordinar un envío con Shalom.";
  }
  return "👋 Hola, quiero coordinar un envío con Shalom.";
}

function toggleInternationalPhone() {
  const international = elements.phoneCountryCode.disabled;
  elements.phoneCountryCode.disabled = !international;
  elements.phoneCountryCode.required = international;
  elements.internationalPhoneFields.hidden = !international;
  elements.phonePrefix.hidden = international;
  elements.internationalPhoneToggle.setAttribute("aria-expanded", String(international));
  elements.internationalPhoneToggle.textContent = international
    ? "Usar un número peruano (+51)"
    : "¿Tienes un número de otro país?";
  elements.phoneNumber.placeholder = international ? "Número sin código de país" : "9XX XXX XXX";
  elements.phoneNumber.inputMode = international ? "tel" : "numeric";
  elements.phoneNumber.maxLength = 20;
  elements.phoneNumber.value = "";
  elements.phoneCountryCode.value = "";
  setFieldError("phone", "");
}

function clearFieldErrors() {
  document.querySelectorAll("[data-error-for]").forEach((node) => {
    node.textContent = "";
  });
}

function setFieldError(fieldName, message) {
  const target = document.querySelector(`[data-error-for="${fieldName}"]`);
  if (target) target.textContent = message;
}

function showError(message) {
  elements.formError.textContent = message;
  elements.formError.hidden = false;
}

function hasVerifiedCoordinates(agency) {
  return (
    agency.coordinateStatus === "verified" &&
    Number.isFinite(agency.latitude) &&
    Number.isFinite(agency.longitude)
  );
}

function searchableText(agency) {
  return [
    agency.name,
    agency.department,
    agency.province,
    agency.district,
    agency.address,
    agency.reference,
  ]
    .filter(Boolean)
    .join(" ");
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim();
}

function distanceKm(latA, lonA, latB, lonB) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371.0088;
  const deltaLat = radians(latB - latA);
  const deltaLon = radians(lonB - lonA);
  const value =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(radians(latA)) *
      Math.cos(radians(latB)) *
      Math.sin(deltaLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}
