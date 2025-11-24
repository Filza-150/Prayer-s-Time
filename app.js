const searchBtn = document.getElementById("search-btn");
const cityInput = document.getElementById("city-input");
const countryInput = document.getElementById("country-input");
const geoBtn = document.getElementById("geo-btn");
const errBox = document.getElementById("err");
const metaLocation = document.getElementById("meta-location");
const metaUpdated = document.getElementById("meta-updated");
const metaMethod = document.getElementById("meta-method");
const dateGreg = document.getElementById("date-greg");
const dateHijri = document.getElementById("date-hijri");
const timezoneEl = document.getElementById("timezone");
const prayGrid = document.getElementById("pray-grid");
const nextText = document.getElementById("next-text");
const todayInfo = document.getElementById("today-info");

const defaultMethod = 2;

function showError(msg) {
  errBox.style.display = "block";
  errBox.textContent = msg;
}
function hideError() {
  errBox.style.display = "none";
  errBox.textContent = "";
}

// save last city
function saveLast(city, country) {
  try {
    localStorage.setItem("prayer_last", JSON.stringify({ city, country }));
  } catch (e) {}
}
function loadLast() {
  try {
    return JSON.parse(localStorage.getItem("prayer_last"));
  } catch (e) {
    return null;
  }
}

const prayMeta = {
  Fajr: { icon: "fa-cloud-moon", label: "Fajr" },
  Sunrise: { icon: "fa-sun", label: "Sunrise" },
  Dhuhr: { icon: "fa-sun", label: "Dhuhr" },
  Asr: { icon: "fa-sun", label: "Asr" },
  Maghrib: { icon: "fa-moon", label: "Maghrib" },
  Isha: { icon: "fa-moon", label: "Isha" },
};

function renderTimes(timings, meta) {
  prayGrid.innerHTML = "";
  const keys = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
  keys.forEach((k) => {
    const time = timings[k];
    const card = document.createElement("div");
    card.className = "pray-card";
    const icon = prayMeta[k] ? prayMeta[k].icon : "fa-clock";
    card.innerHTML = `
          <div class="icon"><i class="fas ${icon}"></i></div>
          <div style="flex:1">
            <div class="pray-name">${prayMeta[k] ? prayMeta[k].label : k}</div>
            <div class="pray-time">${time}</div>
            ${k === "Sunrise" ? '<div class="sunrise">(Sunrise)</div>' : ""}
          </div>
        `;
    prayGrid.appendChild(card);
  });

  metaLocation.textContent =
    meta.joinedName || meta.city + (meta.country ? ", " + meta.country : "");
  metaUpdated.textContent = new Date().toLocaleTimeString();
  metaMethod.textContent =
    meta.methodName || "Method " + (meta.method || defaultMethod);

  // date info
  dateGreg.textContent =
    meta.gregorianDate || meta.dateString || new Date().toLocaleString();
  if (meta.hijri) {
    dateHijri.textContent = `${meta.hijri.day} ${meta.hijri.month.en} ${meta.hijri.year} AH`;
  }

  timezoneEl.textContent = meta.timezone
    ? "Timezone: UTC" +
      (meta.timezone >= 0 ? "+" + meta.timezone : meta.timezone)
    : "";

  todayInfo.textContent = meta.imsak
    ? "Imsak: " + meta.imsak + " • Imsak used in some conventions"
    : "";

  computeNext(timings, meta.timezoneOffsetSeconds || 0);
}

function computeNext(timings, tzOffsetSeconds) {
  const now = new Date();
  const pairs = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const timeObjs = [];
  pairs.forEach((p) => {
    const t = timings[p];
    if (!t) return;
    const parts = t.split(":").map((x) => parseInt(x, 10));
    const dt = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      parts[0],
      parts[1] || 0,
      0
    );
    timeObjs.push({ name: p, dt });
  });

  let next = null;
  for (const item of timeObjs) {
    if (item.dt > now) {
      next = item;
      break;
    }
  }
  if (!next) next = timeObjs[0];
  let prev = null;
  for (let i = timeObjs.length - 1; i >= 0; i--) {
    if (timeObjs[i].dt < now) {
      prev = timeObjs[i];
      break;
    }
  }
  if (!prev) {
    prev = {
      name: "prev",
      dt: new Date(timeObjs[0].dt.getTime() - 24 * 60 * 60 * 1000),
    };
  }
  const total = next.dt - prev.dt;
  const elapsed = now - prev.dt;
  const percent = Math.max(
    0,
    Math.min(100, Math.round((elapsed / total) * 100))
  );
  document.querySelector(".progress > i").style.width = percent + "%";
  nextText.textContent = `Next: ${next.name} • ${formatTime(next.dt)}`;
}

function formatTime(d) {
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

async function fetchByCity(city, country) {
  hideError();
  try {
    const method = defaultMethod;
    const url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
      city
    )}&country=${encodeURIComponent(country || "")}&method=${method}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("Network response was not ok");
    const data = await r.json();
    if (data.code !== 200) throw new Error(data.status || "Invalid response");
    const timings = data.data.timings;
    const meta = data.data.meta || {};

    const metaInfo = {
      city: city,
      country: country,
      method: method,
      joinedName: data.data.meta.timezone
        ? city + ", " + country
        : city + (country ? ", " + country : ""),
      timezone: meta.timezoneOffset || 0,
      timezoneOffsetSeconds: data.data.meta.timezone
        ? data.data.meta.timezone
        : 0,
      hijri: data.data.date.hijri || null,
      gregorianDate: data.data.date.readable || new Date().toLocaleDateString(),
    };
    renderTimes(timings, metaInfo);
    saveLast(city, country);
  } catch (err) {
    showError(err.message || "Could not fetch prayer times");
  }
}

async function fetchByCoords(lat, lon) {
  hideError();
  try {
    const method = defaultMethod;
    const url = `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=${method}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("Network response was not ok");
    const data = await r.json();
    if (data.code !== 200) throw new Error(data.status || "Invalid response");
    const timings = data.data.timings;
    const meta = data.data.meta || {};
    const metaInfo = {
      joinedName:
        data.data.meta.locality ||
        "Lat " + lat.toFixed(2) + ", Lon " + lon.toFixed(2),
      timezone: data.data.meta.timezone || "",
      timezoneOffsetSeconds: data.data.meta.timezone
        ? data.data.meta.timezone
        : 0,
      hijri: data.data.date.hijri || null,
      gregorianDate: data.data.date.readable || new Date().toLocaleDateString(),
    };
    renderTimes(timings, metaInfo);
  } catch (err) {
    showError(err.message || "Unable to fetch from coordinates");
  }
}

searchBtn.addEventListener("click", () => {
  const city = cityInput.value.trim();
  const country = countryInput.value.trim();
  if (!city) {
    showError("Type a city name");
    return;
  }
  fetchByCity(city, country);
});

geoBtn.addEventListener("click", () => {
  hideError();
  if (!navigator.geolocation) {
    showError("Geolocation not supported");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      fetchByCoords(pos.coords.latitude, pos.coords.longitude);
    },
    (err) => {
      showError("Permission denied or unable to get location");
    }
  );
});

(function () {
  const last = loadLast();
  if (last && last.city) {
    cityInput.value = last.city;
    countryInput.value = last.country || "";
    fetchByCity(last.city, last.country);
  } else {
    fetchByCity("Karachi", "Pakistan");
  }
})();

setInterval(() => {
  try {
    const timings = {};
    ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha", "Sunrise"].forEach((k) => {
      const el = Array.from(document.querySelectorAll(".pray-time")).find(
        (x) => x && x.textContent
      );
    });

    const last = loadLast();
    if (last && last.city) fetchByCity(last.city, last.country);
  } catch (e) {}
}, 20000);

// Uses AlAdhan API: https://aladhan.com/prayer-times-api
