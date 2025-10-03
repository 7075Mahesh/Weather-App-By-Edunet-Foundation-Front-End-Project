// Dynamic Weather Dashboard - app.js
// Uses Open-Meteo geocoding + forecast APIs (no API key needed).

const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const locBtn = document.getElementById('locBtn');
const statusEl = document.getElementById('status');

const currSection = document.getElementById('current');
const placeEl = document.getElementById('place');
const localTimeEl = document.getElementById('localTime');
const tempEl = document.getElementById('temp');
const condEl = document.getElementById('cond');
const windEl = document.getElementById('wind');
const humEl = document.getElementById('hum');
const pressEl = document.getElementById('press');

const forecastSection = document.getElementById('forecast');
const forecastGrid = document.getElementById('forecastGrid');
const chartsSection = document.getElementById('charts');

const LAST = 'lastWeatherCity';

// Helpers
function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.style.color = isError ? '#b91c1c' : '';
}
function toLocalTime(iso, timezone) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      hour: 'numeric', minute: 'numeric',
      weekday:'short', day:'numeric', month:'short',
      timeZone: timezone
    });
  } catch {
    return iso;
  }
}
function weatherCodeToLabel(code) {
  if (code === 0) return ['☀️','Clear'];
  if ([1,2].includes(code)) return ['⛅','Partly cloudy'];
  if (code === 3) return ['☁️','Overcast'];
  if ([45,48].includes(code)) return ['🌫️','Fog'];
  if ([51,53,55,56,57].includes(code)) return ['🌦️','Drizzle'];
  if ([61,63,65,66,67].includes(code)) return ['🌧️','Rain'];
  if ([71,73,75,77].includes(code)) return ['🌨️','Snow'];
  if ([80,81,82].includes(code)) return ['🌧️','Rain showers'];
  if ([95,96,99].includes(code)) return ['⛈️','Thunderstorm'];
  return ['❓','Unknown'];
}

// Geocoding
async function geocodeCity(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch location');
  const j = await res.json();
  if (!j.results?.length) throw new Error('City not found');
  const r = j.results[0];
  return {
    latitude: r.latitude,
    longitude: r.longitude,
    name: `${r.name}${r.admin1 ? ', ' + r.admin1 : ''} • ${r.country}`,
    timezone: r.timezone || 'UTC'
  };
}

// Weather fetch
async function fetchWeather(lat, lon, timezone='UTC') {
  const dailyVars = ['temperature_2m_max','temperature_2m_min','weathercode'];
  const hourlyVars = ['relativehumidity_2m','surface_pressure'];

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=${encodeURIComponent(timezone)}&current_weather=true&daily=${dailyVars.join(',')}&hourly=${hourlyVars.join(',')}&temperature_unit=celsius&windspeed_unit=kmh`;
  
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather request failed');
  return res.json();
}

// Render current
function showCurrent(placeLabel, timezone, weatherJson) {
  currSection.classList.remove('hidden');
  placeEl.textContent = placeLabel;

  if (weatherJson.current_weather) {
    const cw = weatherJson.current_weather;
    tempEl.textContent = `${Math.round(cw.temperature)}°C`;
    const [icon, label] = weatherCodeToLabel(cw.weathercode);
    condEl.textContent = `${icon} ${label}`;
    windEl.textContent = `${cw.windspeed} km/h`;

    if (weatherJson.hourly) {
      // Fix: Find nearest hourly value instead of exact match
      const currTime = new Date(cw.time).getTime();
      const times = weatherJson.hourly.time.map(t => new Date(t).getTime());

      let idx = times.reduce((closest, t, i) => {
        return Math.abs(t - currTime) < Math.abs(times[closest] - currTime) ? i : closest;
      }, 0);

      const humVal = weatherJson.hourly.relativehumidity_2m[idx] ?? '—';
      const pressVal = weatherJson.hourly.surface_pressure[idx] ?? '—';
      humEl.textContent = `${humVal} %`;
      pressEl.textContent = `${pressVal} hPa`;
    }

    const local = toLocalTime(new Date().toISOString(), weatherJson.timezone || timezone);
    localTimeEl.textContent = `Local time: ${local}`;
  }
}

// Render forecast
function showForecast(dailyJson) {
  forecastGrid.innerHTML = '';
  forecastSection.classList.remove('hidden');

  const {time, temperature_2m_max, temperature_2m_min, weathercode} = dailyJson;
  for (let i = 0; i < time.length; i++) {
    const day = document.createElement('div');
    const dt = new Date(time[i]);
    const weekday = dt.toLocaleDateString(undefined, {weekday: 'short'});
    const [icon, label] = weatherCodeToLabel(weathercode[i]);

    // Optional: add color-coded class based on condition
    let conditionClass = '';
    if (label.includes('Clear')) conditionClass = 'sunny';
    else if (label.includes('cloud')) conditionClass = 'cloudy';
    else if (label.includes('Rain')) conditionClass = 'rainy';
    else if (label.includes('Snow')) conditionClass = 'snowy';
    else if (label.includes('Thunder')) conditionClass = 'stormy';

    day.className = `fday ${conditionClass}`;
    day.innerHTML = `
      <div class="d">${weekday}</div>
      <div class="icon">${icon}</div>
      <div class="small muted">${label}</div>
      <div class="hi">${Math.round(temperature_2m_max[i])}° / <span class="muted">${Math.round(temperature_2m_min[i])}°</span></div>
    `;
    forecastGrid.appendChild(day);
  }
}

// Charts
let tempChart, humChart;
function showCharts(weatherJson) {
  chartsSection.classList.remove('hidden');
  const daily = weatherJson.daily;
  const hourly = weatherJson.hourly;

  if (tempChart) tempChart.destroy();
  if (humChart) humChart.destroy();

  // Temperature chart (7-day)
  const ctx1 = document.getElementById("tempChart").getContext("2d");
  tempChart = new Chart(ctx1, {
    type: "line",
    data: {
      labels: daily.time.map(t => new Date(t).toLocaleDateString(undefined, {weekday:'short'})),
      datasets: [
        { label: "Max Temp (°C)", data: daily.temperature_2m_max, borderColor: "#ef4444", backgroundColor: "rgba(239,68,68,0.2)", fill: true },
        { label: "Min Temp (°C)", data: daily.temperature_2m_min, borderColor: "#3b82f6", backgroundColor: "rgba(59,130,246,0.2)", fill: true }
      ]
    },
    options: { 
      responsive: true, 
      plugins: { legend: { position: "top" } },
      scales: {
        x: {
          title: { display: true, text: "Days of the Week" }
        },
        y: {
          title: { display: true, text: "Temperature (°C)" }
        }
      }
    }
  });

  // Humidity chart (24h)
  const ctx2 = document.getElementById("humChart").getContext("2d");
  humChart = new Chart(ctx2, {
    type: "bar",
    data: {
      labels: hourly.time.slice(0,24).map(t => new Date(t).getHours() + ":00"),
      datasets: [
        { label: "Humidity (%)", data: hourly.relativehumidity_2m.slice(0,24), backgroundColor: "#22c55e" }
      ]
    },
    options: { 
      responsive: true, 
      plugins: { legend: { display: false } },
      scales: {
        x: {
          title: { display: true, text: "Hours of the Day" }
        },
        y: {
          title: { display: true, text: "Humidity (%)" }
        }
      }
    }
  });
}


// Main handlers
async function getByCity(city) {
  try {
    setStatus('Looking up location…');
    const g = await geocodeCity(city);
    setStatus(`Fetching weather for ${g.name}…`);
    const w = await fetchWeather(g.latitude, g.longitude, g.timezone);
    showCurrent(g.name, g.timezone, w);
    if (w.daily) showForecast(w.daily);
    showCharts(w);
    setStatus(`Weather updated for ${g.name}`);
    localStorage.setItem(LAST, city);
  } catch (err) {
    setStatus(err.message, true);
    currSection.classList.add('hidden');
    forecastSection.classList.add('hidden');
    chartsSection.classList.add('hidden');
  }
}
async function getByCoords(lat, lon) {
  try {
    setStatus('Resolving coordinates…');
    const url = `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&count=1&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Reverse geocoding failed');
    const j = await res.json();
    const place = j.results?.[0]
      ? `${j.results[0].name}${j.results[0].admin1? ', ' + j.results[0].admin1: ''} • ${j.results[0].country}`
      : `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const timezone = j.results?.[0]?.timezone || 'UTC';
    setStatus(`Fetching weather for ${place}…`);
    const w = await fetchWeather(lat, lon, timezone);
    showCurrent(place, timezone, w);
    if (w.daily) showForecast(w.daily);
    showCharts(w);
    setStatus(`Weather updated for ${place}`);
  } catch (err) {
    setStatus(err.message, true);
    currSection.classList.add('hidden');
    forecastSection.classList.add('hidden');
    chartsSection.classList.add('hidden');
  }
}

// Events
searchBtn.addEventListener('click', () => {
  const city = cityInput.value.trim();
  if (!city) return setStatus('Please enter a city', true);
  getByCity(city);
});
cityInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') searchBtn.click();
});
locBtn.addEventListener('click', () => {
  if (!navigator.geolocation) return setStatus('Geolocation not supported', true);
  setStatus('Locating…');
  navigator.geolocation.getCurrentPosition(
    pos => getByCoords(pos.coords.latitude, pos.coords.longitude),
    () => setStatus('Unable to get location', true),
    {timeout: 10000}
  );
});

// Restore last city
const last = localStorage.getItem(LAST);
if (last) cityInput.value = last;
