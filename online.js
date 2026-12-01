/* Onlayn 2 nəfərlik rejim (PeerJS, hesab/server lazım deyil).
   Host oyunu idarə edir, qonaq cavabını göndərir; host vəziyyəti hər dəyişiklikdən sonra qonağa yayır. */
(function(){
  let peer = null, conn = null, role = null, active = false;
  const $ = id => document.getElementById(id);
  const setStatus = t => { $('onlineStatus').textContent = t; };

  /* ---------- Lobi ---------- */
  window.onlineMenu = function(){
    cleanup();
    $('onlineCode').value = '';
    $('onlineCodeShow').textContent = '';
    setStatus('');
    if(typeof Peer === 'undefined'){ setStatus('PeerJS yüklənmədi. İnternet bağlantısını yoxla.'); }
    showScreen('onlineScreen');
  };

  function cleanup(){
    active = false; role = null;
    try{ if(conn) conn.close(); }catch(e){}
    try{ if(peer) peer.destroy(); }catch(e){}
    conn = null; peer = null;
  }

  window.onlineHost = function(){
    cleanup();
    if(typeof Peer === 'undefined') return setStatus('PeerJS yüklənmədi.');
    role = 'host';
    const code = String(Math.floor(1000 + Math.random()*9000));
    setStatus('Otaq yaradılır...');
    peer = new Peer('fqz-' + code);
    peer.on('open', () => {
      $('onlineCodeShow').textContent = code;
      setStatus('Kodu digər telefonda yazın. Gözləyirəm...');
    });
    peer.on('error', e => {
      if(e.type === 'unavailable-id') return onlineHost();
      setStatus('Xəta: ' + e.type);
    });
    peer.on('connection', c => {
      if(conn){ c.close(); return; }
      conn = c; wire(c);
      c.on('open', () => startOnlineGame());
    });
  };

  window.onlineJoin = function(){
    const code = $('onlineCode').value.trim();
    if(!/^\d{4}$/.test(code)) return setStatus('4 rəqəmli kodu yaz.');
    cleanup();
    if(typeof Peer === 'undefined') return setStatus('PeerJS yüklənmədi.');
    role = 'guest';
    setStatus('Qoşulur...');
    peer = new Peer();
    peer.on('error', e => setStatus(e.type === 'peer-unavailable' ? 'Belə otaq tapılmadı.' : 'Xəta: ' + e.type));
    peer.on('open', () => {
      conn = peer.connect('fqz-' + code, { reliable: true });
      wire(conn);
      conn.on('open', () => setStatus('Qoşuldu. Hostun oyunu başlatmasını gözləyin...'));
    });
  };

  function wire(c){
    c.on('data', onMessage);
    c.on('close', () => {
      if(!active && !role) return;
      const was = active;
      cleanup();
      if(was){ alert('Rəqib oyundan ayrıldı.'); showScreen('startScreen'); }
      else setStatus('Bağlantı kəsildi.');
    });
  }
  const send = m => { try{ if(conn && conn.open) conn.send(m); }catch(e){} };

  /* ---------- Qonaq tərəfi ---------- */
  function guestStart(order){
    active = true;
    state = {
      mode: 'multi', online: true,
      players: order.map(n => PLAYERS.find(p => p.name === n)).filter(Boolean),
      currentRound: 1, currentPlayer: null, scores: [0,0], clueIdx: 0, roundOver: false,
      multiAnswered: [false,false], lockedThisClue: [false,false], roundPoints: [0,0], history: []
    };
    $('roundTotal').textContent = state.players.length;
    $('s2').style.display = '';
    $('s1label').textContent = 'Oyunçu 1';
    buildGuessArea();
    localLayout();
    showScreen('gameScreen');
  }

  function localLayout(){
    const rows = document.querySelectorAll('#guessArea .guess-row');
    if(rows.length === 2){
      rows[role === 'host' ? 1 : 0].style.display = 'none';
      const mine = rows[role === 'host' ? 0 : 1];
      const lab = mine.querySelector('label'); if(lab) lab.textContent = 'Sən (Oyunçu ' + (role === 'host' ? 1 : 2) + ')';
    }
  }

  function applySnap(s){
    if(role !== 'guest' || !state || !state.online) return;
    state.currentRound = s.round;
    state.currentPlayer = state.players[s.round - 1];
    state.clueIdx = s.clueIdx; state.roundOver = s.roundOver;
    state.multiAnswered = s.multi; state.lockedThisClue = s.locked;
    state.scores = s.scores; state.roundPoints = s.rp;
    $('roundNum').textContent = s.round;
    updateScores(); showClues(); setInputsEnabled();
    showMsg(s.msg.text, s.msg.type);
    $('btnNext').style.display = s.roundOver ? 'none' : '';
    $('btnNext').textContent = s.nextText;
    const c = $('btnContinue');
    c.style.display = s.roundOver ? '' : 'none';
    c.textContent = s.contText;
    const inp = $('in2');
    if(inp && !inp.disabled) inp.focus();
  }

  /* ---------- Host tərəfi ---------- */
  function startOnlineGame(){
    const names = pickOrder();
    active = true;
    send({ t: 'start', order: names.map(p => p.name) });
    const realPick = window.pickOrder;
    window.pickOrder = () => names;
    try{ startGame('multi'); } finally { window.pickOrder = realPick; }
    state.online = true;
    localLayout();
    broadcast();
  }

  function broadcast(){
    if(!active || role !== 'host' || !state || !state.currentPlayer) return;
    const m = $('msg');
    send({ t: 'snap', s: {
      round: state.currentRound, clueIdx: state.clueIdx, roundOver: state.roundOver,
      multi: state.multiAnswered, locked: state.lockedThisClue, scores: state.scores, rp: state.roundPoints,
      msg: { text: m.textContent, type: m.className.replace('msg', '').trim() },
      nextText: $('btnNext').textContent, contText: $('btnContinue').textContent
    }});
  }

  function onMessage(m){
    if(!m || !m.t) return;
    if(role === 'guest'){
      if(m.t === 'start') guestStart(m.order);
      else if(m.t === 'snap') applySnap(m.s);
      else if(m.t === 'end'){ state.scores = m.scores; state.history = m.history; _endGame(); }
    } else if(role === 'host' && active){
      if(m.t === 'guess' && typeof m.text === 'string'){
        $('in2').value = m.text.slice(0, 60);
        submitGuess2(1);
      } else if(m.t === 'next') nextClue();
      else if(m.t === 'cont') nextPlayer();
      else if(m.t === 'again') startOnlineGame();
    }
  }

  /* ---------- Mövcud funksiyaları sarmala ---------- */
  const _sg2 = submitGuess2, _next = nextClue, _cont = nextPlayer, _show = showPlayer,
        _end = endRound, _endGame = endGame, _back = backToStart, _again = playAgain;

  window.submitGuess2 = function(i){
    if(!active) return _sg2(i);
    if(role === 'guest'){
      const inp = $('in2'); const v = inp.value.trim();
      if(!v || inp.disabled) return;
      send({ t: 'guess', text: v }); inp.value = ''; return;
    }
    _sg2(i); broadcast();
  };
  window.nextClue = function(){
    if(active && role === 'guest') return send({ t: 'next' });
    _next(); if(active) broadcast();
  };
  window.nextPlayer = function(){
    if(active && role === 'guest') return send({ t: 'cont' });
    _cont(); if(active) broadcast();
  };
  window.showPlayer = function(){ _show(); if(active) broadcast(); };
  window.endRound = function(){ _end(); if(active) broadcast(); };
  window.endGame = function(){
    _endGame();
    if(active && role === 'host') send({ t: 'end', scores: state.scores, history: state.history });
  };
  window.backToStart = function(){ cleanup(); _back(); };
  window.playAgain = function(){
    if(active && role === 'guest') return send({ t: 'again' });
    if(active && role === 'host') return startOnlineGame();
    _again();
  };
})();
