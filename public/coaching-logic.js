import {packages} from './coaching-packages.js';
export {packages};
export const sports = {
  laufen:'Laufen', schwimmen:'Schwimmen', rennrad:'Rennrad', triathlon:'Triathlon',
  kraft:'Krafttraining', hybrid:'Hybrid Training', andere:'Andere Sportart', ohne:'Kein Sport · nur Ernährung'
};
export const goals = ['Erster Wettkampf','Neue Bestzeit','Ausdauer verbessern','Schwimmleistung verbessern','Radleistung verbessern','Kraft steigern','Muskelaufbau','Kraft und Ausdauer kombinieren','Gewicht verändern','Mein volles Potenzial ausschöpfen','Individuelles Ziel'];
export const levels = ['Anfänger','Fortgeschritten','Ambitionierter Athlet','Wettkampfsportler','Noch kein Training'];
export const support = {
  Basic:'Individuelles Ausdauertraining', Kraftplan:'Individuelles Krafttraining',
  'Basic Plus':'Ausdauer und Kraft', Ernährung:'Ausschliesslich Ernährung',
  Premium:'Ausdauer, Kraft und Ernährung', 'Noch offen':'Noch unsicher oder andere Kombination'
};
const prompts = {
  laufen:['Laufumfang pro Woche','Bestzeiten','Geplante Laufdistanz'],
  schwimmen:['Schwimmerfahrung','Schwimmumfang pro Woche','Disziplin oder Schwimmart','Zeit über 100 oder 400 m'],
  rennrad:['Radstunden pro Woche','FTP in Watt','Ziel auf dem Rennrad'],
  triathlon:['Triathlonerfahrung','Wettkampfdistanz','Triathlonziel'],
  kraft:['Krafterfahrung','Kraftentwicklung oder Muskelaufbau','Gym, zu Hause oder andere Ausstattung'],
  hybrid:['Kraft- und Ausdauerziele','Aktuelle Trainingswoche','Persönliche Priorität'],
  andere:['Welche Sportart?'], ohne:['Was möchtest du im Alltag verändern?']
};
export function questions(selected) {
  const keys = new Set(selected);
  if (keys.has('triathlon')) ['schwimmen','rennrad','laufen'].forEach(k=>keys.add(k));
  return [...keys].filter(k=>Object.hasOwn(prompts,k)).map(k=>[k,prompts[k]]);
}
export function recommend(selection, selected=[]) {
  const plan=packages.find(p=>p.name===selection);
  const disciplines=selected.filter(k=>['laufen','schwimmen','rennrad','triathlon'].includes(k));
  if (!plan || (['Basic','Basic Plus','Premium'].includes(selection) && selected.includes('andere') && !disciplines.length && !selected.includes('hybrid')))
    return {plan:null,reason:'Im Erstgespräch kläre ich mit dir, welche Betreuung zu deiner Sportart und deinen Zielen passt. Du musst dich jetzt noch nicht entscheiden.'};
  const sport=disciplines.map(k=>sports[k]).join(', ') || 'dein Ausdauertraining';
  return {plan,reason:{
    Basic:'Ich plane '+sport+' für dich. Auch mehrere Ausdauersportarten sind bereits enthalten.',
    'Basic Plus':'Du möchtest '+sport+' mit einem eigenen Kraftplan ergänzen. Ich stimme beide Trainingsbereiche aufeinander ab.',
    Premium:'Du wünschst dir Planung für Ausdauer und Kraft sowie persönliche Unterstützung bei deiner Ernährung.',
    Kraftplan:'Du möchtest gezielt an deiner Kraft arbeiten. Ich wähle die Übungen passend zu deiner Erfahrung und Ausstattung.',
    Ernährung:'Du möchtest ausschliesslich deine Ernährung angehen. Dieses Paket kannst du auch ohne Training buchen.'
  }[selection]};
}
