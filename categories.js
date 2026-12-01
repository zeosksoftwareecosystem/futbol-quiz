/* ============ FUTBOLÇU KATEQORİYALARI ============
   Hər bölmədə (İpucuları ilə / Karyera yolu ilə) oyunçu hansı kateqoriyaların olacağını seçir. */
(function(){
  const CATS = [
    { id: 'az',     label: '🇦🇿 Azərbaycan' },
    { id: 'tr',     label: '🇹🇷 Türkiyə' },
    { id: 'dunya',  label: '🌍 Xarici' },
    { id: 'efsane', label: '🏛️ Əfsanələr' }
  ];
  const KEY = m => 'fq_cats_' + m;
  const base = m => m === 'career' ? PLAYERS.filter(p => p.clubs && p.clubs.length >= 2) : PLAYERS;

  function load(m){
    try{ const v = JSON.parse(localStorage.getItem(KEY(m)) || 'null'); if(Array.isArray(v) && v.length) return new Set(v); }catch(e){}
    return new Set(CATS.map(c => c.id));
  }
  function save(m, set){ try{ localStorage.setItem(KEY(m), JSON.stringify([...set])); }catch(e){} }
  const sel = { hint: load('hint'), career: load('career') };

  window.catPool = function(m){ return base(m).filter(p => sel[m].has(p.group)); };

  function render(m){
    const box = document.querySelector(`.cats[data-mode="${m}"]`); if(!box) return;
    const b = base(m);
    const all = CATS.every(c => sel[m].has(c.id));
    box.innerHTML = `<div class="cats-title">Futbolçu kateqoriyaları</div><div class="cats-row">` +
      CATS.map(c => {
        const n = b.filter(p => p.group === c.id).length;
        return `<label class="chip ${sel[m].has(c.id) ? 'on' : ''}"><input type="checkbox" data-cat="${c.id}" ${sel[m].has(c.id) ? 'checked' : ''}>${c.label} <em>${n}</em></label>`;
      }).join('') +
      `<button type="button" class="chip chip-all ${all ? 'on' : ''}" data-all="1">🔀 Qarışıq (hamısı)</button></div>` +
      `<div class="cats-info">Seçilib: <b>${catPool(m).length}</b> futbolçu</div>`;
    box.querySelectorAll('input[data-cat]').forEach(inp => inp.onchange = () => {
      const id = inp.dataset.cat;
      if(inp.checked) sel[m].add(id);
      else if(sel[m].size > 1) sel[m].delete(id);
      else { inp.checked = true; flash(box); }
      save(m, sel[m]); render(m); if(m === 'hint' && window.updatePoolInfo) updatePoolInfo();
    });
    box.querySelector('[data-all]').onclick = () => {
      sel[m] = new Set(CATS.map(c => c.id)); save(m, sel[m]); render(m);
      if(m === 'hint' && window.updatePoolInfo) updatePoolInfo();
    };
  }
  function flash(box){
    const i = box.querySelector('.cats-info'); if(!i) return;
    i.textContent = 'Ən azı bir kateqoriya seçilməlidir'; i.style.color = 'var(--red)';
    setTimeout(() => render(box.dataset.mode), 1400);
  }

  render('hint'); render('career');
  window.renderCats = () => { render('hint'); render('career'); };
})();
