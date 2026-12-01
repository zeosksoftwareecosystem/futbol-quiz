/* Onlayn 2 nəfərlik rejim (PeerJS, hesab/server lazım deyil).
   Hər oyunçu eyni futbolçu üzərində öz tempi ilə oynayır: ipucunu özü açır, tapanda xalını alır,
   cavab yalnız bitirən oyunçuya göstərilir. Növbəti futbolçuya ikisi də "hazır" olanda keçilir.
   Host bütün vəziyyəti saxlayır və hər oyunçuya öz görünüşünü göndərir.
   Bağlantı kəsiləndə (proqramdan çıxma, səhifə yenilənməsi) oyun bitmir: avtomatik yenidən qoşulur. */
(function(){
  let peer = null, conn = null, role = null, active = false;
  let G = null;          // yalnız hostda: oyunun tam vəziyyəti
  let lastRound = 0;
  let code = null, retryTimer = null, lostAt = 0;
  const POINTS = [10, 6, 3];
  const SKEY = 'fq_online';
  const RECONNECT_MS = 3 * 60 * 1000;
  const $ = id => document.getElementById(id);
  const setStatus = t => { $('onlineStatus').textContent = t; };

  /* ---------- Sessiyanı yadda saxla (səhifə yenilənsə qayıtmaq üçün) ---------- */
  function saveSess(){ try{ if(active && code) localStorage.setItem(SKEY, JSON.stringify({ role, code, G: role === 'host' ? G : null, t: Date.now() })); }catch(e){} }
  function clearSess(){ try{ localStorage.removeItem(SKEY); }catch(e){} }

  function setNet(t){
    let n = $('netInfo');
    if(!n){ n = document.createElement('div'); n.id = 'netInfo'; n.className = 'msg'; n.style.cssText = 'color:var(--gold);font-weight:600;margin:0 0 10px'; const top = document.querySelector('#gameScreen .top'); if(top) top.after(n); }
    n.textContent = t || ''; n.style.display = t ? '' : 'none';
  }

  /* ---------- Lobi ---------- */
  window.onlineMenu = function(){
    cleanup(true);
    $('onlineCode').value = '';
    $('onlineCodeShow').textContent = '';
    setStatus(typeof Peer === 'undefined' ? 'PeerJS yüklənmədi. İnternet bağlantısını yoxla.' : '');
    showScreen('onlineScreen');
  };

  function cleanup(forget){
    active = false; role = null; G = null; lastRound = 0; code = null;
    clearTimeout(retryTimer); retryTimer = null; lostAt = 0;
    try{ if(conn) conn.close(); }catch(e){}
    try{ if(peer) peer.destroy(); }catch(e){}
    conn = null; peer = null;
    if(forget) clearSess();
    const o = $('oppInfo'); if(o) o.remove();
    setNet('');
    // yerli rejimlər üçün düymə və etiketləri bərpa et
    const s2l = document.querySelector('#s2 span'); if(s2l) s2l.textContent = 'Oyunçu 2';
    const bn = $('btnNext'), bc = $('btnContinue');
    if(bn){ bn.textContent = '➡️ Növbəti ipucu'; bn.disabled = false; }
    if(bc) bc.disabled = false;
  }

  window.onlineHost = function(){
    cleanup(true);
    if(typeof Peer === 'undefined') return setStatus('PeerJS yüklənmədi.');
    role = 'host';
    code = String(Math.floor(1000 + Math.random()*9000));
    setStatus('Otaq yaradılır...');
    startHostPeer();
  };

  function startHostPeer(){
    try{ if(peer) peer.destroy(); }catch(e){}
    peer = new Peer('fqz-' + code);
    peer.on('open', () => {
      if(!G){ $('onlineCodeShow').textContent = code; setStatus('Kodu digər telefonda yazın. Gözləyirəm...'); }
      else setNet('⚠️ Rəqibin yenidən qoşulması gözlənilir…');
    });
    peer.on('error', e => {
      if(e.type === 'unavailable-id'){
        if(G){ retryTimer = setTimeout(startHostPeer, 3000); return; }   // köhnə qoşulma hələ bağlanmayıb
        code = String(Math.floor(1000 + Math.random()*9000)); return startHostPeer();
      }
      if(!G) setStatus('Xəta: ' + e.type);
    });
    peer.on('disconnected', () => { try{ peer.reconnect(); }catch(e){} });
    peer.on('connection', c => {
      if(conn && conn.open){ c.close(); return; }
      conn = c; wire(c);
      c.on('open', () => {
        lostAt = 0; setNet('');
        if(G){ send({ t: 'start', order: G.order }); pushViews(); }   // qayıdan rəqibə oyunu yenidən göndər
        else hostNewGame();
      });
    });
  }

  window.onlineJoin = function(){
    const c = $('onlineCode').value.trim();
    if(!/^\d{4}$/.test(c)) return setStatus('4 rəqəmli kodu yaz.');
    cleanup(true);
    if(typeof Peer === 'undefined') return setStatus('PeerJS yüklənmədi.');
    role = 'guest'; code = c;
    setStatus('Qoşulur...');
    startGuestPeer();
  };

  function startGuestPeer(){
    try{ if(peer) peer.destroy(); }catch(e){}
    peer = new Peer();
    peer.on('error', e => {
      if(active || lostAt){ scheduleGuestRetry(); return; }
      setStatus(e.type === 'peer-unavailable' ? 'Belə otaq tapılmadı.' : 'Xəta: ' + e.type);
    });
    peer.on('disconnected', () => { try{ peer.reconnect(); }catch(e){} });
    peer.on('open', connectGuest);
  }

  function connectGuest(){
    if(!peer || peer.destroyed) return startGuestPeer();
    conn = peer.connect('fqz-' + code, { reliable: true });
    wire(conn);
    conn.on('open', () => { lostAt = 0; setNet(''); setStatus('Qoşuldu. Oyun başlayır...'); send({ t: 'hello' }); });
  }

  function scheduleGuestRetry(){
    if(!lostAt) lostAt = Date.now();
    if(Date.now() - lostAt > RECONNECT_MS) return giveUp();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { if(peer && peer.open) connectGuest(); else startGuestPeer(); }, 3000);
  }

  function giveUp(){
    const wasActive = active;
    cleanup(true);
    if(wasActive){ alert('Rəqiblə bağlantı bərpa olunmadı. Oyun bitdi.'); showScreen('startScreen'); }
  }

  function wire(c){
    c.on('data', onMessage);
    c.on('close', () => {
      if(c !== conn) return;
      conn = null;
      if(!active && !lostAt){ setStatus('Bağlantı kəsildi.'); return; }
      if(!lostAt) lostAt = Date.now();
      setNet(role === 'host' ? '⚠️ Bağlantı kəsildi — rəqib qayıdana qədər gözlənilir…' : '⚠️ Bağlantı kəsildi — yenidən qoşulur…');
      if(role === 'guest') scheduleGuestRetry();
      else hostWatch();
    });
  }
  function hostWatch(){
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if(conn && conn.open) return;
      if(Date.now() - lostAt > RECONNECT_MS) return giveUp();
      if(!peer || peer.destroyed) startHostPeer(); else if(peer.disconnected) try{ peer.reconnect(); }catch(e){}
      hostWatch();
    }, 5000);
  }

  // Telefon proqrama qayıdanda bağlantını yoxla
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState !== 'visible' || !active) return;
    if(peer && peer.disconnected) try{ peer.reconnect(); }catch(e){}
    if(role === 'guest' && (!conn || !conn.open)){ if(!lostAt) lostAt = Date.now(); setNet('⚠️ Yenidən qoşulur…'); scheduleGuestRetry(); }
  });

  const send = m => { try{ if(conn && conn.open) conn.send(m); }catch(e){} };

  /* ---------- Hər iki tərəf: ekran ---------- */
  function setupGameUI(order){
    active = true; lastRound = 0;
    state = {
      mode: 'single', online: true,
      players: order.map(n => PLAYERS.find(p => p.name === n)).filter(Boolean),
      currentRound: 1, currentPlayer: null, scores: [0,0], clueIdx: 0, roundOver: false,
      multiAnswered: [false,false], lockedThisClue: [false,false], roundPoints: [0,0], history: []
    };
    $('roundTotal').textContent = state.players.length;
    $('s2').style.display = '';
    $('s1label').textContent = role === 'host' ? 'Sən' : 'Rəqib';
    const s2l = document.querySelector('#s2 span'); if(s2l) s2l.textContent = role === 'host' ? 'Rəqib' : 'Sən';
    buildGuessArea();
    const o = $('oppInfo'); if(o) o.textContent = '';
    showScreen('gameScreen');
    saveSess();
  }

  function render(v){
    state.currentRound = v.round;
    state.currentPlayer = state.players[v.round - 1];
    state.scores = v.scores;
    $('roundNum').textContent = v.round;
    updateScores();

    const box = $('clues'); box.innerHTML = '';
    ROUNDS.forEach((r, idx) => {
      const open = idx <= v.clue;
      const div = document.createElement('div');
      div.className = 'clue' + (open ? '' : ' locked');
      const rows = open
        ? clueData(state.currentPlayer, r.clue).map(([k,val]) => `<div class="kv"><span>${k}:</span><b>${val}</b></div>`).join('')
        : `<div class="kv"><span>Gizli</span><b>••••••••</b></div>`;
      div.innerHTML = `<div class="n">${r.clue}</div><div class="row">${rows}</div><div class="pts">${r.points} xal</div>`;
      box.appendChild(div);
    });
    $('worth').textContent = v.done ? '—' : POINTS[v.clue];
    $('dots').innerHTML = ROUNDS.map((_, i) => `<div class="dot ${i <= v.clue ? 'on' : ''}"></div>`).join('');

    const inp = $('in1'), b = $('b1');
    if(v.round !== lastRound){ inp.value = ''; lastRound = v.round; }
    inp.disabled = b.disabled = v.done;
    if(v.done) inp.value = v.found ? '✔ ' + v.name : '🏳️ ' + v.name;

    const bn = $('btnNext'), bc = $('btnContinue');
    bn.style.display = (v.clue < 2 || !v.done) ? '' : 'none';
    bn.textContent = v.clue < 2 ? (v.done ? '👁️ Növbəti ipucuna bax' : '➡️ Növbəti ipucu') : '🏳️ Təslim ol';
    bn.disabled = false;
    bc.style.display = v.done ? '' : 'none';
    bc.textContent = v.ready ? '⏳ Rəqib gözlənilir…' : (v.round >= v.total ? '🏁 Nəticəyə bax' : 'Növbəti futbolçu ▶');
    bc.disabled = v.ready;

    showMsg(v.msg, v.msgType);
    let o = $('oppInfo');
    if(!o){ o = document.createElement('div'); o.id = 'oppInfo'; o.className = 'msg'; o.style.cssText = 'margin-top:4px;font-weight:500;color:var(--muted)'; $('msg').after(o); }
    o.textContent = v.other;
    if(!v.done && document.activeElement !== inp) inp.focus();
  }

  function showEnd(m){
    clearSess();
    state.scores = m.scores; state.history = m.history; state.mode = 'multi';
    const o = $('oppInfo'); if(o) o.textContent = '';
    _endGame();
    $('resSub').textContent = role === 'host' ? 'Sən: Oyunçu 1' : 'Sən: Oyunçu 2';
  }

  /* ---------- Host: oyun məntiqi ---------- */
  const fresh = () => ({ clue: 0, found: false, gaveUp: false, pts: 0, ready: false, msg: '', msgType: '' });

  function hostNewGame(){
    const order = pickOrder().map(p => p.name);
    G = { order, round: 1, scores: [0,0], history: [], p: [fresh(), fresh()] };
    send({ t: 'start', order });
    setupGameUI(order);
    pushViews();
  }

  function view(i){
    const P = G.p[i], O = G.p[1-i];
    const done = P.found || P.gaveUp, odone = O.found || O.gaveUp;
    let other = O.found ? `Rəqib tapdı (+${O.pts})` : O.gaveUp ? 'Rəqib təslim oldu' : `Rəqib ${O.clue + 1}-ci ipucundadır`;
    if(O.ready) other = 'Rəqib növbəti futbolçuya hazırdır';
    if(P.ready && !O.ready) other = '⏳ Rəqibi gözləyirsən — ' + (odone ? 'o hələ "Növbəti futbolçu" basmayıb' : `o ${O.clue + 1}-ci ipucundadır`);
    return { round: G.round, total: G.order.length, name: done ? G.order[G.round - 1] : null, clue: P.clue,
             done, found: P.found, ready: P.ready, scores: G.scores, msg: P.msg, msgType: P.msgType, other };
  }

  function pushViews(){
    if(!G) return;
    send({ t: 'view', v: view(1) });
    render(view(0));
    saveSess();
  }

  function act(i, a, text){
    if(!G) return;
    const P = G.p[i], done = P.found || P.gaveUp, answer = G.order[G.round - 1];
    if(a === 'guess'){
      if(done || typeof text !== 'string') return;
      const obj = PLAYERS.find(p => p.name === answer);
      if(isCorrect(text.slice(0, 60), obj)){
        P.found = true; P.pts = POINTS[P.clue]; G.scores[i] += P.pts;
        P.msg = `✅ Düzdür! ${answer} — +${P.pts} xal`; P.msgType = 'correct';
      } else { P.msg = '❌ Səhvdir. Yenidən yoxla və ya növbəti ipucunu aç.'; P.msgType = 'wrong'; }
    } else if(a === 'next'){
      if(P.clue < 2){ P.clue++; if(!done){ P.msg = ''; P.msgType = ''; } }
      else if(!done){ P.gaveUp = true; P.msg = `🏳️ Təslim oldun. Cavab: ${answer}`; P.msgType = 'info'; }
    } else if(a === 'ready'){
      if(!done) return;
      P.ready = true;
      if(G.p[0].ready && G.p[1].ready) return advance();
    }
    pushViews();
  }

  function advance(){
    G.history.push({ name: G.order[G.round - 1], pts: [G.p[0].pts, G.p[1].pts] });
    if(G.round >= G.order.length){
      const end = { t: 'end', scores: G.scores, history: G.history };
      send(end); showEnd(end); return;
    }
    G.round++; G.p = [fresh(), fresh()];
    pushViews();
  }

  function doAct(a, text){ if(role === 'host') act(0, a, text); else send({ t: 'act', a, text }); }

  function onMessage(m){
    if(!m || !m.t) return;
    if(m.t === 'bye'){ const was = active; cleanup(true); if(was){ alert('Rəqib oyundan çıxdı.'); showScreen('startScreen'); } return; }
    if(m.t === 'hello') return;
    if(role === 'guest'){
      if(m.t === 'start') setupGameUI(m.order);
      else if(m.t === 'view' && active) render(m.v);
      else if(m.t === 'end') showEnd(m);
    } else if(role === 'host'){
      if(m.t === 'act') act(1, m.a, m.text);
      else if(m.t === 'again') hostNewGame();
    }
  }

  /* ---------- Mövcud düymələri onlayn rejimə yönləndir ---------- */
  const _sg = submitGuess, _next = nextClue, _cont = nextPlayer,
        _endGame = endGame, _back = backToStart, _again = playAgain;

  window.submitGuess = function(){
    if(!active) return _sg();
    const inp = $('in1'); const v = inp.value.trim();
    if(!v || inp.disabled) return;
    doAct('guess', v); inp.select();
  };
  window.nextClue = function(){ if(!active) return _next(); doAct('next'); };
  window.nextPlayer = function(){ if(!active) return _cont(); doAct('ready'); };
  window.backToStart = function(){ if(active) send({ t: 'bye' }); cleanup(true); _back(); };
  window.playAgain = function(){
    if(active && role === 'guest') return send({ t: 'again' });
    if(active && role === 'host') return hostNewGame();
    _again();
  };

  /* ---------- Səhifə yenilənibsə onlayn oyuna qayıt ---------- */
  (function resume(){
    let x = null; try{ x = JSON.parse(localStorage.getItem(SKEY) || 'null'); }catch(e){}
    if(!x || Date.now() - x.t > 30 * 60 * 1000 || typeof Peer === 'undefined') return;
    role = x.role; code = x.code; lostAt = Date.now();
    if(role === 'host' && x.G){
      G = x.G; setupGameUI(G.order); render(view(0));
      setNet('⚠️ Rəqibin yenidən qoşulması gözlənilir…');
      startHostPeer(); hostWatch();
    } else if(role === 'guest'){
      active = true; showScreen('onlineScreen'); setStatus('Oyuna yenidən qoşulur…'); startGuestPeer();
    } else { clearSess(); return; }
    window.__onlineResumed = true;
  })();
})();
