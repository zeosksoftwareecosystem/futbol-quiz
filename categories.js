/* ============ FUTBOLÇU KATEQORİYALARI ============
   Hər bölmədə (İpucuları ilə / Karyera yolu ilə) hansı futbolçuların olacağı seçilir.
   Açılışda hamısı seçilidir (qarışıq). "Hamısı" düyməsi bütün quşları götürür / qoyur. */
(function(){
  const CATS = [
    { id: 'az',     label: '🇦🇿 Azərbaycan' },
    { id: 'tr',     label: '🇹🇷 Türkiyə' },
    { id: 'dunya',  label: '🌍 Xarici' },
    { id: 'efsane', label: '🏛️ Əfsanələr' }
  ];
  const base = m => m === 'career' ? PLAYERS.filter(p => p.clubs && p.clubs.length >= 2) : PLAYERS;
  const allSet = () => new Set(CATS.map(c => c.id));
  const sel = { hint: allSet(), career: allSet() };

  window.catPool = function(m){ return base(m).filter(p => sel[m].has(p.group)); };

  function render(m, warn){
    const box = document.querySelector(`.cats[data-mode="${m}"]`); if(!box) return;
    const b = base(m);
    const all = CATS.every(c => sel[m].has(c.id));
    const n = catPool(m).length;
    box.innerHTML = `<div class="cats-title">Futbolçu kateqoriyaları</div><div class="cats-row">` +
      `<button type="button" class="chip chip-all ${all ? 'on' : ''}" data-all="1">🔀 Hamısı</button>` +
      CATS.map(c => {
        const k = b.filter(p => p.group === c.id).length;
        return `<label class="chip ${sel[m].has(c.id) ? 'on' : ''}"><input type="checkbox" data-cat="${c.id}" ${sel[m].has(c.id) ? 'checked' : ''}>${c.label} <em>${k}</em></label>`;
      }).join('') + `</div>` +
      `<div class="cats-info" ${(warn || !n) ? 'style="color:var(--red)"' : ''}>${n ? `Seçilib: <b>${n}</b> futbolçu` : 'Ən azı bir kateqoriya seç'}</div>`;
    box.querySelectorAll('input[data-cat]').forEach(inp => inp.onchange = () => {
      if(inp.checked) sel[m].add(inp.dataset.cat); else sel[m].delete(inp.dataset.cat);
      changed(m);
    });
    box.querySelector('[data-all]').onclick = () => {
      sel[m] = CATS.every(c => sel[m].has(c.id)) ? new Set() : allSet();
      changed(m);
    };
  }
  function changed(m){ render(m); if(m === 'hint' && window.updatePoolInfo) updatePoolInfo(); }

  // Heç nə seçilməyibsə oyunu başlatma
  function guard(m, fn){
    return function(...a){
      if(!catPool(m).length){ render(m, true); const b = document.querySelector(`.cats[data-mode="${m}"]`); if(b) b.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      return fn.apply(this, a);
    };
  }
  window.startGame = guard('hint', window.startGame);
  window.startCareer = guard('career', window.startCareer);
  const _om = window.onlineMenu;
  if(_om) window.onlineMenu = function(m){ return guard(m === 'career' ? 'career' : 'hint', _om).call(this, m); };

  render('hint'); render('career');
})();
