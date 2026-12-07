// ========================================
// REPLACE THIS WITH YOUR OPENWEATHERMAP API KEY
// Get a free key at: https://openweathermap.org/api
// ========================================
const API_KEY = "6f3488e3d96235539a109add1baeff66";
const BASE_URL = "https://api.openweathermap.org/data/2.5";

// DOM Elements
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const errorMessage = document.getElementById("error-message");
const loading = document.getElementById("loading");
const weatherContent = document.getElementById("weather-content");
const cityName = document.getElementById("city-name");
const currentDate = document.getElementById("current-date");
const currentIcon = document.getElementById("current-icon");
const currentTemp = document.getElementById("current-temp");
const currentDesc = document.getElementById("current-desc");
const currentHumidity = document.getElementById("current-humidity");
const currentWind = document.getElementById("current-wind");
const currentFeels = document.getElementById("current-feels");
const forecastCards = document.getElementById("forecast-cards");

// Event Listeners
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (city) {
    fetchWeatherData(city);
  }
});

// Load last searched city on page load
window.addEventListener("DOMContentLoaded", () => {
  const lastCity = getLastCity();
  if (lastCity) {
    cityInput.value = lastCity;
    fetchWeatherData(lastCity);
  }
});

// Fetch both current weather and forecast
async function fetchWeatherData(city) {
  showLoading();
  hideError();
  hideContent();

  try {
    const [currentData, forecastData] = await Promise.all([
      fetchCurrentWeather(city),
      fetchForecast(city),
    ]);

    renderCurrentWeather(currentData);
    renderForecast(forecastData);
    showContent();
    saveLastCity(city);
  } catch (error) {
    showError(error.message);
  } finally {
    hideLoading();
  }
}

async function fetchCurrentWeather(city) {
  const url = `${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("City not found. Please check the name and try again.");
    }
    if (response.status === 401) {
      throw new Error("Invalid API key. Please update your API key in js/app.js");
    }
    throw new Error("Failed to fetch weather data. Please try again.");
  }

  return response.json();
}

async function fetchForecast(city) {
  const url = `${BASE_URL}/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Failed to fetch forecast data.");
  }

  return response.json();
}

// Render current weather
function renderCurrentWeather(data) {
  cityName.textContent = `${data.name}, ${data.sys.country}`;
  currentDate.textContent = formatDate(new Date());
  currentIcon.src = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;
  currentIcon.alt = data.weather[0].description;
  currentTemp.textContent = `${Math.round(data.main.temp)}°C`;
  currentDesc.textContent = data.weather[0].description;
  currentHumidity.textContent = `${data.main.humidity}%`;
  currentWind.textContent = `${data.wind.speed} m/s`;
  currentFeels.textContent = `${Math.round(data.main.feels_like)}°C`;
}

// Render 5-day forecast (pick one entry per day at noon)
function renderForecast(data) {
  forecastCards.innerHTML = "";

  const dailyForecasts = getDailyForecasts(data.list);

  dailyForecasts.forEach((item) => {
    const card = document.createElement("div");
    card.className = "forecast-card";
    card.innerHTML = `
      <div class="day">${formatDay(new Date(item.dt * 1000))}</div>
      <img src="https://openweathermap.org/img/wn/${item.weather[0].icon}@2x.png" alt="${item.weather[0].description}" />
      <div class="temp-high">${Math.round(item.main.temp_max)}°C</div>
      <div class="temp-low">${Math.round(item.main.temp_min)}°C</div>
      <div class="desc">${item.weather[0].description}</div>
    `;
    forecastCards.appendChild(card);
  });
}

// Get one forecast entry per day (closest to noon)
function getDailyForecasts(list) {
  const days = {};
  const today = new Date().toDateString();

  list.forEach((item) => {
    const date = new Date(item.dt * 1000);
    const dayKey = date.toDateString();

    // Skip today
    if (dayKey === today) return;

    const hour = date.getHours();
    if (!days[dayKey] || Math.abs(hour - 12) < Math.abs(new Date(days[dayKey].dt * 1000).getHours() - 12)) {
      days[dayKey] = item;
    }
  });

  return Object.values(days).slice(0, 5);
}

// Date formatting helpers
function formatDate(date) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatDay(date) {
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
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
function saveLastCity(city) {
  localStorage.setItem("weather-dashboard-city", city);
}

function getLastCity() {
  return localStorage.getItem("weather-dashboard-city");
}
