const purposes = [
  {
    id: 'analytics',
    name: 'Statistik',
    description: 'Hilft uns zu verstehen, welche Seiten und Angebote genutzt werden. Wir erfassen dabei keine Namen oder Formularinhalte.',
    saveError: 'Die Statistik-Auswahl wurde nicht gespeichert.',
  },
  {
    id: 'marketing',
    name: 'Werbemessung',
    description: 'Misst den Erfolg unserer Werbung mit Meta. Meta erhält dabei Verbindungsdaten und Cookie-Kennungen sowie bei Käufen Betrag und Währung.',
    saveError: 'Die Werbe-Auswahl wurde nicht gespeichert. Die Werbemessung ist in diesem Browser ausgeschaltet.',
  },
];

export function mountPrivacySettings(services) {
  const trigger = document.querySelector('[data-privacy-settings]');
  if (!trigger) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'privacy-settings';
  dialog.className = 'privacy-dialog';
  dialog.setAttribute('aria-labelledby', 'privacy-settings-title');
  dialog.setAttribute('aria-describedby', 'privacy-settings-summary');
  dialog.innerHTML = `
    <div class="privacy-dialog-inner">
      <header class="privacy-dialog-header">
        <h2 id="privacy-settings-title">Datenschutzeinstellungen</h2>
        <button class="privacy-close" type="button" aria-label="Schliessen" autofocus>×</button>
      </header>
      <p id="privacy-settings-summary">Du entscheidest für beide Zwecke separat. Die Website ist auch ohne Zustimmung nutzbar.</p>
      <div class="privacy-purposes">
        ${purposes.map(({id,name,description}) => `
          <div class="privacy-purpose">
            <div>
              <label for="privacy-${id}">${name}</label>
              <p id="privacy-${id}-description">${description}</p>
              <p class="privacy-unavailable" data-availability="${id}" hidden></p>
            </div>
            <div class="privacy-toggle">
              <input id="privacy-${id}" type="checkbox" role="switch" aria-describedby="privacy-${id}-description" disabled>
              <span data-state="${id}" aria-hidden="true">Aus</span>
            </div>
          </div>
        `).join('')}
      </div>
      <p class="privacy-feedback" role="status"></p>
      <div class="privacy-actions">
        <button type="button" data-save="deny">Alle ablehnen</button>
        <button type="button" data-save="selection">Auswahl speichern</button>
      </div>
      <a class="privacy-more" href="/datenschutz.html">Zur Datenschutzerklärung</a>
    </div>`;
  document.body.append(dialog);

  const close = dialog.querySelector('.privacy-close');
  const feedback = dialog.querySelector('.privacy-feedback');
  const actions = [...dialog.querySelectorAll('[data-save]')];
  const controls = purposes.map(purpose => ({
    ...purpose,
    input: dialog.querySelector('#privacy-' + purpose.id),
    status: dialog.querySelector('[data-state="' + purpose.id + '"]'),
    availability: dialog.querySelector('[data-availability="' + purpose.id + '"]'),
    state: null,
  }));
  let presented = false;
  let saving = false;
  let loading = false;

  function updateButtons() {
    const unavailable = !controls.some(({state}) => state?.available);
    for (const action of actions) action.disabled = loading || saving || unavailable;
    close.disabled = saving;
  }

  function render(control) {
    const {state,input,status,availability} = control;
    input.checked = state?.allowed === true;
    input.disabled = saving || loading || !state?.available;
    status.textContent = input.checked ? 'Ein' : 'Aus';
    availability.hidden = !state || state.available;
    availability.textContent = state?.note || 'Momentan nicht verfügbar.';
  }

  async function refresh() {
    loading = true;
    feedback.textContent = '';
    controls.forEach(render);
    updateButtons();
    await Promise.all(controls.map(async control => {
      try {
        control.state = await services[control.id].read();
      } catch {
        control.state = {available:false,allowed:false,note:'Die Einstellung konnte nicht geladen werden.'};
      }
    }));
    loading = false;
    controls.forEach(render);
    updateButtons();
  }

  function open() {
    presented = true;
    if (dialog.open) return;
    dialog.showModal();
  }

  trigger.addEventListener('click', () => {
    open();
    if (!loading) void refresh();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (saving) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    if (dialog.dataset.openedFrom === 'footer') trigger.focus({preventScroll:true});
    delete dialog.dataset.openedFrom;
  });
  trigger.addEventListener('click', () => { dialog.dataset.openedFrom = 'footer'; });

  for (const control of controls) {
    control.input.addEventListener('change', () => {
      control.status.textContent = control.input.checked ? 'Ein' : 'Aus';
      feedback.textContent = '';
    });
  }

  for (const action of actions) action.addEventListener('click', async () => {
    if (saving || loading) return;
    const disallowAll = action.dataset.save === 'deny';
    const changes = controls.flatMap(control => {
      if (!control.state?.available) return [];
      const allow = !disallowAll && control.input.checked;
      if (!control.state.needsChoice && control.state.allowed === allow) return [];
      return [{control,allow}];
    });
    saving = true;
    for (const control of controls) control.input.disabled = true;
    updateButtons();
    feedback.textContent = '';
    const results = await Promise.allSettled(changes.map(({control,allow}) =>
      services[control.id].save(allow ? 'allow' : 'deny')));
    const errors = [];
    for (const [index,result] of results.entries()) {
      const {control} = changes[index];
      if (result.status === 'fulfilled') {
        control.state = result.value;
        render(control);
      } else {
        errors.push(control.saveError);
      }
    }
    saving = false;
    for (const {input,state} of controls) input.disabled = !state?.available;
    updateButtons();
    if (errors.length) {
      feedback.textContent = errors.join(' ') + ' Bitte versuche es erneut.';
    } else {
      dialog.close();
    }
  });

  updateButtons();
  const isSettingsLink = () => ['#datenschutzeinstellungen', '#werbemessung'].includes(location.hash)
    && location.pathname !== '/datenschutz.html';
  addEventListener('hashchange', () => { if (isSettingsLink()) open(); });
  if (isSettingsLink()) open();
  void refresh().then(() => {
    if (!presented && controls.some(({state}) => state?.prompt)) open();
  });
}
