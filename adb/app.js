let token = '', initialized = false;
const form = document.querySelector('#config');
for (let h = 7; h <= 21; h++) form.elements.start.add(new Option(`${h}:00–${h+1}:00`, h));
function config() {
  const c = Object.fromEntries(new FormData(form));
  for (const k of ['court', 'start', 'weekday', 'ceiling', 'release_grace', 'swipe_seconds']) c[k] = Number(c[k]);
  return c;
}
async function refresh() {
  try {
    const s = await (await fetch('/api/state')).json(); token = s.token;
    if (!initialized) {
      let saved = {}; try { saved = JSON.parse(localStorage.getItem('qyd-config') || '{}'); } catch {}
      for (const [k,v] of Object.entries({...s.defaults,...saved})) if (form.elements[k]) form.elements[k].value = v;
      if (!form.elements.adb.value || !form.elements.serial.value) form.querySelector('details').open = true;
      const tomorrow = new Date(Date.parse(s.now) + 86400000);
      document.querySelector('#when').value = new Date(tomorrow.getTime()+8*3600000).toISOString().slice(0,10)+'T00:00:00';
      initialized = true;
    }
    document.querySelector('#status').textContent = s.stage;
    document.querySelector('#logs').textContent = s.logs.join('\n') || 'No run yet.';
    document.querySelector('#snapshot').hidden = !s.screenshot;
    document.querySelector('#snapshot').href = '/latest.png?t='+Date.now();
    for (const id of ['probe','dry','book','schedule']) document.getElementById(id).disabled = s.running;
    for (const el of form.elements) if (el.name) el.disabled = s.running;
    document.querySelector('#stop').disabled = !s.running;
  } catch { document.querySelector('#status').textContent = 'Local service disconnected. Check the phone for any pending order.'; }
}
async function post(path, body) {
  document.querySelector('#error').textContent = '';
  try {
    const r = await fetch(path, {method:'POST',headers:{'Content-Type':'application/json','X-Session-Token':token},body:JSON.stringify(body)});
    const data = await r.json(); if (!r.ok) throw Error(data.error);
    await refresh();
  } catch (e) { document.querySelector('#error').textContent = e.message; }
}
for (const mode of ['probe','dry','book','schedule']) document.getElementById(mode).onclick = () => {
  if (!form.reportValidity()) return;
  const c = config(); localStorage.setItem('qyd-config', JSON.stringify(c));
  post('/api/start', {mode,config:c,when:document.querySelector('#when').value});
};
document.querySelector('#stop').onclick = () => post('/api/stop', {});
refresh(); setInterval(refresh, 750);
