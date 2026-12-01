/* Telefon / brauzer "geri" düyməsi: oyun ekranlarından ana menyuya qaytarır. */
(function(){
  const _show = window.showScreen;
  let inGame = false;

  window.showScreen = function(id){
    _show(id);
    if(id === 'startScreen'){ inGame = false; return; }
    if(!inGame){
      inGame = true;
      try{ history.pushState({ fq: 1 }, ''); }catch(e){}
    }
  };

  const _back = window.backToStart;
  // Ekrandakı "Ana səhifə" düyməsi: tarixçədəki öz qeydimizi də geri al
  window.backToStart = function(){
    if(inGame && history.state && history.state.fq){ history.back(); return; }
    _back();
  };

  window.addEventListener('popstate', () => {
    if(inGame){ inGame = false; _back(); }
  });
})();
