export function buildTree(el, root, onPick) {
  const rows = new Map();
  const make = obj => {
    const label = document.createElement('span');
    label.className = obj.isBone ? 'node bone' : 'node';
    label.textContent = obj.name || obj.type;
    if (obj.isBone) {
      label.onclick = e => { e.preventDefault(); onPick(obj); };
      rows.set(obj, label);
    }
    if (!obj.children.length) {
      const div = document.createElement('div');
      div.className = 'leaf';
      div.append(label);
      return div;
    }
    const details = document.createElement('details');
    details.open = true;
    const summary = document.createElement('summary');
    summary.append(label);
    details.append(summary, ...obj.children.map(make));
    return details;
  };
  el.replaceChildren(make(root));
  return bone => {
    rows.forEach(row => row.classList.remove('sel'));
    const row = rows.get(bone);
    if (!row) return;
    row.classList.add('sel');
    for (let n = row.parentElement; n && n !== el; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true;
    row.scrollIntoView({ block: 'nearest' });
  };
}
