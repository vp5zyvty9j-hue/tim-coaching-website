import { distances, distanceFormat, numberFormat, duration, parseDuration, decimal, paceResult, splits, validateRace, raceRange, trainingPaces, intervalTimes, recommend } from './pace-rechnung.mjs';
import { catalog } from './pace-katalog.mjs';

const root = document.getElementById('tim-laufrechner');
const select = selector => root.querySelector(selector);
const tabs = [...root.querySelectorAll('[data-tab]')];
const paceForm = select('#tc-pace-form');
const profileForm = select('#tc-profile-form');
const recipe = select('#tc-recommendation');
const profileDetails = select('#tc-profile');
const availableRaces = {};
let goal = null;
let profile = null;

for (const field of root.querySelectorAll('[data-distances]')) {
  const options = distances.filter(([, km]) => !field.hasAttribute('data-no-ultra') || km < 100)
    .map(([name, km]) => new Option(name, km));
  if (field.hasAttribute('data-custom')) options.push(new Option('Individuelle Strecke', 'custom'));
  field.replaceChildren(...options);
  field.value = '10';
}

function activateTab(tab, focus = false) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    select('#' + item.getAttribute('aria-controls')).hidden = !selected;
  }
  if (focus) tab.focus();
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', event => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    activateTab(tabs[next], true);
  });
});

function formAction(form, action, {initial = false, fail} = {}) {
  function run(event) {
    event?.preventDefault();
    const error = form.querySelector('.tc-error');
    error.hidden = true;
    try {
      action(form.elements);
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
      fail?.();
    }
  }
  form.addEventListener('submit', run);
  if (initial) run();
}

function render(output, html) {
  output.innerHTML = '<div class="tc-animate">' + html + '</div>';
}

function stat(label, value) {
  return '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
}
function headline(label, value, unit = '') {
  return '<p class="tc-caption">' + label + '</p><p class="tc-major"><strong>' + value + '</strong><span>' + unit + '</span></p>';
}
function table(label, headers, rows, selectedRow = -1) {
  return '<table class="tc-table" aria-label="' + label + '"><thead><tr>' +
    headers.map(heading => '<th scope="col">' + heading + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map((row, i) => '<tr' + (i === selectedRow ? ' data-selected' : '') +
      '><th scope="row">' + row[0] + '</th>' +
      row.slice(1).map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}

function link(text, url) {
  return '<a class="tc-primary" href="' + url + '" target="_blank" rel="noopener noreferrer">' + text + ' ↗</a>';
}

function matchDistance(km) {
  return distances.find(([, distance]) => Math.abs(km - distance) < .005)?.[0] || distanceFormat.format(km) + ' km';
}

function updateFields() {
  const {mode, distance} = paceForm.elements;
  select('#tc-distance-label').hidden = mode.value === 'distance';
  select('#tc-custom-label').hidden = mode.value === 'distance' || distance.value !== 'custom';
  select('#tc-time-label').hidden = mode.value === 'time';
  select('#tc-pace-label').hidden = mode.value === 'pace';
}

function updateEndurance(km) {
  const field = profileForm.elements.endurance;
  const kind = km >= 90 ? 'ultra' : km >= 40 ? 'marathon' : km >= 20 ? 'half' : 'short';
  select('#tc-extra-label').hidden = kind === 'short';
  if (field.dataset.kind === kind) return;
  field.dataset.kind = kind;
  const options = [new Option('Trifft auf mich noch nicht zu', '0')];
  if (kind === 'half') options.push(new Option('Längere ruhige Läufe gehören zu meinem Training', '1'));
  if (kind === 'marathon') {
    options.push(new Option('Ich habe Erfahrung mit langen Dauerläufen', '1'));
    options.push(new Option('Lange Läufe, Tempoeinheiten und Halbmarathonerfahrung', '2'));
  }
  if (kind === 'ultra') {
    options.push(new Option('Langjährige Laufbasis, Marathon und erprobte Verpflegung', '3'));
    options.push(new Option('Zusätzlich Ultraerfahrung, hohe Umfänge und lange Läufe an Folgetagen', '4'));
    options.push(new Option('Mehrjährige Ultraerfahrung, hohe Umfänge und Double Days', '5'));
  }
  field.replaceChildren(...options);
  if (profile) profile = {...profile, endurance: 0};
}

function showRecommendation() {
  if (!goal) return;
  const result = recommend(catalog, goal, profile);
  let markup = '<p class="tc-caption">Deine Planempfehlung</p>';
  if (result.plan) {
    const p = result.plan;
    const unit = p.km <= 10 ? ' min' : ' h';
    const target = p.km <= 10 ? duration(p.seconds, true) : duration(p.seconds).replace(/:00$/, '');
    markup += '<h3>' + p.name + '</h3><ul class="tc-rec-meta"><li><strong>CHF ' + p.chf + '</strong> einmalig</li><li>' +
      p.weeks + ' Wochen</li><li>' + p.level + '</li></ul><p><strong>Zielzeit ' + target + unit + '</strong> · ' + p.runs +
      '</p><p>' + result.reason + '</p><p><strong>Einstieg</strong> · ' + p.requirement + '</p>' +
      link('Trainingsplan entdecken', p.url) + '<small>Kaufoptionen nach Anmeldung in der TIM COACHING App.</small>';
  } else if (result.pending) {
    markup += '<p>' + result.reason + '</p><button type="button" class="tc-text" data-profile-open>Ausgangslage eingeben ↗</button>';
  } else {
    markup += '<h3>Individuelles 1:1 Coaching</h3><p>' + result.reason + ' Im 1:1 Coaching lassen sich Ziel und Vorbereitung gemeinsam abstimmen.</p>' +
      link('1:1 Coaching entdecken', 'https://timschneider.ch/#coaching');
  }
  render(recipe, markup);
}

function clearPace() {
  goal = null;
  select('#tc-pace-result').innerHTML = '<p class="tc-caption">Ergebnis</p><p>Berechne deine neuen Eingaben.</p>';
  select('#tc-rec').hidden = true;
  select('#tc-splits').hidden = true;
}

function readRace(fields) {
  return validateRace(Number(fields.distance.value), parseDuration(fields.time.value));
}

formAction(paceForm, fields => {
  const mode = fields.mode.value;
  const knownKm = mode === 'distance' ? undefined : fields.distance.value === 'custom'
    ? decimal(fields.customDistance.value, 0.1, 250, 'Distanz in km') : Number(fields.distance.value);
  goal = paceResult(mode, {
    knownKm,
    knownTime: mode === 'time' ? undefined : parseDuration(fields.time.value),
    knownPace: mode === 'pace' ? undefined : parseDuration(fields.pace.value, true),
  });
  updateEndurance(goal.km);
  const {km, time, pace, speed} = goal;
  const formattedDistance = distanceFormat.format(km);
  const headlineText = mode === 'pace' ? headline('Deine Zielpace', duration(pace, true), 'min/km') :
    mode === 'time' ? headline('Deine Zielzeit', duration(time), 'Laufzeit') : headline('Deine Distanz', formattedDistance, 'km');
  const stats = [
    ['Distanz', formattedDistance + ' km', 'distance'],
    ['Zielzeit', duration(time), 'time'],
    ['Pace', duration(pace, true) + ' min/km', 'pace'],
    ['Geschwindigkeit', numberFormat.format(speed) + ' km/h', 'speed'],
  ];
  render(select('#tc-pace-result'), headlineText + '<dl class="tc-stats">' +
    stats.filter(([, , key]) => key !== mode).map(([label, value]) => stat(label, value)).join('') + '</dl>');
  select('#tc-rec').hidden = false;
  showRecommendation();
  select('#tc-split-table').innerHTML = table('Zwischenzeiten pro Kilometer', ['Distanz', 'Abschnitt', 'Gesamtzeit'],
    splits(goal).map(([marker, section, cumulative]) => [distanceFormat.format(marker) + ' km', duration(section), duration(cumulative)]));
  select('#tc-splits').hidden = false;
}, {initial: true, fail: clearPace});

paceForm.addEventListener('input', () => {
  updateFields();
  clearPace();
  paceForm.querySelector('.tc-error').hidden = true;
});

formAction(profileForm, fields => {
  if (!fields.level.value) throw new Error('Wähle deine Lauferfahrung, damit wir die Voraussetzungen einordnen können.');
  profile = {
    pb: fields.time.value.trim() ? readRace(fields) : null,
    weeks: decimal(fields.weeks.value, 1, 104, 'Vorbereitungswochen', true),
    days: decimal(fields.days.value, 1, 7, 'Lauftage pro Woche', true),
    weekly: decimal(fields.weekly.value, 0, 250, 'Laufkilometer pro Woche'),
    easy: decimal(fields.easy.value, 0, 150, 'Längster lockerer Lauf'),
    level: Number(fields.level.value),
    endurance: Number(fields.endurance.value),
  };
  if (profile.easy > profile.weekly) throw new Error('Der längste lockere Lauf kann beim aktuellen Training nicht länger als der Wochenumfang sein. Prüfe beide Werte.');
  profileDetails.open = false;
  showRecommendation();
}, {fail: () => { profile = null; showRecommendation(); }});

profileForm.addEventListener('input', () => {
  if (!profile) return;
  profile = null;
  showRecommendation();
});

select('#tc-example').addEventListener('click', () => {
  const fields = paceForm.elements;
  fields.mode.value = 'pace';
  fields.distance.value = '10';
  fields.time.value = '50:00';
  updateFields();
  paceForm.requestSubmit();
  const sample = {distance:'10', time:'52:00', weeks:'20', days:'4', weekly:'24', easy:'11', level:'2'};
  for (const [key, value] of Object.entries(sample)) profileForm.elements[key].value = value;
  profileForm.requestSubmit();
});
recipe.addEventListener('click', event => {
  if (!event.target.closest('[data-profile-open]')) return;
  profileDetails.open = true;
  profileForm.elements.distance.focus();
});

function showRaceInputs(kind, calculate, display) {
  const form = select('#tc-' + kind + '-form');
  const output = select('#tc-' + kind + '-result');
  const use = select('[data-use="' + kind + '"]');
  const clear = () => {
    availableRaces[kind] = null;
    use.hidden = true;
    output.innerHTML = '<p class="tc-caption">Ergebnis</p><p>Berechne deine neuen Eingaben.</p>';
  };
  formAction(form, fields => {
    const race = readRace(fields);
    const result = calculate(race);
    render(output, display(race, result));
    availableRaces[kind] = race;
    use.hidden = false;
  }, {initial: true, fail: clear});
  form.addEventListener('input', clear);
  use.addEventListener('click', () => {
    const race = availableRaces[kind];
    if (!race) return;
    profile = null;
    profileForm.elements.distance.value = String(race.km);
    profileForm.elements.time.value = duration(race.time);
    if (!goal) paceForm.requestSubmit();
    showRecommendation();
    profileDetails.open = true;
    activateTab(tabs[0], true);
    if (goal) profileForm.elements.weeks.focus();
  });
}

function trainingRange(low, high) {
  if (low === null) return '—';
  const first = duration(Math.floor(low / 5) * 5, true);
  const last = duration(Math.ceil(high / 5) * 5, true);
  return '<span class="tc-numeric">' + first + '–' + last + '</span>';
}
showRaceInputs('training', trainingPaces, (race, rows) =>
  '<p class="tc-caption">Pace-Bereiche · min/km</p>' +
  table('Geschätzte Trainingspace-Bereiche', ['Training', 'min/km'], rows.map(([name, low, high, note]) =>
    [name + '<small>' + note + '</small>', trainingRange(low, high)])) +
  '<p class="tc-result-note">Richtwerte aus ' + matchDistance(race.km) + ' in ' + duration(race.time) + '.</p>');

const intervalForm = select('#tc-interval-form');
const intervalOutput = select('#tc-interval-result');
const clearIntervals = () => {intervalOutput.innerHTML = '<p class="tc-caption">Ergebnis</p><p>Berechne deine neuen Eingaben.</p>';};
formAction(intervalForm, fields => {
  const pace = parseDuration(fields.pace.value, true);
  const rows = intervalTimes(pace);
  const which = rows.findIndex(row => row.metres === Number(fields.namedItem('length').value));
  const chosen = rows[which];
  const speed = numberFormat.format(3600 / pace) + ' km/h';
  render(intervalOutput, headline('Zielzeit für ' + chosen.metres + ' m', duration(chosen.seconds), 'pro Wiederholung') +
    '<dl class="tc-stats">' + stat('Laufband', speed) + stat('Pace', duration(pace, true) + ' min/km') +
    '</dl>' + table('Zielzeiten je Intervall', ['Intervall', 'Zielzeit'],
      rows.map(row => [row.metres + ' m', duration(row.seconds)]), which));
}, {initial: true, fail: clearIntervals});
intervalForm.addEventListener('input', clearIntervals);
intervalForm.elements.namedItem('length').addEventListener('change', () => intervalForm.requestSubmit());

showRaceInputs('prediction', race => distances.map(([name, km]) => [name, raceRange(race, km)]), (race, rows) =>
  '<p class="tc-caption">Geschätzte Wettkampfzeiten</p>' +
  table('Übersicht der Wettkampfprognosen', ['Distanz', 'Zeit'], rows.map(([name, match]) => {
    if (!match.range) return [name + '<small>' + match.reason + '</small>', '—'];
    if (match.measured) return [name + '<small>Deine Referenz</small>', duration(race.time)];
    return [name, duration(Math.floor(match.range[0] / 60) * 60) + '–' + duration(Math.ceil(match.range[1] / 60) * 60)];
  })) + '<p class="tc-result-note">Die Spanne beschreibt das Modell. Lange Distanzen brauchen eine passende Ausdauerbasis.</p>');

const requestedTab = new Map([['#pace-rechner','pace'],['#trainingspace-rechner','training'],['#intervall-rechner','interval'],['#wettkampfprognose','prediction']]).get(location.hash);
const initialTab = requestedTab || root.dataset.initialTab;
if (initialTab) activateTab(tabs.find(tab => tab.dataset.tab === initialTab));
