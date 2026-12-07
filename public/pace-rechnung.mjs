const distances = [
  ['5 km', 5], ['10 km', 10], ['Halbmarathon', 21.0975],
  ['Marathon', 42.195], ['100 km Ultramarathon', 100],
];
const intervals = [200, 400, 600, 800, 1000, 1200, 1600];
const distanceFormat = new Intl.NumberFormat('de-CH', {maximumFractionDigits: 4});
const numberFormat = new Intl.NumberFormat('de-CH', {minimumFractionDigits: 1, maximumFractionDigits: 1});

function duration(seconds, pace = false) {
  const rounded = Math.round(seconds);
  const minutes = Math.floor(rounded / 60);
  const tail = String(rounded % 60).padStart(2, '0');
  if (pace || minutes < 60) return minutes + ':' + tail;
  return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + tail;
}

function parseDuration(raw, isPace = false) {
  const clean = raw.trim();
  const pattern = isPace ? /^\d{1,2}:[0-5]\d$/ : /^(?:\d{1,3}:[0-5]\d|\d{1,3}:[0-5]\d:[0-5]\d)$/;
  if (!pattern.test(clean)) throw new Error(isPace ? 'Gib die Pace als min:ss ein, zum Beispiel 5:30.' : 'Gib die Zeit als min:ss oder h:mm:ss ein, zum Beispiel 52:00 oder 1:45:00.');
  const seconds = clean.split(':').reduce((value, place) => value * 60 + Number(place), 0);
  if (seconds <= 0 || (!isPace && seconds > 72 * 3600)) throw new Error('Die Laufzeit muss grösser als null und höchstens 72 Stunden sein.');
  if (isPace) checkPace(seconds);
  return seconds;
}

function decimal(raw, min, max, title, whole = false) {
  if (!/^\d+(?:[.,]\d{1,4})?$/.test(String(raw).trim())) throw new Error(title + ': Gib eine gültige Zahl ein.');
  const value = Number(String(raw).replace(',', '.'));
  if (value < min || value > max || (whole && !Number.isInteger(value))) {
    throw new Error(title + ': Erlaubt sind ' + distanceFormat.format(min) + ' bis ' + distanceFormat.format(max) + (whole ? ' als ganze Zahl.' : '.'));
  }
  return value;
}

function checkPace(pace) {
  if (pace < 150 || pace > 1800) throw new Error('Die Pace muss zwischen 2:30 und 30:00 min/km liegen.');
}

function paceResult(mode, inputs) {
  const {knownKm, knownTime, knownPace} = inputs;
  const km = mode === 'distance' ? knownTime / knownPace : knownKm;
  const time = mode === 'time' ? km * knownPace : knownTime;
  const pace = time / km;
  if (km < 0.1 - 1e-9 || km > 250 + 1e-9) throw new Error('Die Distanz muss zwischen 0.1 und 250 km liegen.');
  if (time < 1 || time > 72 * 3600) throw new Error('Die berechnete Zeit muss zwischen einer Sekunde und 72 Stunden liegen.');
  checkPace(pace);
  return {km, time, pace, speed: 3600 / pace};
}

function splits(result) {
  const full = Math.floor(result.km + 1e-9);
  const rows = Array.from({length: full}, (_, i) => [i + 1, result.pace, (i + 1) * result.pace]);
  if (result.km - full > 1e-8) rows.push([result.km, (result.km - full) * result.pace, result.time]);
  return rows;
}

function validateRace(km, time) {
  if (!distances.some(([, distance]) => distance === km)) throw new Error('Wähle eine der angebotenen Referenzdistanzen.');
  const pace = time / km;
  if (pace < (km === 100 ? 300 : 155) || pace > (km === 100 ? 1440 : 840)) {
    throw new Error('Diese Zeit liegt ausserhalb des Modellbereichs für die gewählte Wettkampfdistanz. Prüfe die Zeit und das Format.');
  }
  return {km, time};
}

function riegel(race, km, exponent) {
  return race.time * (km / race.km) ** exponent;
}

function raceRange(race, km) {
  if (race.km === km) return {range: [race.time, race.time], measured: true};
  if (race.km > 42.195 || km > 42.195) return {reason: 'Für diese Distanzkombination gibt es keine Ultra-Hochrechnung.'};
  if (km === 42.195 && race.km < 10) return {reason: 'Für Marathon mindestens eine aktuelle 10-km-Zeit verwenden, besser Halbmarathon.'};
  const exponents = km === 42.195 ? [1.08, 1.13] : [1.06, 1.08];
  return {range: exponents.map(k => riegel(race, km, k)).sort((a, b) => a - b)};
}

function trainingPaces(race) {
  if (race.km > 42.195) throw new Error('Für Trainingspaces eignet sich eine aktuelle Bestzeit von 5 km bis Marathon. Eine Ultra-Zeit hängt stark von Strecke, Verpflegung und Pausen ab.');
  // Riegel inverted: distance covered at a given race duration.
  const equivalentPace = seconds => seconds / (race.km * (seconds / race.time) ** (1 / 1.07));
  const threshold = equivalentPace(3600);
  const marathon = raceRange(race, 42.195);
  return [
    ['Regeneration', threshold / 0.76, threshold / 0.67, 'Sehr locker, volle Sätze.'],
    ['Easy Pace', threshold / 0.86, threshold / 0.76, 'Locker, im Gesprächstempo.'],
    ['Longrun', threshold / 0.84, threshold / 0.74, 'Ruhiges Tempo für längere Läufe.'],
    marathon.range
      ? ['Marathonpace', marathon.range[0] / 42.195, marathon.range[1] / 42.195, marathon.measured ? 'Aus deiner Marathonzeit.' : 'Nur bei passender Langstreckenausdauer.']
      : ['Marathonpace', null, null, 'Für eine Schätzung mindestens eine aktuelle 10-km-Zeit verwenden.'],
    ['Schwelle · Threshold', equivalentPace(2700), threshold, 'Zügig und kontrolliert.'],
    ['VO₂max', equivalentPace(600), equivalentPace(840), 'Orientierung für kurze, harte Belastungen.'],
    ['Intervallpace', equivalentPace(720), equivalentPace(1200), 'Richtwert für längere aerobe Wiederholungen.'],
  ];
}

function intervalTimes(pace) {
  checkPace(pace);
  return intervals.map(metres => ({metres, seconds: pace * metres / 1000}));
}

const enduranceRequired = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 1, 3, 4, 5];

const planRules = [
  {level: 0, easy: 0, weekly: 0, faster: .15},
  {level: 1, easy: 5, weekly: 12, faster: .10},
  {level: 2, easy: 5, weekly: 22, faster: .06},
  {level: 0, easy: 5, weekly: 9, faster: .12},
  {level: 2, easy: 10, weekly: 16, faster: .09},
  {level: 2, easy: 10, weekly: 24, faster: .06},
  {level: 1, easy: 10, weekly: 18, faster: .09},
  {level: 2, easy: 12, weekly: 22, faster: .07},
  {level: 2, easy: 15, weekly: 28, faster: .05},
  {level: 1, easy: 15, weekly: 24, faster: .06},
  {level: 2, easy: 17, weekly: 30, faster: .05},
  {level: 3, easy: 20, weekly: 38, faster: .04},
  {level: 3, easy: 22, weekly: 35, faster: .04},
  {level: 3, easy: 25, weekly: 45, faster: .03},
  {level: 3, easy: 28, weekly: 55, faster: .02},
];

function recommend(catalog, goal, profile) {
  const tolerance = Math.max(1, goal.time * 0.005);
  const byDistance = catalog.map((plan, i) => ({plan, rules: planRules[i], i}))
    .filter(({plan}) => Math.abs(goal.km - plan.km) < 0.005);
  if (!byDistance.length) return {reason: 'Für ' + distanceFormat.format(goal.km) + ' km gibt es keinen fertigen Plan im Katalog.'};
  const candidates = byDistance.filter(({plan}) => plan.seconds >= goal.time - tolerance && plan.seconds <= goal.time * 1.12)
    .sort((a, b) => Math.abs(a.plan.seconds - goal.time) - Math.abs(b.plan.seconds - goal.time));
  if (!candidates.length) return {reason: 'Kein verfügbarer Plan liegt nahe genug an deiner Zielzeit, ohne ein schnelleres Ziel vorzugeben.'};
  if (!profile) return {pending: true, reason: 'Ergänze deine Ausgangslage, damit wir die Zielzeit und Voraussetzungen prüfen können.'};
  const reasons = [];
  for (const {plan, rules, i} of candidates) {
    if (profile.weeks < plan.weeks) { reasons.push('Der nächstliegende Plan dauert ' + plan.weeks + ' Wochen. Du hast ' + profile.weeks + ' Wochen.'); continue; }
    if (profile.days < plan.minDays) { reasons.push('Der nächstliegende Plan braucht mindestens ' + plan.minDays + ' Lauftage pro Woche.'); continue; }
    if (profile.level < rules.level || profile.easy < rules.easy || profile.weekly < rules.weekly || profile.endurance < enduranceRequired[i]) {
      reasons.push('Deine aktuelle Laufbasis reicht nach der vorsichtigen Prüfung noch nicht für die Anforderungen des nächstliegenden Plans.');
      continue;
    }
    const pb = profile.pb;
    if (!pb) {
      if (i !== 0) { reasons.push('Für diesen Plan brauche ich eine aktuelle Wettkampfzeit, um den Zeitsprung einzuschätzen.'); continue; }
      return {plan, reason: 'Der Einstieg ist auch ohne strukturierte Laufbasis möglich. Du hast genug Wochen und Lauftage für den Plan. Die 30 Minuten bleiben ein Ziel, das sich erst im Training einordnen lässt.'};
    }
    if ((plan.km === 100 && pb.km !== 100) || (plan.km === 42.195 && (pb.km < 21.0975 || pb.km > 42.195)) ||
        (plan.km === 21.0975 && (pb.km < 10 || pb.km > 42.195))) {
      reasons.push('Für diese Zielzeit brauche ich eine vergleichbare Bestzeit auf einer längeren Distanz.');
      continue;
    }
    const basis = raceRange(pb, plan.km);
    if (!basis.range) { reasons.push('Die gewählte Bestzeit lässt sich dafür nicht zuverlässig einordnen.'); continue; }
    const baseline = basis.range[1];
    const improvement = (baseline - plan.seconds) / baseline;
    if (improvement > rules.faster || improvement < -0.07) {
      reasons.push(improvement > 0 ? 'Der nötige Zeitsprung ist gemessen an deiner Bestzeit zu gross.' : 'Du bist laut deiner aktuellen Leistung bereits deutlich schneller als die Planzielzeit.');
      continue;
    }
    const start = basis.measured ? 'Deine aktuelle Bestzeit' : 'Deine vorsichtig übertragene Wettkampfzeit';
    const context = start + ' von ' + duration(baseline) + ' liegt im plausiblen Bereich. ' + plan.weeks + ' Wochen, verfügbare Lauftage und deine Laufbasis passen.';
    const slower = plan.seconds > goal.time + tolerance;
    return {plan, intermediate: slower, reason: context + (slower ? ' Die langsamere Planzielzeit ist ein mögliches Zwischenziel.' : '')};
  }
  return {reason: reasons[0] || 'Deine Angaben ergeben noch keine passende Zuordnung.'};
}

export { distances, distanceFormat, numberFormat, duration, parseDuration, decimal, paceResult, splits, validateRace, raceRange, trainingPaces, intervalTimes, recommend };
