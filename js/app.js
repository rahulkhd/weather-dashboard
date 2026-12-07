// Weather data from Open-Meteo (https://open-meteo.com) - free, no API key needed.
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const REFRESH_MS = 15 * 60 * 1000; // Open-Meteo updates current conditions every 15 minutes
const STORAGE_KEY = "weather-dashboard-location";

// WMO weather codes -> description + icon
const WEATHER_CODES = {
  0: ["Clear sky", "☀️"],
  1: ["Mainly clear", "🌤️"],
  2: ["Partly cloudy", "⛅"],
  3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"],
  48: ["Rime fog", "🌫️"],
  51: ["Light drizzle", "🌦️"],
  53: ["Drizzle", "🌦️"],
  55: ["Dense drizzle", "🌧️"],
  56: ["Freezing drizzle", "🌧️"],
  57: ["Freezing drizzle", "🌧️"],
  61: ["Light rain", "🌦️"],
  63: ["Rain", "🌧️"],
  65: ["Heavy rain", "🌧️"],
  66: ["Freezing rain", "🌧️"],
  67: ["Freezing rain", "🌧️"],
  71: ["Light snow", "🌨️"],
  73: ["Snow", "🌨️"],
  75: ["Heavy snow", "❄️"],
  77: ["Snow grains", "🌨️"],
  80: ["Light showers", "🌦️"],
  81: ["Showers", "🌧️"],
  82: ["Violent showers", "⛈️"],
  85: ["Snow showers", "🌨️"],
  86: ["Heavy snow showers", "❄️"],
  95: ["Thunderstorm", "⛈️"],
  96: ["Thunderstorm with hail", "⛈️"],
  99: ["Thunderstorm with hail", "⛈️"],
};

// DOM Elements
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const locateButton = document.getElementById("locate-button");
const errorMessage = document.getElementById("error-message");
const loading = document.getElementById("loading");
const weatherContent = document.getElementById("weather-content");
const cityName = document.getElementById("city-name");
const currentDate = document.getElementById("current-date");
const lastUpdated = document.getElementById("last-updated");
const currentIcon = document.getElementById("current-icon");
const currentTemp = document.getElementById("current-temp");
const currentDesc = document.getElementById("current-desc");
const currentHumidity = document.getElementById("current-humidity");
const currentWind = document.getElementById("current-wind");
const currentFeels = document.getElementById("current-feels");
const forecastCards = document.getElementById("forecast-cards");

// The location currently shown: { label, latitude, longitude }
let currentLocation = null;
let refreshTimer = null;

// Event Listeners
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (city) {
    searchCity(city);
  }
});

locateButton.addEventListener("click", useMyLocation);

// Refresh when the tab becomes visible again, if the data is stale
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && currentLocation && isStale()) {
    loadWeather(currentLocation, { silent: true });
  }
});

// Load last location on page load
window.addEventListener("DOMContentLoaded", () => {
  const saved = getSavedLocation();
  if (saved) {
    cityInput.value = saved.label.split(",")[0];
    loadWeather(saved);
    return;
  }
  // City name saved by the previous (OpenWeatherMap) version
  const oldCity = localStorage.getItem("weather-dashboard-city");
  if (oldCity) {
    localStorage.removeItem("weather-dashboard-city");
    cityInput.value = oldCity;
    searchCity(oldCity);
  }
});

// Look up a city name, then load its weather
async function searchCity(city) {
  showLoading();
  hideError();
  hideContent();

  try {
    const location = await geocodeCity(city);
    await loadWeather(location, { showSpinner: false });
  } catch (error) {
    showError(error.message);
  } finally {
    hideLoading();
  }
}

// Use the browser's geolocation
function useMyLocation() {
  if (!navigator.geolocation) {
    showError("Your browser does not support location access.");
    return;
  }
  showLoading();
  hideError();
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      hideLoading();
      loadWeather({
        label: "Your location",
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
    },
    () => {
      hideLoading();
      showError("Could not get your location. Please allow location access or search for a city.");
    },
    { timeout: 10000 }
  );
}

async function geocodeCity(city) {
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to look up the city. (Status: ${response.status})`);
  }
  const data = await response.json();
  const place = data.results && data.results[0];
  if (!place) {
    throw new Error("City not found. Please check the name and try again.");
  }
  const parts = [place.name, place.admin1, place.country_code].filter(Boolean);
  return { label: parts.join(", "), latitude: place.latitude, longitude: place.longitude };
}

async function fetchForecast(location) {
  const params = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    wind_speed_unit: "ms",
    forecast_days: "6",
  });
  const response = await fetch(`${FORECAST_URL}?${params}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch weather data. (Status: ${response.status})`);
  }
  return response.json();
}

// Fetch and render weather for a location.
// silent: background refresh - keep the current view and don't show errors over it.
async function loadWeather(location, { showSpinner = true, silent = false } = {}) {
  if (showSpinner && !silent) {
    showLoading();
    hideError();
    hideContent();
  }

  try {
    const data = await fetchForecast(location);
    currentLocation = location;
    renderCurrentWeather(location, data);
    renderForecast(data);
    showContent();
    saveLocation(location);
    scheduleRefresh();
  } catch (error) {
    if (silent) {
      console.warn("Background refresh failed:", error);
      scheduleRefresh();
    } else {
      showError(error.message);
    }
  } finally {
    if (showSpinner && !silent) hideLoading();
  }
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (currentLocation) loadWeather(currentLocation, { silent: true });
  }, REFRESH_MS);
}

function isStale() {
  const updated = Number(lastUpdated.dataset.time || 0);
  return Date.now() - updated > REFRESH_MS;
}

function describe(code) {
  return WEATHER_CODES[code] || ["Unknown", "🌡️"];
}

// Render current weather
function renderCurrentWeather(location, data) {
  const c = data.current;
  const [desc, icon] = describe(c.weather_code);

  cityName.textContent = location.label;
  currentDate.textContent = formatDate(new Date(), data.timezone);
  lastUpdated.textContent = `Updated ${formatTime(new Date())} · data as of ${c.time.slice(11)} local time`;
  lastUpdated.dataset.time = String(Date.now());
  // Show a moon at night for clear/mainly clear skies
  currentIcon.textContent = !c.is_day && c.weather_code <= 1 ? "🌙" : icon;
  currentIcon.setAttribute("aria-label", desc);
  currentTemp.textContent = `${Math.round(c.temperature_2m)}°C`;
  currentDesc.textContent = desc;
  currentHumidity.textContent = `${c.relative_humidity_2m}%`;
  currentWind.textContent = `${c.wind_speed_10m} m/s`;
  currentFeels.textContent = `${Math.round(c.apparent_temperature)}°C`;
}

// Render the next 5 days (skip today)
function renderForecast(data) {
  forecastCards.innerHTML = "";
  const d = data.daily;

  for (let i = 1; i < d.time.length && i <= 5; i++) {
    const [desc, icon] = describe(d.weather_code[i]);
    const card = document.createElement("div");
    card.className = "forecast-card";

    const day = document.createElement("div");
    day.className = "day";
    // Dates are local to the city; parse as UTC noon so the weekday never shifts
    day.textContent = formatDay(new Date(`${d.time[i]}T12:00:00Z`));

    const iconEl = document.createElement("div");
    iconEl.className = "weather-icon small";
    iconEl.setAttribute("role", "img");
    iconEl.setAttribute("aria-label", desc);
    iconEl.textContent = icon;

    const high = document.createElement("div");
    high.className = "temp-high";
    high.textContent = `${Math.round(d.temperature_2m_max[i])}°C`;

    const low = document.createElement("div");
    low.className = "temp-low";
    low.textContent = `${Math.round(d.temperature_2m_min[i])}°C`;

    const descEl = document.createElement("div");
    descEl.className = "desc";
    descEl.textContent = desc;

    card.append(day, iconEl, high, low, descEl);
    forecastCards.appendChild(card);
  }
}

// Date formatting helpers
function formatDate(date, timeZone) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone,
  });
}

function formatDay(date) {
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

function formatTime(date) {
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

// UI helpers
function showLoading() {
  loading.classList.remove("hidden");
}

function hideLoading() {
  loading.classList.add("hidden");
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.classList.remove("hidden");
}

function hideError() {
  errorMessage.classList.add("hidden");
}

function showContent() {
  weatherContent.classList.remove("hidden");
}

function hideContent() {
  weatherContent.classList.add("hidden");
}

// LocalStorage helpers
function saveLocation(location) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(location));
}

function getSavedLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved.latitude === "number" && typeof saved.longitude === "number" && saved.label) {
      return saved;
    }
  } catch {
    // ignore bad data
  }
  return null;
}
