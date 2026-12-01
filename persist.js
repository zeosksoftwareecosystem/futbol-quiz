/* Telefon başqa proqrama keçəndə brauzer səhifəni bağlaya bilər.
   Səhifə gizlənəndə oyunun vəziyyəti saxlanılır, yenidən açılanda qaldığı yerdən davam edir. */
(function(){
  const KEY = 'fq_resume';
  const MAX_AGE = 30 * 60 * 1000; // 30 dəqiqə
  const $ = id => document.getElementById(id);
  const active = () => (document.querySelector('.screen.active') || {}).id;

  function snapshot(){
    const scr = active();
    if(scr === 'careerScreen' && window.careerSnapshot){
      const c = careerSnapshot(); return c ? { kind: 'career', c } : null;
    }
    if(scr === 'gameScreen' && state && !state.online && state.players){
      const m = $('msg');
      return { kind: 'hint', s: {
        mode: state.mode, players: state.players.map(p => p.name), currentRound: state.currentRound,
        scores: state.scores, clueIdx: state.clueIdx, roundOver: state.roundOver,
        multiAnswered: state.multiAnswered, lockedThisClue: state.lockedThisClue,
        roundPoints: state.roundPoints, history: state.history,
        msg: [m.textContent, m.className], next: $('btnNext').textContent
      }};
    }
    return null;
  }

  function save(){
    try{
      const snap = snapshot();
      if(snap){ snap.t = Date.now(); localStorage.setItem(KEY, JSON.stringify(snap)); }
      else localStorage.removeItem(KEY);
    }catch(e){}
  }
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden') save(); });
  window.addEventListener('pagehide', save);

  function restoreHint(s){
    const players = s.players.map(n => PLAYERS.find(p => p.name === n)).filter(Boolean);
    if(players.length !== s.players.length) return false;
    state = { ...s, players, currentPlayer: players[s.currentRound - 1] };
    delete state.msg; delete state.next;
    $('roundTotal').textContent = players.length;
    $('s2').style.display = s.mode === 'multi' ? '' : 'none';
    $('s1label').textContent = s.mode === 'multi' ? 'Oyunçu 1' : 'Xal';
    buildGuessArea();
    updateScores();
    $('roundNum').textContent = s.currentRound;
    showScreen('gameScreen');
    showClues(); setInputsEnabled();
    showMsg(s.msg[0], s.msg[1].replace('msg', '').trim());
    $('btnNext').textContent = s.next;
    $('btnNext').style.display = s.roundOver ? 'none' : '';
    const c = $('btnContinue');
    c.style.display = s.roundOver ? '' : 'none';
    c.textContent = s.currentRound >= players.length ? '🏁 Nəticəyə bax' : 'Növbəti futbolçu ▶';
    return true;
  }

  function restore(){
    let snap = null;
    try{ snap = JSON.parse(localStorage.getItem(KEY) || 'null'); localStorage.removeItem(KEY); }catch(e){}
    if(!snap || Date.now() - (snap.t || 0) > MAX_AGE) return false;
    try{
      if(snap.kind === 'career' && window.careerRestore) return careerRestore(snap.c);
      if(snap.kind === 'hint') return restoreHint(snap.s);
    }catch(e){ console.warn('bərpa alınmadı', e); }
    return false;
  }

  // Səhifə açılanda: əvvəlki oyun varsa davam et; bu sessiyada giriş artıq göstərilibsə onu keç
  const resumed = restore();
  let seen = false; try{ seen = sessionStorage.getItem('fq_intro_seen') === '1'; sessionStorage.setItem('fq_intro_seen', '1'); }catch(e){}
  if((resumed || seen || window.__onlineResumed) && window.closeIntro) closeIntro();
})();
