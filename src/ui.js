// Interface only: workspaces, panel sizes, theme, search. Settings persist in localStorage.
const root = document.documentElement;
const saved = JSON.parse(localStorage.getItem('ui') || '{}');
const save = () => localStorage.setItem('ui', JSON.stringify(saved));
const limits = { '--left': [160, () => innerWidth * 0.3], '--right': [200, () => innerWidth * 0.3], '--tl': [90, () => innerHeight * 0.5] };
const clamp = (key, v) => Math.min(limits[key][1](), Math.max(limits[key][0], v));

function apply() {
  root.dataset.theme = saved.theme || 'dark';
  for (const key in limits) {
    if (saved[key]) root.style.setProperty(key, `${clamp(key, saved[key])}px`);
    else root.style.removeProperty(key);
  }
  const ws = saved.ws || 'anim';
  document.querySelectorAll('[data-ws]').forEach(b => b.classList.toggle('on', b.dataset.ws === ws));
  document.querySelectorAll('[data-for]').forEach(el => { el.hidden = el.dataset.for !== ws; });
  document.querySelector('footer').hidden = ws !== 'anim';
}

document.querySelectorAll('[data-ws]').forEach(b => { b.onclick = () => { saved.ws = b.dataset.ws; save(); apply(); }; });
document.getElementById('theme').onclick = () => { saved.theme = saved.theme === 'light' ? 'dark' : 'light'; save(); apply(); };
document.getElementById('layout').onclick = () => { for (const key in limits) delete saved[key]; save(); apply(); };
document.querySelectorAll('.grip').forEach(grip => {
  const key = grip.dataset.size;
  grip.onpointerdown = e => grip.setPointerCapture(e.pointerId);
  grip.onpointermove = e => {
    if (!grip.hasPointerCapture(e.pointerId)) return;
    const box = grip.parentElement.getBoundingClientRect();
    saved[key] = clamp(key, key === '--left' ? e.clientX : key === '--right' ? innerWidth - e.clientX : box.bottom - e.clientY);
    apply();
  };
  grip.onpointerup = save;
});
document.getElementById('search').oninput = e => {
  const text = e.target.value.toLowerCase();
  document.querySelectorAll('#tree .node').forEach(n => n.classList.toggle('dimmed', !n.textContent.toLowerCase().includes(text)));
};
apply();
