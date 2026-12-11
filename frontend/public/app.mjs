import { buildTimeline, dayLength, dayStart, localDate, zone } from "./schedule.mjs";

const venueSelect = document.querySelector("#venue");
const dayInput = document.querySelector("#day");
const sampleButton = document.querySelector("#sample");
const retry = document.querySelector("#retry");
const status = document.querySelector("#status");
const timeline = document.querySelector("#timeline");
const title = document.querySelector("#schedule-title");
const address = document.querySelector("#address");
const dateDisplay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: zone, day: "numeric", month: "long", year: "numeric", weekday: "long",
});
const timeDisplay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

let venues = new Map();
let example;
let activeRequest;

async function get(path, filters, signal) {
  const query = new URLSearchParams(filters);
  const response = await fetch("/api/v1/" + path + "?" + query, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

async function getAll(path, filters, signal) {
  const records = [];
  const pageSize = 100;
  for (let page = 1; ; page++) {
    const { data, meta } = await get(path, { ...filters, page, page_size: pageSize }, signal);
    records.push(...data);
    if (!data.length || page * pageSize >= meta.total) return records;
  }
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function formatTime(instant, endOfDay) {
  if (instant === endOfDay) return "24:00";
  const minutes = timeDisplay.format(instant);
  const date = new Date(instant);
  if (!date.getUTCSeconds() && !date.getUTCMilliseconds()) return minutes;
  return minutes + ":" + String(date.getUTCSeconds()).padStart(2, "0");
}

function renderSlots(slots, dayEnd) {
  const items = slots.map(({ event, start, end }) => {
    const item = element("li", "", event ? "slot event" : "slot gap");
    const time = formatTime(start, dayEnd) + "–" + formatTime(end, dayEnd);
    const content = document.createElement("div");
    content.append(element("h3", event ? event.title : "Свободно"));
    if (event) {
      const details = [event.artist?.name, event.age_rating + "+"].filter(Boolean);
      content.append(element("p", details.join(" · "), "details"));
    }
    item.append(element("span", time, "time"), content);
    return item;
  });
  timeline.replaceChildren(...items);
}

function showError(message, action) {
  status.textContent = message;
  retry.hidden = false;
  retry.onclick = action;
}

async function loadSchedule() {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  retry.hidden = true;
  timeline.replaceChildren();

  const venue = venues.get(venueSelect.value);
  address.hidden = !venue?.formatted_address;
  address.textContent = venue?.formatted_address ?? "";
  const start = dayStart(dayInput.value);
  if (!Number.isFinite(start) || !dayInput.validity.valid) {
    title.textContent = "Расписание дня";
    status.textContent = "Выберите дату.";
    return;
  }
  if (!venue) return;

  const end = start + dayLength;
  title.textContent = dateDisplay.format(start);
  status.textContent = "Загружаем расписание…";
  try {
    // starts_to ограничивает начало. Более раннее событие тоже может занимать часть дня.
    const events = await getAll("events", {
      venue_id: venue.id, status: "published", starts_to: new Date(end).toISOString(),
      sort: "starts_at", include: "artist",
    }, request.signal);
    if (request.signal.aborted) return;
    const slots = buildTimeline(events, start, end);
    renderSlots(slots, end);
    status.textContent = slots.some(slot => slot.event) ? "" : "На эту дату опубликованных событий нет.";
  } catch (error) {
    if (!request.signal.aborted) {
      console.error(error);
      showError("Не удалось загрузить расписание.", loadSchedule);
    }
  }
}

async function loadExample() {
  try {
    const meta = await get("meta");
    if (meta.dataset.dataset_kind !== "sample") return;
    const { data } = await get("events", {
      status: "published", starts_from: meta.reference_time, sort: "starts_at", page_size: 1,
    });
    const event = data[0];
    if (!event || !venues.has(event.venue_id)) return;
    example = event;
    sampleButton.hidden = false;
  } catch (error) {
    console.error(error);
  }
}

async function initialize() {
  retry.hidden = true;
  status.textContent = "Загружаем площадки…";
  try {
    const records = await getAll("venues", { sort: "name" });
    venues = new Map(records.map(venue => [venue.id, venue]));
    venueSelect.replaceChildren(...records.map(venue => new Option(venue.name, venue.id)));
    if (!records.length) {
      status.textContent = "В базе пока нет площадок.";
      return;
    }
    venueSelect.disabled = false;
    dayInput.disabled = false;
    void loadExample();
    await loadSchedule();
  } catch (error) {
    console.error(error);
    showError("Не удалось загрузить список площадок.", initialize);
  }
}

sampleButton.addEventListener("click", () => {
  venueSelect.value = example.venue_id;
  dayInput.value = localDate(new Date(example.starts_at));
  void loadSchedule();
});
venueSelect.addEventListener("change", loadSchedule);
dayInput.addEventListener("change", loadSchedule);
dayInput.value = localDate(Date.now());
void initialize();
