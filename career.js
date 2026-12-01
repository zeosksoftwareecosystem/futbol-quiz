/* ============ KARYERA YOLU İLƏ ============
   Futbolçunun klubları sıra ilə (emblem + ad) göstərilir, oyunçu futbolçunu tapır.
   Xal: ipucusuz 10, ipucu ilə (ölkə, mövqe, təvəllüd) 5. */
(function(){
  const POINTS = [10, 5];
  const ROUNDS_N = 10;
  let C = null;
  const $ = id => document.getElementById(id);

  /* ---- Klub emblemi: yüklənmiş loqo, yoxdursa öz nişanımız ---- */
  function hash(s){ let h = 0; for(const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h; }
  function initials(name){
    const w = name.replace(/[()]/g, '').split(/[\s\-]+/).filter(x => x && !/^(FC|SC|AC|CF|SK|FK|de|del|da|do|la)$/i.test(x));
    if(w.length === 1) return w[0].slice(0, 3).toUpperCase();
    return w.slice(0, 3).map(x => x[0]).join('').toUpperCase();
  }
  function fallbackBadge(name){
    const h = hash(name), hue = h % 360, hue2 = (hue + 40 + (h >> 8) % 140) % 360;
    const ini = initials(name);
    const fs = ini.length > 2 ? 15 : 19;
    return `<svg viewBox="0 0 60 70" aria-hidden="true">
      <path d="M30 2 L56 10 V34 C56 52 44 63 30 68 C16 63 4 52 4 34 V10 Z" fill="hsl(${hue} 55% 38%)" stroke="hsl(${hue2} 70% 70%)" stroke-width="3"/>
      <path d="M30 2 L56 10 V22 H4 V10 Z" fill="hsl(${hue2} 60% 55%)" opacity=".85"/>
      <text x="30" y="47" text-anchor="middle" font-family="'Big Shoulders Display',system-ui,sans-serif" font-weight="900" font-size="${fs}" fill="#fff">${ini}</text>
    </svg>`;
  }
  function badgeHTML(club){
    const B = window.BADGES || {};
    const src = B[club];
    const attr = club.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    return src ? `<img src="${src}" alt="" loading="lazy" data-club="${attr}" onerror="this.outerHTML=window.__fb(this.dataset.club)">` : fallbackBadge(club);
  }
  window.__fb = fallbackBadge;

  function parseStep(raw){
    const m = raw.match(/^(.*?)\s*\(icarə\)\s*$/);
    const name = (m ? m[1] : raw).trim();
    return { name, loan: !!m };
  }

  /* ---- Oyun ---- */
  window.startCareer = function(){
    const pool = window.catPool ? catPool('career') : PLAYERS.filter(p => p.clubs && p.clubs.length >= 2);
    C = { players: shuffle(pool).slice(0, Math.min(ROUNDS_N, pool.length)), round: 1, score: 0, hint: 0, over: false, history: [] };
    state = { mode: 'career', players: C.players, scores: [0, 0], history: [] };
    showScreen('careerScreen');
    showCareerPlayer();
  };

  function cur(){ return C.players[C.round - 1]; }

  // Səhifə yenidən yüklənəndə oyunu bərpa etmək üçün
  window.careerSnapshot = () => (C && !(state && state.online)) ? { ...C, players: C.players.map(p => p.name), msg: [$('cMsg').textContent, $('cMsg').className] } : null;
  window.careerRestore = function(s){
    const players = s.players.map(n => PLAYERS.find(p => p.name === n)).filter(Boolean);
    if(players.length !== s.players.length) return false;
    C = { ...s, players };
    state = { mode: 'career', players, scores: [0, 0], history: [] };
    showScreen('careerScreen');
    showCareerPlayer(true);
    if(s.msg){ $('cMsg').textContent = s.msg[0]; $('cMsg').className = s.msg[1]; }
    if(C.over){
      $('cIn').disabled = true; $('cCheck').disabled = true;
      $('cHint').style.display = 'none';
      const n = $('cNext'); n.style.display = '';
      n.textContent = C.round >= C.players.length ? '🏁 Nəticəyə bax' : 'Növbəti futbolçu ▶';
    }
    return true;
  };

  function showCareerPlayer(keep){
    if(!keep){ C.hint = 0; C.over = false; C.pts = 0; }
    $('cRound').textContent = C.round; $('cTotal').textContent = C.players.length;
    $('cScore').textContent = C.score;
    renderPath(cur());
    const inp = $('cIn'); inp.value = ''; inp.disabled = false; $('cCheck').disabled = false;
    $('cMsg').textContent = ''; $('cMsg').className = 'msg';
    renderHints();
    $('cHint').style.display = ''; $('cNext').style.display = 'none';
    inp.focus();
  }

  // Karyera yolunu çək (onlayn rejim də istifadə edir)
  function renderPath(p){
    const path = $('cPath'); path.innerHTML = '';
    p.clubs.forEach((raw, i) => {
      const s = parseStep(raw);
      if(i > 0){ const a = document.createElement('div'); a.className = 'c-arrow'; a.textContent = '➜'; a.style.animationDelay = (i * 0.12 - 0.06) + 's'; path.appendChild(a); }
      const d = document.createElement('div');
      d.className = 'c-step'; d.style.animationDelay = (i * 0.12) + 's';
      d.innerHTML = `<div class="c-badge">${badgeHTML(s.name)}</div><span>${s.name}</span>${s.loan ? '<small>icarə</small>' : ''}`;
      path.appendChild(d);
    });
  }
  window.careerRenderPath = renderPath;

  function renderHints(){
    const p = cur(), box = $('cHints');
    const rows = [];
    if(C.hint >= 1 || C.over) rows.push(`<div class="kv"><span>Milli komanda:</span><b>${p.nation}</b></div><div class="kv"><span>Mövqe:</span><b>${p.pos}</b></div><div class="kv"><span>Təvəllüd:</span><b>${birth(p.dob)}</b></div>`);
    box.innerHTML = rows.join('');
    box.style.display = rows.length ? '' : 'none';
    $('cWorth').textContent = C.over ? '—' : POINTS[C.hint];
    $('cHint').textContent = C.hint < 1 ? '💡 İpucu al: ölkə, mövqe, təvəllüd (5 xala düşür)' : '🏳️ Təslim ol';
  }

  window.careerGuess = function(){
    if(window.onlineCareerAct && onlineCareerAct('guess', $('cIn').value)) return;
    if(!C || C.over) return;
    const inp = $('cIn'); if(!inp.value.trim()) return;
    if(isCorrect(inp.value, cur())){
      C.pts = POINTS[C.hint]; C.score += C.pts;
      $('cScore').textContent = C.score;
      showCMsg(`✅ Düzdür! ${cur().name} — +${C.pts} xal`, 'correct');
      endCareerRound();
    } else {
      showCMsg('❌ Səhvdir. Yenidən yoxla və ya ipucu al.', 'wrong');
      inp.select();
    }
  };

  window.careerHint = function(){
    if(window.onlineCareerAct && onlineCareerAct('next')) return;
    if(!C || C.over) return;
    if(C.hint < 1){ C.hint++; renderHints(); $('cIn').focus(); return; }
    showCMsg(`🏳️ Cavab: ${cur().name}`, 'info');
    endCareerRound();
  };

  function endCareerRound(){
    C.over = true;
    C.history.push({ name: cur().name, pts: [C.pts || 0, 0] });
    $('cIn').disabled = true; $('cCheck').disabled = true;
    renderHints();
    $('cHint').style.display = 'none';
    const n = $('cNext'); n.style.display = '';
    n.textContent = C.round >= C.players.length ? '🏁 Nəticəyə bax' : 'Növbəti futbolçu ▶';
    n.focus();
  }

  window.careerNext = function(){
    if(window.onlineCareerAct && onlineCareerAct('ready')) return;
    if(C.round >= C.players.length) return careerEnd();
    C.round++; showCareerPlayer();
  };

  function careerEnd(){
    const max = C.players.length * 10;
    const best = Math.max(C.score, +localStorageGet('fq_best_career') || 0);
    localStorageSet('fq_best_career', best);
    $('resIcon').textContent = C.score >= max * 0.7 ? '🏆' : C.score >= max * 0.4 ? '⚽' : '🙂';
    $('resTitle').textContent = `${C.score} / ${max} xal`;
    $('resSub').textContent = `Karyera yolu · Rekordun: ${best} xal`;
    $('resScores').innerHTML = '';
    $('history').innerHTML = C.history.map((h, i) => `<div><span>${i + 1}. ${h.name}</span><span>+${h.pts[0]}</span></div>`).join('');
    showScreen('resultScreen');
  }

  function showCMsg(t, type){ const m = $('cMsg'); m.textContent = t; m.className = 'msg ' + type; }

  // autocomplete
  const inpInit = () => { const i = $('cIn'); if(i && !i.dataset.ac){ i.dataset.ac = 1; setupAutocomplete(i, () => window.careerGuess()); } };
  inpInit();

  // "Yenidən oyna" karyera rejimində karyera oyununu başlatsın
  const _again = window.playAgain;
  window.playAgain = function(){ if(state && state.mode === 'career') return startCareer(); return _again(); };
})();
