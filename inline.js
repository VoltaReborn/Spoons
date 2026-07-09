
(() => {
  'use strict';
  const VERSION = '1.0.7';
  const VERSION_LABEL = 'v1';
  const SAVE_KEY = 'spoonsPwa.save.v1';
  const PREF_KEY = 'spoonsPwa.prefs.v1';
  const SPOONS_WORD = 'SPOONS';
  const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  const SUITS = ['♠','♥','♦','♣'];
  const AI_NAMES = ['Mabel','Otis','Nora','Felix','June','Hank','Ruby','Theo','Ivy','Gus','Pearl','Lena','Milo','Vera','Archie','Cleo','Ruth','Oscar','Mae','Lou'];
  const BACK_STYLES = ['classic','blueflame','wave','solid-blue','solid-red','solid-black','solid-green','mix-red-blue','mix-blue-black','mix-red-black','mix-red-green','mix-green-black','mix-green-blue','custom-solid','custom-image'];
  const BACK_LABELS = {classic:'Classic',blueflame:'Blue Flame',wave:'Wave','solid-blue':'Blue','solid-red':'Red','solid-black':'Black','solid-green':'Green','mix-red-blue':'Red/Blue','mix-blue-black':'Blue/Black','mix-red-black':'Red/Black','mix-red-green':'Red/Green','mix-green-black':'Green/Black','mix-green-blue':'Green/Blue','custom-solid':'Custom','custom-image':'Photo'};
  const FELTS = [{felt:'#0a5a3c',deep:'#084a33'},{felt:'#124a3b',deep:'#071f1a'},{felt:'#173f72',deep:'#07182d'},{felt:'#3a265f',deep:'#171020'},{felt:'#1b2226',deep:'#050709'},{felt:'#7c231f',deep:'#210706'}];
  const els = {};
  let prefs = {aiCount:3,difficulty:'normal',falsePenalty:false,spoonCue:'hidden',autoSort:true,face:'light',cardBack:'classic',customCardBack:'#1e4e8c',customCardImage:'',felt:'#0a5a3c',feltDeep:'#084a33'};
  let state = null;
  let tickTimer = null;
  let saveTimer = null;
  let revealTimer = null;
  let toastTimer = null;
  let updateCheckTimer = null;
  let latestRemoteVersion = '';
  let updateIsAvailable = false;
  let applyingUpdateNow = false;
  let lastAutoUpdateCheck = 0;
  let dismissedUpdateVersion = null;
  let drawerTapClickUntil = 0;
  const transient = {humanBusy:false, shakeSpoonId:null, revealStarted:false, humanDrawAt:0, humanDiscardAt:0, humanCycleMs:900};

  const $ = id => document.getElementById(id);
  const now = () => performance.now();
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
  const rand = (min,max) => min + Math.random() * (max - min);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  function safeJsonParse(raw){ try { return raw ? JSON.parse(raw) : null; } catch { return null; } }
  function shuffle(arr){ for(let i=arr.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]]; } return arr; }
  function escapeHtml(value){ return String(value ?? '').replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch])); }
  function makeDarkerColor(color){ const hex=String(color||'').replace('#','').trim(); if(!/^[0-9a-fA-F]{6}$/.test(hex)) return '#071f1a'; const parts=[0,2,4].map(i=>Math.max(0,Math.round(parseInt(hex.slice(i,i+2),16)*.42))); return `#${parts.map(v=>v.toString(16).padStart(2,'0')).join('')}`; }
  function activePlayers(){ return state ? state.players.filter(p => !p.eliminated) : []; }
  function roundPlayers(){ return state?.handPlayerIds?.map(id => playerById(id)).filter(Boolean) || activePlayers(); }
  function activeCount(){ return state?.phase === 'reveal' ? roundPlayers().length : activePlayers().length; }
  function human(){ return state?.players.find(p => p.human); }
  function playerById(id){ return state?.players.find(p => p.id === id); }
  function nextActivePlayer(playerId){ const ids = state.players.filter(p => !p.eliminated).map(p => p.id); const i = ids.indexOf(playerId); return playerById(ids[(i + 1) % ids.length]); }
  function dealer(){ return playerById(state.dealerId) || activePlayers()[0]; }
  function isHumanActive(){ const h=human(); return !!(h && !h.eliminated); }
  function moveDuration(){ return state?.humanWatching && state?.observerFast ? 95 : 320; }
  function aiSpeedMultiplier(){ if(!state) return 1; let m = prefs.difficulty === 'easy' ? 1.55 : prefs.difficulty === 'hard' ? .88 : 1.12; if(state.humanWatching && state.observerFast) m *= .28; return m; }

  document.addEventListener('DOMContentLoaded', init);

  function init(){
    ['app','game','table','seatLayer','passPileLayer','roundChip','dealerChip','statusChip','spoonCluster','deckHub','deckCard','deckLabel','phaseBanner','watchControls','stopWatchingBtn','fastForwardBtn','handStartControls','startHandBtn','revealControls','continueHandBtn','humanPanel','handMeta','drawBtn','drawPileCard','drawPileLabel','humanHand','outPileCard','motionLayer','drawer','drawerTab','drawerHome','drawerSub','closeDrawer','versionLabel','versionPillBtn','drawerInlineUpdate','updateStatusText','checkUpdateBtn','applyUpdateBtn','scoreList','splash','startBtn','continueBtn','splashRulesBtn','setupModal','setupCloseBtn','setupAiCount','setupDifficulty','setupFalsePenalty','cancelNewGame','confirmNewGame','watchModal','exitAfterElimBtn','watchAfterElimBtn','gameOverModal','gameOverBody','gameOverSplashBtn','toast','newGameMenuBtn','settingsPageTitle','gameplaySettings','appearanceSettings','aiCountSelect','difficultySelect','falsePenaltyToggle','spoonCueSelect','autoSortToggle','cardBackSummary','backGallery','customCardBack','customCardImage','feltPresetGrid','customFelt','updateToast','updateToastText','updateToastNow','updateToastLater'].forEach(id => els[id] = $(id));
    els.versionLabel.textContent = VERSION_LABEL;
    loadPrefs();
    buildAppearanceControls();
    applyPrefs();
    bindUI();
    updateContinueVisibility();
    renderEmptyBoard();
    registerServiceWorker();
    wireServiceWorkerUpdates();
    startAutomaticUpdateChecks();
  }

  function bindUI(){
    els.startBtn.addEventListener('click', openSetup);
    els.continueBtn.addEventListener('click', continueGame);
    els.splashRulesBtn.addEventListener('click', () => { document.body.classList.add('splash-rules-open'); showDrawerPage('rulesPage'); });
    els.setupCloseBtn.addEventListener('click', () => closeModal(els.setupModal));
    els.cancelNewGame.addEventListener('click', () => closeModal(els.setupModal));
    els.confirmNewGame.addEventListener('click', startNewGameFromSetup);
    els.setupFalsePenalty.addEventListener('click', () => { prefs.falsePenalty = !prefs.falsePenalty; syncSettingsUi(); savePrefs(); });
    els.newGameMenuBtn.addEventListener('click', openSetup);
    els.drawBtn.addEventListener('click', humanDraw);
    els.startHandBtn.addEventListener('click', startCurrentHand);
    els.continueHandBtn.addEventListener('click', continueAfterReveal);
    els.closeDrawer.addEventListener('click', closeDrawer);
    els.drawerTab.addEventListener('click', ev => { if(drawerTapClickUntil && Date.now() < drawerTapClickUntil){ ev.preventDefault(); return; } toggleDrawer(); });
    document.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => showDrawerPage(btn.dataset.page)));
    document.querySelectorAll('[data-settings-open]').forEach(btn => btn.addEventListener('click', () => openSettingsSection(btn.dataset.settingsOpen)));
    document.querySelectorAll('[data-back]').forEach(btn => btn.addEventListener('click', showDrawerHome));
    document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => showSettingsTab(btn.dataset.tab)));
    document.querySelectorAll('[data-face]').forEach(btn => btn.addEventListener('click', () => { prefs.face = btn.dataset.face; applyPrefs(); savePrefs(); }));
    els.aiCountSelect.addEventListener('change', () => { prefs.aiCount = Number(els.aiCountSelect.value); savePrefs(); });
    els.difficultySelect.addEventListener('change', () => { prefs.difficulty = els.difficultySelect.value; savePrefs(); syncSettingsUi(); });
    els.spoonCueSelect.addEventListener('change', () => { prefs.spoonCue = els.spoonCueSelect.value; savePrefs(); });
    els.falsePenaltyToggle.addEventListener('click', () => { prefs.falsePenalty = !prefs.falsePenalty; syncSettingsUi(); savePrefs(); });
    els.autoSortToggle.addEventListener('click', () => { prefs.autoSort = !prefs.autoSort; syncSettingsUi(); savePrefs(); render(); });
    els.customCardBack.addEventListener('input', () => { prefs.customCardBack = els.customCardBack.value; prefs.cardBack = 'custom-solid'; applyPrefs(); savePrefs(); });
    els.customFelt.addEventListener('input', () => { prefs.felt = els.customFelt.value; prefs.feltDeep = makeDarkerColor(prefs.felt); applyPrefs(); savePrefs(); });
    els.customCardImage.addEventListener('change', handleCustomCardImage);
    els.watchAfterElimBtn.addEventListener('click', () => { if(!state) return; state.humanWatching = true; state.observerFast = false; closeModal(els.watchModal); beginNextHand(); });
    els.exitAfterElimBtn.addEventListener('click', () => exitToSplash(true));
    els.stopWatchingBtn.addEventListener('click', () => exitToSplash(true));
    els.fastForwardBtn.addEventListener('click', () => { if(!state) return; state.observerFast = !state.observerFast; saveGame(); render(); });
    els.gameOverSplashBtn.addEventListener('click', () => exitToSplash(true));
    els.versionPillBtn.addEventListener('click', toggleInlineUpdatePanel);
    els.checkUpdateBtn.addEventListener('click', () => checkForUpdate({quiet:false}));
    els.applyUpdateBtn.addEventListener('click', applyLatestVersion);
    els.updateToastNow.addEventListener('click', applyLatestVersion);
    els.updateToastLater.addEventListener('click', dismissUpdatePrompt);
    setupDrawerDrag();
  }

  function setupDrawerDrag(){
    let drag = null;
    const onDown = ev => { if(ev.pointerType === 'mouse' && ev.button !== 0) return; const x = ev.touches ? ev.touches[0].clientX : ev.clientX; drag = {startX:x, lastX:x, startedOpen:els.drawer.classList.contains('open'), moved:false}; };
    const onMove = ev => { if(!drag) return; const x = ev.touches ? ev.touches[0].clientX : ev.clientX; drag.lastX = x; const dx = x - drag.startX; if(Math.abs(dx)>8) drag.moved = true; };
    const onUp = () => { if(!drag) return; const w = els.drawer.getBoundingClientRect().width || 390; const dx = drag.lastX - drag.startX; if(Math.abs(dx)>45){ els.drawer.classList.toggle('open', drag.startedOpen ? dx < w*.22 : dx < -20); } if(drag.moved) drawerTapClickUntil = Date.now() + 450; drag = null; };
    els.drawerTab.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    els.drawer.addEventListener('touchstart', onDown, {passive:true});
    window.addEventListener('touchmove', onMove, {passive:true});
    window.addEventListener('touchend', onUp, {passive:true});
  }

  function openDrawer(page){ els.drawer.classList.add('open'); if(page) showDrawerPage(page); }
  function closeDrawer(){ els.drawer.classList.remove('open'); document.body.classList.remove('splash-rules-open'); }
  function toggleDrawer(){ els.drawer.classList.contains('open') ? closeDrawer() : openDrawer(); }
  function showDrawerPage(page){ els.drawerHome.classList.add('hidden'); document.querySelectorAll('.subpage').forEach(p => p.classList.toggle('active', p.id === page)); openDrawer(); renderScores(); }
  function showDrawerHome(){ els.drawerHome.classList.remove('hidden'); document.querySelectorAll('.subpage').forEach(p => p.classList.remove('active')); if(document.body.classList.contains('splashing')) closeDrawer(); }
  function openSettingsSection(tab){ showDrawerPage('settingsPage'); showSettingsTab(tab || 'gameplay'); }
  function showSettingsTab(tab){ const selected = tab === 'appearance' ? 'appearance' : 'gameplay'; els.settingsPageTitle.textContent = selected === 'appearance' ? 'Appearance' : 'Gameplay'; els.gameplaySettings.classList.toggle('active', selected === 'gameplay'); els.appearanceSettings.classList.toggle('active', selected === 'appearance'); document.querySelectorAll('[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === selected)); }
  function openModal(el){ el.classList.add('open'); }
  function closeModal(el){ el.classList.remove('open'); }
  function openSetup(){ syncSettingsUi(); els.setupAiCount.value = String(prefs.aiCount); els.setupDifficulty.value = prefs.difficulty; openModal(els.setupModal); }

  function loadPrefs(){ const saved = safeJsonParse(localStorage.getItem(PREF_KEY)); if(saved && typeof saved === 'object') prefs = {...prefs, ...saved}; prefs.aiCount = clamp(Number(prefs.aiCount)||3,2,4); prefs.difficulty = ['easy','normal','hard'].includes(prefs.difficulty) ? prefs.difficulty : 'normal'; prefs.spoonCue = ['hidden','brief','obvious'].includes(prefs.spoonCue) ? prefs.spoonCue : 'hidden'; prefs.autoSort = prefs.autoSort !== false; }
  function savePrefs(){ localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); }
  function buildAppearanceControls(){
    els.backGallery.innerHTML = BACK_STYLES.map(style => `<button class="backChoice" data-backstyle="${style}" type="button"><div class="cardBackThumb" data-style="${style}"></div><span>${BACK_LABELS[style]}</span></button>`).join('');
    els.backGallery.querySelectorAll('[data-backstyle]').forEach(btn => btn.addEventListener('click', () => { prefs.cardBack = btn.dataset.backstyle; applyPrefs(); savePrefs(); }));
    els.feltPresetGrid.innerHTML = FELTS.map(item => `<button class="feltChip" data-felt="${item.felt}" data-felt-deep="${item.deep}" type="button" aria-label="Felt ${item.felt}" style="background:${item.felt}"></button>`).join('');
    els.feltPresetGrid.querySelectorAll('[data-felt]').forEach(btn => btn.addEventListener('click', () => { prefs.felt = btn.dataset.felt; prefs.feltDeep = btn.dataset.feltDeep || makeDarkerColor(prefs.felt); applyPrefs(); savePrefs(); }));
  }
  function applyPrefs(){
    document.body.classList.toggle('face-dark', prefs.face === 'dark');
    document.body.classList.toggle('face-light', prefs.face !== 'dark');
    document.body.dataset.cardback = BACK_STYLES.includes(prefs.cardBack) ? prefs.cardBack : 'classic';
    document.documentElement.style.setProperty('--custom-card-back', prefs.customCardBack || '#1e4e8c');
    document.documentElement.style.setProperty('--custom-card-image', prefs.customCardImage ? `url("${prefs.customCardImage}")` : 'linear-gradient(180deg,#222,#111)');
    document.documentElement.style.setProperty('--felt', prefs.felt || '#0a5a3c');
    document.documentElement.style.setProperty('--felt-deep', prefs.feltDeep || makeDarkerColor(prefs.felt || '#0a5a3c'));
    syncSettingsUi();
  }
  function syncSettingsUi(){
    if(els.aiCountSelect) els.aiCountSelect.value = String(prefs.aiCount);
    if(els.difficultySelect) els.difficultySelect.value = prefs.difficulty;
    if(els.spoonCueSelect) els.spoonCueSelect.value = prefs.spoonCue;
    if(els.setupDifficulty) els.setupDifficulty.value = prefs.difficulty;
    if(els.setupAiCount) els.setupAiCount.value = String(prefs.aiCount);
    els.falsePenaltyToggle?.classList.toggle('on', !!prefs.falsePenalty);
    els.setupFalsePenalty?.classList.toggle('on', !!prefs.falsePenalty);
    els.autoSortToggle?.classList.toggle('on', !!prefs.autoSort);
    document.querySelectorAll('[data-face]').forEach(btn => btn.classList.toggle('active', btn.dataset.face === prefs.face));
    document.querySelectorAll('[data-backstyle]').forEach(btn => btn.classList.toggle('active', btn.dataset.backstyle === prefs.cardBack));
    document.querySelectorAll('[data-felt]').forEach(btn => btn.classList.toggle('active', btn.dataset.felt?.toLowerCase() === String(prefs.felt).toLowerCase()));
    if(els.cardBackSummary) els.cardBackSummary.textContent = BACK_LABELS[prefs.cardBack] || 'Classic';
    if(els.customCardBack) els.customCardBack.value = prefs.customCardBack || '#1e4e8c';
    if(els.customFelt) els.customFelt.value = prefs.felt || '#0a5a3c';
  }
  function handleCustomCardImage(ev){
    const file = ev?.target?.files?.[0]; if(!file) return;
    if(!file.type || !file.type.startsWith('image/')){ toast('Choose an image file.'); ev.target.value=''; return; }
    const reader = new FileReader();
    reader.onerror = () => toast('Could not read that image.');
    reader.onload = () => compressCustomCardImage(reader.result).then(dataUrl => { prefs.customCardImage = dataUrl; prefs.cardBack = 'custom-image'; applyPrefs(); savePrefs(); toast('Photo card back applied.'); }).catch(() => toast('Could not use that image.'));
    reader.readAsDataURL(file);
  }
  function compressCustomCardImage(src){ return new Promise((resolve,reject) => { const img = new Image(); img.onload = () => { try { const w=300,h=420,canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h; const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('No canvas'); ctx.fillStyle='#111'; ctx.fillRect(0,0,w,h); const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight); const sw=w/scale, sh=h/scale, sx=(img.naturalWidth-sw)/2, sy=(img.naturalHeight-sh)/2; ctx.drawImage(img,sx,sy,sw,sh,0,0,w,h); resolve(canvas.toDataURL('image/jpeg',.82)); } catch(err){ reject(err); } }; img.onerror=reject; img.src=src; }); }

  function emptyState(){ return {version:VERSION,active:false,phase:'splash',handNumber:0,players:[],dealerId:null,deck:[],spoons:[],spoonRush:false,firstSpoonPlayerId:null,lastLoserId:null,lastFalseGrabberId:null,lastReason:'',revealOrder:[],revealedIds:[],revealDone:false,humanWatching:false,observerFast:false,gameOver:false,handStarted:false,createdAt:Date.now()}; }
  function makeDeck(){ const deck=[]; let id=1; for(const suit of SUITS){ for(const rank of RANKS){ deck.push({id:`c${id++}`,rank,suit}); } } return shuffle(deck); }
  function makeProfile(index){ const archetypes = [
    {type:'Shark',speed:.82,awareness:.85,focus:.38,sneaky:.22,aggression:.86,panic:.55},
    {type:'Sneak',speed:.68,awareness:.66,focus:.52,sneaky:.88,aggression:.22,panic:.34},
    {type:'Tunnel',speed:.74,awareness:.42,focus:.90,sneaky:.38,aggression:.45,panic:.28},
    {type:'Panicker',speed:.58,awareness:.52,focus:.48,sneaky:.22,aggression:.66,panic:.92},
    {type:'Casual',speed:.46,awareness:.44,focus:.48,sneaky:.35,aggression:.34,panic:.40}
  ]; const base = archetypes[index % archetypes.length]; return {...base, speed:clamp(base.speed + rand(-.08,.08),.2,.98), awareness:clamp(base.awareness + rand(-.08,.08),.15,.98), focus:clamp(base.focus + rand(-.08,.08),.15,.98)}; }
  function makePlayers(aiCount){ const chosen = shuffle([...AI_NAMES]).slice(0, aiCount); const players = [{id:'p0',name:'You',human:true,hand:[],incoming:[],letters:'',eliminated:false,hasSpoon:false,nextActionAt:0,spoonNoticeAt:null,profile:{type:'Human',speed:1,awareness:1,focus:1,sneaky:.2,aggression:.5,panic:.5}}]; chosen.forEach((name,i) => players.push({id:`p${i+1}`,name,human:false,hand:[],incoming:[],letters:'',eliminated:false,hasSpoon:false,nextActionAt:0,spoonNoticeAt:null,profile:makeProfile(i)})); return players; }
  function isValidSave(s){ return !!(s && s.version && Array.isArray(s.players) && s.players.length >= 3 && s.players.length <= 5 && s.players.every(p => p && typeof p.id === 'string' && Array.isArray(p.hand) && Array.isArray(p.incoming)) && ['playing','reveal','gameOver'].includes(s.phase)); }
  function saveGame(){ if(!state || !state.active || state.phase === 'splash'){ localStorage.removeItem(SAVE_KEY); updateContinueVisibility(); return; } clearTimeout(saveTimer); saveTimer = setTimeout(() => { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); updateContinueVisibility(); }, 80); }
  function loadSavedGame(){ const saved = safeJsonParse(localStorage.getItem(SAVE_KEY)); if(!isValidSave(saved)){ localStorage.removeItem(SAVE_KEY); return false; } state = saved; state.version = VERSION; state.players.forEach(p => { p.nextActionAt = now() + rand(240,760); p.spoonNoticeAt = null; p.incoming = Array.isArray(p.incoming) ? p.incoming : []; p.hasSpoon = !!p.hasSpoon; }); if(typeof state.handStarted !== 'boolean') state.handStarted = state.phase === 'playing'; transient.humanBusy = false; transient.revealStarted = false; return true; }
  function updateContinueVisibility(){ const saved = safeJsonParse(localStorage.getItem(SAVE_KEY)); els.continueBtn.classList.toggle('hidden', !isValidSave(saved)); }

  function startNewGameFromSetup(){ prefs.aiCount = Number(els.setupAiCount.value); prefs.difficulty = els.setupDifficulty.value; savePrefs(); closeModal(els.setupModal); startNewGame(prefs.aiCount); }
  function startNewGame(aiCount){ state = emptyState(); state.active = true; state.phase = 'playing'; state.players = makePlayers(aiCount); state.dealerId = state.players[Math.floor(Math.random() * state.players.length)].id; state.handNumber = 0; state.humanWatching = false; beginNextHand({first:true}); stopLoops(); enterGameFromSplash(); }
  function continueGame(){ if(loadSavedGame()){ enterGameFromSplash({after:()=>{ if(state?.handStarted) startLoops(); }}); } else { toast('No valid save found.'); updateContinueVisibility(); } }
  function beginNextHand({first=false}={}){
    stopRevealTimer();
    const alive = activePlayers();
    if(alive.length <= 1){ finishGame(); return; }
    state.phase = 'playing'; state.handStarted = !!state.humanWatching; state.handNumber += first ? 1 : 1; state.handPlayerIds = alive.map(p => p.id); state.deck = makeDeck(); state.spoonRush = false; state.pendingReveal = false; state.firstSpoonPlayerId = null; state.lastLoserId = null; state.lastFalseGrabberId = null; state.lastReason = ''; state.revealOrder = []; state.revealedIds = []; state.revealDone = false; state.spoons = Array.from({length:alive.length - 1}, (_,i) => ({id:`s${state.handNumber}-${i}`, takenBy:null, style:null}));
    const ids = alive.map(p => p.id); if(!ids.includes(state.dealerId)) state.dealerId = ids[0]; else if(!first){ const i = ids.indexOf(state.dealerId); state.dealerId = ids[(i + 1) % ids.length]; }
    state.players.forEach(p => { p.hand=[]; p.incoming=[]; p.hasSpoon=false; p.spoonNoticeAt=null; p.nextActionAt=now()+rand(650,1500)*aiSpeedMultiplier(); });
    for(let r=0;r<4;r++){ for(const p of activePlayers()){ const c = state.deck.pop(); if(c) p.hand.push(c); } }
    state.players.forEach(normalizeHandOrder);
    transient.humanBusy = false; transient.revealStarted = false;
    saveGame(); render(); if(state.handStarted) startLoops(); else stopLoops();
  }
  function finishGame(){ state.phase='gameOver'; state.gameOver=true; state.active=false; saveGame(); stopLoops(); render(); const winner = activePlayers()[0]; els.gameOverBody.innerHTML = `<p><strong>${escapeHtml(winner?.name || 'Someone')}</strong> wins the game.</p>${renderFinalStandings()}`; openModal(els.gameOverModal); localStorage.removeItem(SAVE_KEY); updateContinueVisibility(); }
  function renderFinalStandings(){ return `<div>${state.players.slice().sort((a,b)=>a.eliminated-b.eliminated || a.letters.length-b.letters.length).map((p,i)=>`<div class="scoreRow"><div class="rankNum">${i+1}</div><div class="rankName">${escapeHtml(p.name)}</div><div class="rankPts">${escapeHtml(p.letters || '—')}</div></div>`).join('')}</div>`; }

  function enterGameFromSplash({after=null}={}){
    closeDrawer(); closeModal(els.setupModal); closeModal(els.watchModal); closeModal(els.gameOverModal);
    document.body.classList.add('splashing');
    primeSplashForTransition(); render(); saveGame();
    leaveSplash(() => { render(); if(typeof after === 'function') after(); else if(state?.handStarted) startLoops(); });
  }
  function primeSplashForTransition(){ const overlay=els.splash; if(!overlay) return; overlay.getAnimations?.().forEach(anim=>anim.cancel()); overlay.classList.remove('hidden','exit','prepareFlip'); overlay.style.display=''; overlay.style.visibility='visible'; overlay.style.opacity='1'; overlay.style.transform='perspective(980px) rotateY(0deg) translate3d(0,0,0)'; overlay.offsetHeight; }
  function leaveSplash(onDone){
    closeDrawer(); const overlay=els.splash; primeSplashForTransition();
    const clone = overlay.cloneNode(true); clone.removeAttribute('id'); clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id')); clone.classList.remove('hidden','exit','prepareFlip'); clone.classList.add('splashTransitionClone'); clone.style.display='grid'; clone.style.visibility='visible'; clone.style.opacity='1'; clone.style.transform='perspective(980px) rotateY(0deg) translate3d(0,0,0)'; clone.style.transition='transform 430ms cubic-bezier(.20,.76,.12,1)'; document.body.appendChild(clone);
    overlay.classList.add('hidden'); overlay.classList.remove('prepareFlip','exit'); overlay.style.transform=''; overlay.style.visibility=''; overlay.style.opacity='';
    let finished=false; const finish=()=>{ if(finished) return; finished=true; clone.remove(); overlay.classList.add('hidden'); overlay.classList.remove('prepareFlip','exit'); overlay.style.transform=''; overlay.style.visibility=''; overlay.style.opacity=''; document.body.classList.remove('splashing','splash-rules-open'); if(typeof onDone==='function') requestAnimationFrame(onDone); };
    requestAnimationFrame(()=>{ requestAnimationFrame(()=>{ clone.style.transform='perspective(980px) rotateY(89.8deg) translate3d(0,0,0)'; clone.addEventListener('transitionend', finish, {once:true}); window.setTimeout(finish,700); }); });
  }
  function showSplashShell(){ closeDrawer(); document.body.classList.add('splashing'); stopLoops(); primeSplashForTransition(); els.splash.style.transform=''; els.splash.classList.remove('hidden'); updateContinueVisibility(); renderEmptyBoard(); }
  function exitToSplash(clearSave=false){ stopLoops(); stopRevealTimer(); closeModal(els.watchModal); closeModal(els.gameOverModal); if(clearSave){ localStorage.removeItem(SAVE_KEY); state = null; } showSplashShell(); }

  function startCurrentHand(){ if(!state || state.phase !== 'playing' || state.handStarted) return; state.handStarted = true; transient.humanDrawAt = 0; transient.humanDiscardAt = 0; transient.humanCycleMs = 900; state.players.forEach(p => { if(!p.human) p.nextActionAt = now() + rand(360,780) * aiSpeedMultiplier(); }); saveGame(); render(); startLoops(); }
  function startLoops(){ stopLoops(); if(!state || state.phase !== 'playing' || !state.handStarted) return; tickTimer = setInterval(gameTick, 70); }
  function stopLoops(){ if(tickTimer){ clearInterval(tickTimer); tickTimer = null; } }
  function stopRevealTimer(){ if(revealTimer){ clearTimeout(revealTimer); revealTimer = null; } }
  function gameTick(){
    if(!state || state.phase !== 'playing' || !state.handStarted) return;
    const t = now();
    for(const p of activePlayers()){
      if(p.human && !state.humanWatching) continue;
      if(p.human && state.humanWatching) continue;
      processAi(p, t);
    }
  }
  function processAi(p, t){
    if(t < (p.nextActionAt || 0)) return;
    if(state.pendingReveal && p.hand.length !== 5){ p.nextActionAt = t + 80; return; }
    if(p.hand.length === 4){
      const source = takeSourceCard(p);
      if(!source){ p.nextActionAt = t + rand(180,380) * aiSpeedMultiplier(); return; }
      const from = sourceRectFor(p, source.from);
      p.hand.push(source.card);
      normalizeHandOrder(p);
      p.nextActionAt = t + aiThinkDelay(p);
      render();
      const to = seatRectFor(p.id);
      animateCardFlight({card:source.card, from, to, fromFace:'back', toFace:'back'});
      saveGame();
      return;
    }
    if(p.hand.length === 5){
      const discard = chooseAiDiscard(p);
      if(!discard){ p.nextActionAt = t + 80; return; }
      p.hand = p.hand.filter(c => c.id !== discard.id);
      normalizeHandOrder(p);
      const next = nextActivePlayer(p.id);
      if(next) next.incoming.push(discard);
      const from = seatRectFor(p.id);
      render();
      const to = pileRectFor(next?.id);
      animateCardFlight({card:discard, from, to, fromFace:'back', toFace:'back'});
      afterPlayerReturnedToFour(p);
      if(state.pendingReveal) window.setTimeout(finishPendingReveal, Math.max(120, moveDuration()+40));
      p.nextActionAt = t + aiActionGap(p);
      saveGame();
    }
    if(state.spoonRush && !p.hasSpoon && availableSpoons().length && p.spoonNoticeAt && t >= p.spoonNoticeAt){ aiTakeSpoon(p); }
  }
  function takeSourceCard(p){
    if(!p || p.eliminated) return null;
    if(p.id === state.dealerId && state.deck.length){ return {card:state.deck.pop(), from:'deck'}; }
    if(p.incoming.length){ return {card:p.incoming.shift(), from:'incoming'}; }
    return null;
  }
  function sourceAvailable(p){ return !!(p && !p.eliminated && !state.pendingReveal && p.hand.length === 4 && ((p.id === state.dealerId && state.deck.length) || p.incoming.length)); }
  function sourceCount(p){ if(!p) return 0; if(p.id === state.dealerId && state.deck.length) return state.deck.length; return p.incoming.length; }
  function drawSourceKind(p){ if(!p) return 'incoming'; return p.id === state.dealerId && state.deck.length ? 'deck' : 'incoming'; }
  function humanPaceFactor(){
    const cycle = clamp(transient.humanCycleMs || 900, 520, 1700);
    // Faster human play should make AIs feed cards a bit faster, but not machine-gun fast.
    return clamp(cycle / 950, .72, 1.35);
  }
  function queuePressureForNext(p){
    const next = nextActivePlayer(p.id);
    if(!next) return 1;
    const count = next.incoming?.length || 0;
    if(next.human && !state.humanWatching){
      if(count <= 0) return .58;
      if(count === 1) return .84;
      if(count === 2) return 1.02;
      if(count === 3) return 1.25;
      return 1.75;
    }
    if(count <= 0) return .82;
    if(count === 1) return .95;
    if(count === 2) return 1.08;
    if(count === 3) return 1.28;
    return 1.62;
  }
  function aiThinkDelay(p){
    if(state.pendingReveal) return 40;
    const pressure = queuePressureForNext(p);
    const pace = humanPaceFactor();
    const base = 340 + (1 - p.profile.speed) * 520;
    return clamp(base * pressure * pace, 190, 1150) * aiSpeedMultiplier();
  }
  function aiActionGap(p){
    if(state.pendingReveal) return 35;
    const pressure = queuePressureForNext(p);
    const pace = humanPaceFactor();
    const base = 260 + (1 - p.profile.speed) * 430;
    return clamp(base * pressure * pace, 140, 950) * aiSpeedMultiplier();
  }
  function chooseAiDiscard(p){
    const cards = [...p.hand]; if(cards.length !== 5) return cards[0];
    const counts = countRanks(cards);
    let best = cards[0], bestScore = Infinity;
    for(const card of cards){
      const remaining = cards.filter(c => c.id !== card.id);
      const rc = countRanks(remaining);
      const maxCount = Math.max(...Object.values(rc));
      const matchingRank = counts[card.rank];
      let score = 0;
      score -= maxCount * 100;
      score -= Object.values(rc).filter(n=>n===2).length * 12;
      score += matchingRank >= 3 ? 80 : matchingRank === 2 ? 18 : 0;
      score += rankDiscardPenalty(card.rank);
      if(prefs.difficulty === 'easy') score += Math.random() * 50;
      if(score < bestScore){ bestScore = score; best = card; }
    }
    return best;
  }
  function rankDiscardPenalty(rank){ const order = {A:14,K:13,Q:12,J:11,'10':10,'9':9,'8':8,'7':7,'6':6,'5':5,'4':4,'3':3,'2':2}; return (order[rank] || 0) * .15; }
  function countRanks(cards){ return cards.reduce((acc,c)=>{ acc[c.rank]=(acc[c.rank]||0)+1; return acc; },{}); }
  function orderedHand(cards){
    if(!prefs.autoSort || !Array.isArray(cards)) return cards || [];
    const counts = countRanks(cards);
    const groupedRanks = [];
    for(const c of cards){ if(counts[c.rank] >= 2 && !groupedRanks.includes(c.rank)) groupedRanks.push(c.rank); }
    const used = new Set(groupedRanks);
    return [...groupedRanks.flatMap(rank => cards.filter(c => c.rank === rank)), ...cards.filter(c => !used.has(c.rank))];
  }
  function normalizeHandOrder(p){ if(!p || !prefs.autoSort) return; p.hand = orderedHand(p.hand).slice(); }
  function hasFourKind(cards){ if(!Array.isArray(cards) || cards.length !== 4) return false; return Object.values(countRanks(cards)).some(n => n === 4); }
  function hasFourOfRank(cards){ if(!Array.isArray(cards)) return false; return Object.values(countRanks(cards)).some(n => n >= 4); }
  function playerHasLegalFourKind(p){ return !!(p && Array.isArray(p.hand) && p.hand.length === 4 && hasFourOfRank(p.hand)); }
  function visibleHumanHasFourKind(){
    const cards = Array.from(els.humanHand?.querySelectorAll('.card[data-rank]') || []);
    if(cards.length !== 4) return false;
    const counts = cards.reduce((acc, el) => { const rank = el.getAttribute('data-rank') || ''; if(rank) acc[rank] = (acc[rank] || 0) + 1; return acc; }, {});
    return Object.values(counts).some(n => n >= 4);
  }
  function isSpoonRushLive(){ return !!(state && (state.spoonRush || state.spoons?.some(s => s.takenBy) || activePlayers().some(p => p.hasSpoon))); }
  function bestRankCount(cards){ if(!cards?.length) return 0; return Math.max(...Object.values(countRanks(cards))); }
  function afterPlayerReturnedToFour(p){
    if(!p || p.hand.length !== 4) return;
    if(playerHasLegalFourKind(p) && !isSpoonRushLive() && !p.hasSpoon && !p.human){ scheduleFirstAiSpoon(p); }
    if(isSpoonRushLive() && !p.hasSpoon && !p.spoonNoticeAt){ p.spoonNoticeAt = now() + computeNoticeDelay(p, state.firstSpoonStyle || 'normal'); }
  }
  function scheduleFirstAiSpoon(p){
    const t = now();
    const style = chooseGrabStyle(p);
    p.firstGrabStyle = style;
    p.firstGrabAt = t + computeFirstGrabDelay(p, style);
    p.nextActionAt = Math.min(p.nextActionAt || Infinity, p.firstGrabAt);
  }
  const baseProcessAi = processAi;
  processAi = function(player, time){
    if(player.firstGrabAt && time >= player.firstGrabAt && state?.phase === 'playing' && !isSpoonRushLive() && !player.hasSpoon && playerHasLegalFourKind(player)){
      const style = player.firstGrabStyle || chooseGrabStyle(player);
      player.firstGrabAt = null;
      aiTakeSpoon(player, style);
    }
    baseProcessAi(player, time);
  };
  function chooseGrabStyle(p){ const r=Math.random(); if(p.profile.sneaky > .68 && r < .62) return 'subtle'; if(p.profile.aggression > .7 || p.profile.panic > .8) return r < .72 ? 'obvious' : 'normal'; return r < .22 ? 'subtle' : r < .78 ? 'normal' : 'obvious'; }
  function computeFirstGrabDelay(p, style){ let delay = 380 + (1-p.profile.speed)*850 + p.profile.sneaky*260 - p.profile.aggression*180; if(style==='subtle') delay += 260; if(style==='obvious') delay -= 160; return clamp(delay * aiSpeedMultiplier(), 120, 2200); }
  function computeNoticeDelay(p, style){ let delay = 650 + (1-p.profile.awareness)*1400 + p.profile.focus*260 + p.incoming.length*150; const max = bestRankCount(p.hand); if(max === 3) delay += 780 * p.profile.focus; if(max === 2) delay += 220 * p.profile.focus; if(style === 'subtle') delay += 760; if(style === 'obvious') delay -= 520; if(p.profile.panic > .7) delay -= 260; if(prefs.difficulty === 'easy') delay += 520; if(prefs.difficulty === 'hard') delay -= 360; return clamp(delay * (state?.humanWatching && state?.observerFast ? .28 : 1), 90, 4200); }

  async function humanDraw(event){
    const h = human(); if(!state || state.phase !== 'playing' || !state.handStarted || state.humanWatching || !h || h.eliminated || transient.humanBusy) return;
    if(!sourceAvailable(h)) return;
    const clickedCard = event?.currentTarget?.querySelector?.('.backCard') || null;
    const visualSourceEl = clickedCard || els.drawPileCard;
    const source = takeSourceCard(h); if(!source) return;
    transient.humanBusy = true;
    transient.humanDrawAt = now();
    const from = sourceRectFor(h, source.from, visualSourceEl);
    render();
    const to = handTargetRect();
    await animateCardFlight({card:source.card, from, to, fromFace:'back', toFace:'front', wait:true});
    h.hand.push(source.card);
    normalizeHandOrder(h);
    transient.humanBusy = false;
    saveGame(); render();
  }
  async function humanDiscard(cardId){
    const h = human(); if(!state || state.phase !== 'playing' || !state.handStarted || state.humanWatching || !h || h.eliminated || transient.humanBusy || h.hand.length !== 5) return;
    const card = h.hand.find(c => c.id === cardId); if(!card) return;
    const next = nextActivePlayer(h.id); const from = cardRect(cardId);
    h.hand = h.hand.filter(c => c.id !== cardId);
    normalizeHandOrder(h);
    if(next) next.incoming.push(card);
    transient.humanBusy = true;
    if(transient.humanDrawAt){ transient.humanCycleMs = transient.humanCycleMs ? (transient.humanCycleMs * .72 + (now() - transient.humanDrawAt) * .28) : (now() - transient.humanDrawAt); }
    transient.humanDiscardAt = now();
    render();
    const to = pileRectFor(next?.id);
    await animateCardFlight({card, from, to, fromFace:'front', toFace:'back', wait:true});
    transient.humanBusy = false;
    afterPlayerReturnedToFour(h);
    if(state.pendingReveal) window.setTimeout(finishPendingReveal, Math.max(120, moveDuration()+40));
    saveGame(); render();
  }

  function availableSpoons(){ return state?.spoons.filter(s => !s.takenBy) || []; }
  function canGrabSpoon(p){
    if(!state || state.phase !== 'playing' || !p || p.eliminated || p.hasSpoon || !availableSpoons().length) return false;
    if(isSpoonRushLive()) return true;
    if(p.human && !state.humanWatching) return playerHasLegalFourKind(p) || visibleHumanHasFourKind();
    return playerHasLegalFourKind(p);
  }
  function humanTrySpoon(spoonId){ const h=human(); if(!h || state.phase !== 'playing' || state.humanWatching) return; if(canGrabSpoon(h)){ grabSpoon(h, spoonId, 'human'); } else { handleFalseGrab(h, spoonId); } }
  function handleFalseGrab(p, spoonId){
    if(!prefs.falsePenalty){ shakeSpoon(spoonId); return; }
    state.lastFalseGrabberId = p.id; state.lastLoserId = p.id; state.lastReason = 'falseGrab'; state.pendingReveal = true; assignLetter(p); finishPendingReveal();
  }
  function aiTakeSpoon(p, forcedStyle){ if(!p || p.hasSpoon || !availableSpoons().length) return; const spoon = availableSpoons()[Math.floor(Math.random()*availableSpoons().length)]; grabSpoon(p, spoon.id, forcedStyle || chooseGrabStyle(p)); }
  function grabSpoon(p, spoonId, style='normal'){
    const spoon = state.spoons.find(s => s.id === spoonId && !s.takenBy); if(!spoon || !canGrabSpoon(p)) return;
    spoon.takenBy = p.id; spoon.style = style; p.hasSpoon = true;
    if(!isSpoonRushLive() || !state.spoonRush){ state.spoonRush = true; state.firstSpoonPlayerId = state.firstSpoonPlayerId || p.id; state.firstSpoonStyle = state.firstSpoonStyle || style; scheduleAllAwareness(p.id, style); }
    animateSpoonGone(spoonId, p.id, style);
    if(!availableSpoons().length){ state.pendingReveal = true; window.setTimeout(finishPendingReveal, Math.max(180, moveDuration()+40)); }
    saveGame(); render();
  }
  function scheduleAllAwareness(firstId, style){ const t=now(); for(const p of activePlayers()){ if(p.id === firstId || p.hasSpoon) continue; if(p.human && !state.humanWatching) continue; p.spoonNoticeAt = t + computeNoticeDelay(p, style); } }
  function completeAiFiveCardHands(){
    if(!state) return;
    for(const p of roundPlayers()){
      if(!p || p.eliminated || p.human || p.hand.length !== 5) continue;
      const discard = chooseAiDiscard(p) || p.hand[p.hand.length - 1];
      if(!discard) continue;
      p.hand = p.hand.filter(c => c.id !== discard.id);
      normalizeHandOrder(p);
      const next = nextActivePlayer(p.id);
      if(next) next.incoming.push(discard);
      p.nextActionAt = now() + 60;
    }
  }
  function finishPendingReveal(){ if(!state || state.phase !== 'playing') return; state.pendingReveal = true; completeAiFiveCardHands(); const stillHoldingFive = roundPlayers().some(p => !p.eliminated && p.hand.length === 5); if(stillHoldingFive){ saveGame(); render(); return; } if(state.lastReason === 'falseGrab'){ beginReveal(); return; } resolveSpoonRound(); }
  function resolveSpoonRound(){ if(!state || state.phase !== 'playing') return; state.pendingReveal = true; completeAiFiveCardHands(); const stillHoldingFive = roundPlayers().some(p => !p.eliminated && p.hand.length === 5); if(stillHoldingFive){ saveGame(); render(); return; } const loser = activePlayers().find(p => !p.hasSpoon); if(!loser) return; state.lastLoserId = loser.id; state.lastReason = 'spoons'; assignLetter(loser); beginReveal(); }
  function assignLetter(p){ if(!p) return; if(p.letters.length < SPOONS_WORD.length) p.letters += SPOONS_WORD[p.letters.length]; if(p.letters.length >= SPOONS_WORD.length) p.eliminated = true; }
  function beginReveal(){ stopLoops(); state.phase = 'reveal'; state.revealedIds = []; state.revealDone = false; state.revealOrder = makeRevealOrder(); transient.revealStarted = true; saveGame(); render(); runRevealSequence(); }
  function makeRevealOrder(){ const ids = roundPlayers().map(p => p.id); const start = state.firstSpoonPlayerId || state.lastFalseGrabberId || state.lastLoserId || ids[0]; const order = []; if(ids.includes(start)) order.push(start); ids.forEach(id => { if(!order.includes(id)) order.push(id); }); return order; }
  async function runRevealSequence(){ stopRevealTimer(); await sleep(state?.humanWatching && state?.observerFast ? 120 : 420); for(const id of state.revealOrder){ if(!state || state.phase !== 'reveal') return; if(!state.revealedIds.includes(id)) state.revealedIds.push(id); render(); await sleep(state.humanWatching && state.observerFast ? 180 : 620); } if(!state || state.phase !== 'reveal') return; state.revealDone = true; saveGame(); render(); if(state.humanWatching){ revealTimer = setTimeout(() => continueAfterReveal(), state.observerFast ? 420 : 1500); } }
  function continueAfterReveal(){ if(!state || state.phase !== 'reveal' || !state.revealDone) return; const alive = activePlayers(); if(alive.length <= 1){ finishGame(); return; } const h = human(); if(h?.eliminated && !state.humanWatching){ openModal(els.watchModal); render(); return; } beginNextHand(); }

  function render(){ if(!state){ renderEmptyBoard(); return; } renderHud(); renderSeats(); renderPassPiles(); renderSpoons(); renderHumanPanel(); renderStartControls(); renderRevealControls(); renderScores(); }
  function renderEmptyBoard(){ els.roundChip.textContent='Spoons'; els.dealerChip.textContent='Deck: —'; els.statusChip.textContent='Home'; els.seatLayer.innerHTML=''; if(els.passPileLayer) els.passPileLayer.innerHTML=''; els.spoonCluster.innerHTML=''; els.deckCard.classList.add('emptyBack'); els.deckCard.removeAttribute('data-count'); els.deckLabel.textContent='Deck'; els.humanHand.innerHTML=''; els.drawPileCard.className='backCard emptyBack'; els.drawPileCard.removeAttribute('data-count'); els.drawPileLabel.textContent='Draw'; els.outPileCard.className='backCard emptyBack'; els.handMeta.textContent='Start a game'; els.handStartControls.classList.add('hidden'); els.revealControls.classList.add('hidden'); els.watchControls.classList.remove('open'); els.phaseBanner.classList.add('hidden'); }
  function renderHud(){
    els.roundChip.textContent = `Hand ${state.handNumber || 1}`;
    els.dealerChip.textContent = `Deck: ${dealer()?.name || '—'}`;
    let status = !state.handStarted && state.phase === 'playing' ? 'Ready' : state.pendingReveal ? 'Finish discard' : 'Playing';
    if(state.phase === 'reveal') status = state.revealDone ? 'Reveal complete' : 'Revealing';
    if(state.phase === 'gameOver') status = 'Game over';
    els.statusChip.textContent = status;
    els.deckCard.className = state.deck.length ? 'backCard' : 'backCard emptyBack';
    if(state.deck.length) els.deckCard.dataset.count = String(state.deck.length); else els.deckCard.removeAttribute('data-count');
    els.deckLabel.textContent = state.deck.length ? `Deck ${state.deck.length}` : 'Cycle';
    positionDeckHub();
    const watching = !!(state.humanWatching && state.phase !== 'splash');
    els.watchControls.classList.toggle('open', watching);
    els.fastForwardBtn.classList.toggle('active', !!state.observerFast);
    els.fastForwardBtn.setAttribute('aria-pressed', state.observerFast ? 'true' : 'false');
    if(state.phase === 'reveal'){
      const loser = playerById(state.lastLoserId); const letter = loser ? loser.letters || '—' : '—';
      let msg = loser ? `${loser.name} gets ${letter.slice(-1)} (${letter || '—'})` : 'Reveal';
      if(state.lastReason === 'falseGrab') msg = loser ? `${loser.name} gets ${letter.slice(-1)} for a false grab` : 'False grab';
      els.phaseBanner.textContent = msg; els.phaseBanner.classList.remove('hidden');
    } else { els.phaseBanner.classList.add('hidden'); }
  }
  function renderSeats(){
    const active = state.phase === 'reveal' ? roundPlayers() : activePlayers();
    const displayIds = new Set(active.map(p => p.id));
    const html = state.players.map(p => {
      if(!displayIds.has(p.id)) return '';
      if(p.eliminated && state.phase !== 'reveal') return '';
      const hideHumanBoard = p.human && isHumanActive() && state.phase === 'playing' && !state.humanWatching;
      const pos = seatPosition(p, active);
      const isDealer = p.id === state.dealerId && !p.eliminated;
      const current = state.handStarted && (p.hand.length === 5 || sourceAvailable(p));
      const reveal = state.phase === 'reveal' && state.revealedIds.includes(p.id);
      const watch = state.humanWatching && !p.human && state.phase === 'playing';
      const showFaces = reveal || watch;
      const displayHand = orderedHand(p.hand);
      const cards = (showFaces ? displayHand : displayHand.slice(0, Math.min(displayHand.length, 4))).map(c => showFaces ? cardHtml(c, {mini:true, watch:watch, flash:false, glow:state.firstSpoonPlayerId===p.id, loser:state.lastLoserId===p.id}) : backHtml({mini:true})).join('');
      const queue = p.incoming?.length || 0;
      const pile = queue ? `<div class="seatPile" id="pile-${p.id}"><div class="backCard"></div><span class="seatPileCount">${queue}</span></div>` : `<div class="seatPile" id="pile-${p.id}"></div>`;
      return `<div class="seat ${pos} ${p.human?'human':''} ${hideHumanBoard?'boardHidden':''} ${isDealer?'dealer':''} ${current?'current':''} ${p.eliminated?'eliminated':''}" id="seat-${p.id}" data-player="${p.id}"><div class="seatName"><span class="seatNameText">${escapeHtml(p.name)}</span><span class="letterPill">${escapeHtml(p.letters || '—')}</span>${queue?`<span class="queuePill">${queue}</span>`:''}</div><div class="seatCards ${reveal?'revealedCards':''}">${cards || backHtml({mini:true,empty:true})}</div>${pile}</div>`;
    }).join('');
    els.seatLayer.innerHTML = html;
  }
  function seatPosition(p, active){
    if(p.human && !p.eliminated) return 'pos-bottom';
    const ais = active.filter(x => !x.human);
    if(!isHumanActive()){
      const idx = ais.findIndex(x=>x.id===p.id), count=ais.length;
      const maps = {2:['pos-left','pos-right'],3:['pos-left','pos-top','pos-right'],4:['pos-leftLow','pos-leftHigh','pos-rightHigh','pos-rightLow']};
      return (maps[count] || maps[4])[idx] || 'pos-top';
    }
    const idx = ais.findIndex(x=>x.id===p.id), count=ais.length;
    const maps = {2:['pos-leftHigh','pos-rightHigh'],3:['pos-left','pos-top','pos-right'],4:['pos-leftLow','pos-leftHigh','pos-rightHigh','pos-rightLow']};
    return (maps[count] || maps[4])[idx] || 'pos-top';
  }
  function renderPassPiles(){
    if(!els.passPileLayer) return;
    if(!state || !state.players?.length || state.phase === 'gameOver'){ els.passPileLayer.innerHTML = ''; return; }
    const players = state.phase === 'reveal' ? roundPlayers() : activePlayers();
    if(!players.length){ els.passPileLayer.innerHTML = ''; return; }
    const ids = players.map(p => p.id);
    els.passPileLayer.innerHTML = ids.map(targetId => {
      const target = playerById(targetId); if(!target) return '';
      const prevId = previousActivePlayer(targetId)?.id;
      const pos = passPilePosition(prevId, targetId, players);
      const count = target.incoming?.length || 0;
      const hasCards = count > 0;
      const humanDrawable = target.human && !state.humanWatching && state.phase === 'playing' && state.handStarted && !state.pendingReveal && !transient.humanBusy && target.hand.length === 4 && hasCards && !(target.id === state.dealerId && state.deck.length);
      const label = 'PASS';
      return `<button class="passPile ${hasCards?'':'empty'} ${humanDrawable?'humanDrawable':''}" id="passpile-${target.id}" data-passpile="${target.id}" type="button" aria-label="${escapeHtml(target.name)} draw pile" style="left:${pos.x}%;top:${pos.y}%"><div class="backCard ${hasCards?'':'emptyBack'}" ${hasCards?`data-count="${count}"`:''}></div>${hasCards?`<span class="passPileCount">${count}</span>`:''}<span class="passPileLabel">${label}</span></button>`;
    }).join('');
    els.passPileLayer.querySelectorAll('[data-passpile="p0"]').forEach(btn => btn.addEventListener('click', humanDraw));
  }
  function previousActivePlayer(playerId){
    const players = state?.players?.filter(p => !p.eliminated) || [];
    const i = players.findIndex(p => p.id === playerId);
    if(i < 0 || !players.length) return null;
    return players[(i - 1 + players.length) % players.length];
  }
  function seatPointFor(playerId, playersOverride=null){
    const p = playerById(playerId);
    if(p?.human && isHumanActive() && state?.phase === 'playing' && !state?.humanWatching) return {x:50,y:98};
    const players = playersOverride || (state?.phase === 'reveal' ? roundPlayers() : activePlayers());
    const pos = p ? seatPosition(p, players) : 'pos-top';
    const map = {posBottom:{x:50,y:98},'pos-bottom':{x:50,y:98},'pos-top':{x:50,y:14},'pos-left':{x:18,y:50},'pos-right':{x:82,y:50},'pos-leftLow':{x:18,y:68},'pos-leftHigh':{x:18,y:31},'pos-rightLow':{x:82,y:68},'pos-rightHigh':{x:82,y:31}};
    return map[pos] || {x:50,y:50};
  }
  function passPilePosition(prevId, targetId, playersOverride=null){
    const a = seatPointFor(prevId, playersOverride), b = seatPointFor(targetId, playersOverride);
    let x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    // Nudge pile toward center so it sits in the table lane, not on top of seats or the human hand panel.
    x = x * .82 + 50 * .18;
    y = y * .82 + 50 * .18;
    y = clamp(y, 20, 82);
    x = clamp(x, 18, 82);
    return {x,y};
  }

  function deckHubPosition(){
    const d = dealer();
    if(!d) return {x:50,y:50};
    if(d.human && isHumanActive() && state?.phase === 'playing' && !state?.humanWatching) return {x:77,y:86};
    const players = state.phase === 'reveal' ? roundPlayers() : activePlayers();
    const prev = previousActivePlayer(d.id) || d;
    const a = seatPointFor(prev.id, players);
    const b = seatPointFor(d.id, players);
    const mid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
    let vx = mid.x - 50, vy = mid.y - 50;
    if(Math.hypot(vx, vy) < 7){ const dealerPoint = seatPointFor(d.id, players); vx = dealerPoint.x - 50; vy = dealerPoint.y - 50; }
    const len = Math.max(1, Math.hypot(vx, vy));
    const ux = vx / len, uy = vy / len;
    const passPositions = players.map(target => {
      const previous = previousActivePlayer(target.id);
      return previous ? passPilePosition(previous.id, target.id, players) : null;
    }).filter(Boolean);
    const seatPositions = players.map(p => seatPointFor(p.id, players));
    const candidates = [];
    for(const outward of [14,18,10,22,6,26,0]){
      candidates.push({x:mid.x + ux*outward, y:mid.y + uy*outward});
    }
    const px = -uy, py = ux;
    for(const side of [-1,1]){
      for(const offset of [8,12,16]) candidates.push({x:mid.x + ux*14 + px*offset*side, y:mid.y + uy*14 + py*offset*side});
    }
    function score(pt){
      const c = {x:clamp(pt.x,16,84), y:clamp(pt.y,16,84)};
      const all = [...passPositions, ...seatPositions, {x:50,y:50}];
      let minDist = Math.min(...all.map(o => Math.hypot((c.x-o.x)*1.08, c.y-o.y)));
      // Keep it on the table lane, but out from the middle spoons.
      const ring = Math.abs(Math.hypot(c.x-50,c.y-50) - 31);
      return minDist * 3 - ring;
    }
    let best = candidates[0], bestScore = -Infinity;
    for(const c of candidates){ const sc = score(c); if(sc > bestScore){ best = c; bestScore = sc; } }
    return {x:clamp(best.x,16,84), y:clamp(best.y,16,84)};
  }
  function positionDeckHub(){
    if(!els.deckHub) return;
    const d = dealer();
    const hidden = !state || state.phase === 'gameOver' || !state.deck?.length || (d?.human && isHumanActive() && state.phase === 'playing' && !state.humanWatching);
    els.deckHub.classList.toggle('hidden', !!hidden);
    const pos = deckHubPosition();
    els.deckHub.style.left = `${pos.x}%`;
    els.deckHub.style.top = `${pos.y}%`;
  }


  function renderSpoons(){
    const spoons = state.spoons || [];
    const n = spoons.length || Math.max(0, activeCount()-1);
    els.spoonCluster.innerHTML = spoons.map((s,i) => {
      const angle = 0;
      const x = (i - (n - 1) / 2) * 38;
      const y = 0;
      const taken = !!s.takenBy;
      const cls = ['spoon', taken?'taken':'', s.style==='obvious'?'obvious':'', transient.shakeSpoonId===s.id?'invalid':''].filter(Boolean).join(' ');
      return `<button class="${cls}" id="spoon-${s.id}" data-spoon="${s.id}" type="button" aria-label="Spoon" style="--r:${angle}deg;transform:translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) rotate(${angle}deg)"></button>`;
    }).join('');
    els.spoonCluster.querySelectorAll('[data-spoon]').forEach(btn => btn.addEventListener('click', () => humanTrySpoon(btn.dataset.spoon)));
  }
  function renderHumanPanel(){
    const h = human(); const active = !!(h && !h.eliminated && !state.humanWatching && state.phase === 'playing');
    els.humanPanel.classList.toggle('disabled', !active);
    const drawCount = h ? sourceCount(h) : 0;
    els.drawPileCard.className = drawCount ? 'backCard' : 'backCard emptyBack';
    if(drawCount) els.drawPileCard.dataset.count = String(drawCount); else els.drawPileCard.removeAttribute('data-count');
    els.drawPileLabel.textContent = h?.id === state.dealerId && state.deck.length ? 'Deck' : 'Draw';
    els.drawBtn.disabled = !(active && state.handStarted && !state.pendingReveal && !transient.humanBusy && h.hand.length === 4 && drawCount > 0);
    els.handMeta.textContent = !h ? 'No player' : h.eliminated ? 'You are out' : state.humanWatching ? 'Watching' : !state.handStarted ? 'Press Start Hand' : state.pendingReveal && h.hand.length === 5 ? 'Discard to reveal' : h.hand.length === 5 ? 'Tap a card to pass' : state.pendingReveal ? 'Hand ending' : 'Tap draw pile';
    els.humanHand.classList.toggle('canDiscard', active && state.handStarted && h?.hand.length === 5 && !transient.humanBusy);
    els.humanHand.innerHTML = orderedHand(h?.hand || []).map(c => cardHtml(c,{human:true,pending:h.hand.length===5})).join('');
    els.humanHand.querySelectorAll('[data-cardid]').forEach(card => card.addEventListener('click', () => humanDiscard(card.dataset.cardid)));
    const next = h && nextActivePlayer(h.id); const count = next?.incoming?.length || 0;
    els.outPileCard.className = count ? 'backCard' : 'backCard emptyBack';
    if(count) els.outPileCard.dataset.count = String(count); else els.outPileCard.removeAttribute('data-count');
  }
  function renderStartControls(){
    const show = !!(state && state.phase === 'playing' && !state.handStarted && !state.humanWatching);
    els.handStartControls.classList.toggle('hidden', !show);
  }
  function renderRevealControls(){
    const show = state.phase === 'reveal' && state.revealDone && !state.humanWatching;
    els.revealControls.classList.toggle('hidden', !show);
    if(show){ const h = human(); els.continueHandBtn.textContent = h?.eliminated && activePlayers().length > 1 ? 'Continue' : activePlayers().length <= 1 ? 'Finish Game' : 'Next Hand'; }
  }
  function renderScores(){
    if(!els.scoreList || !state){ els.scoreList && (els.scoreList.innerHTML='<p class="smallHelp">No game yet.</p>'); return; }
    els.scoreList.innerHTML = state.players.map((p,i) => `<div class="scoreRow"><div class="rankNum">${i+1}</div><div class="rankName">${escapeHtml(p.name)}${p.eliminated?' <small>OUT</small>':''}</div><div class="rankPts">${escapeHtml(p.letters || '—')}</div></div>`).join('');
  }

  function cardHtml(card,{mini=false,human=false,pending=false,watch=false,flash=false,glow=false,loser=false}={}){ const cls=['card',pending?'pendingCard':'',watch?'watchPeek':'',flash?'revealedFlash':'',glow?'fourKindGlow':'',loser?'loserGlow':''].filter(Boolean).join(' '); return `<div class="${cls}" data-cardid="${escapeHtml(card.id)}" data-rank="${escapeHtml(card.rank)}" data-suit="${escapeHtml(card.suit)}"><div class="cornerIndex"><span class="cornerRank">${escapeHtml(card.rank)}</span><span class="cornerSuit">${escapeHtml(card.suit)}</span></div><div class="cardCenter">${escapeHtml(card.rank)}</div><div class="suitLine">${escapeHtml(card.suit)}</div></div>`; }
  function backHtml({empty=false}={}){ return `<div class="backCard ${empty?'emptyBack':''}"></div>`; }

  function sourceRectFor(p, source, overrideEl=null){
    if(overrideEl) return cardAnchorRect(overrideEl, p?.human ? 44 : 34, p?.human ? 62 : 48);
    if(source === 'deck' && p?.human && !state?.humanWatching) return cardAnchorRect(els.drawPileCard, 44, 62);
    if(source === 'deck') return cardAnchorRect(els.deckCard, p?.human ? 44 : 34, p?.human ? 62 : 48);
    return pileRectFor(p?.id);
  }
  function seatRectFor(id){ const p = playerById(id); const el = $(`seat-${id}`); if(p?.human && isHumanActive() && state?.phase === 'playing' && !state?.humanWatching) return handTargetRect(); return cardAnchorRect(el || els.table, p?.human ? 48 : 34, p?.human ? 68 : 48); }
  function pileRectFor(id){ if(!id) return cardAnchorRect(els.table,44,62); const el = $(`passpile-${id}`); if(el) return cardAnchorRect(el, playerById(id)?.human ? 44 : 34, playerById(id)?.human ? 62 : 48); if(id === 'p0' && !state?.humanWatching) return cardAnchorRect(els.drawPileCard,44,62); const p = playerById(id); return cardAnchorRect($(`seat-${id}`) || els.table, p?.human ? 44 : 34, p?.human ? 62 : 48); }
  function handTargetRect(){ const r=els.humanHand.getBoundingClientRect(); const cardW = clamp(Math.min(58, Math.max(43, window.innerWidth*.136)), 43, 58); const cardH = cardW * 1.416; return {left:r.left + Math.min(Math.max(12, r.width*.74), Math.max(12, r.width-cardW-8)), top:r.top + r.height*.5 - cardH/2, width:cardW, height:cardH}; }
  function cardRect(id){ const el = els.humanHand.querySelector(`[data-cardid="${CSS.escape(id)}"]`); return cardAnchorRect(el || els.humanHand,48,68); }
  function rectOf(el){ const r = el?.getBoundingClientRect?.() || {left:window.innerWidth/2-24,top:window.innerHeight/2-34,width:48,height:68}; return {left:r.left,top:r.top,width:r.width || 48,height:r.height || 68}; }
  function cardAnchorRect(el, width=48, height=68){ const r = el?.getBoundingClientRect?.() || {left:window.innerWidth/2-width/2,top:window.innerHeight/2-height/2,width,height}; const cx = r.left + (r.width || width)/2; const cy = r.top + (r.height || height)/2; return {left:cx-width/2, top:cy-height/2, width, height}; }
  function animateCardFlight({card, from, to, fromFace='back', toFace='back', wait=false}){
    if(!from) from = {left:window.innerWidth/2-24,top:window.innerHeight/2-34,width:48,height:68}; if(!to) to = from;
    from = {...from, width:from.width || 48, height:from.height || 68}; to = {...to, width:to.width || from.width, height:to.height || from.height};
    const dur = moveDuration();
    const node = document.createElement('div'); node.className = `flightCard ${dur < 160 ? 'fast' : ''}`; node.style.transitionDuration = `${dur}ms`; node.style.width = `${from.width}px`; node.style.height = `${from.height}px`; node.style.setProperty('--flight-card-w', `${from.width}px`); node.style.setProperty('--flight-card-h', `${from.height}px`); node.style.transform = `translate3d(${from.left}px,${from.top}px,0)`;
    const shell = document.createElement('div'); shell.className='flightShell'; shell.innerHTML = fromFace === 'front' ? cardHtml(card) : backHtml(); node.appendChild(shell); els.motionLayer.appendChild(node);
    const finish = () => { node.remove(); };
    requestAnimationFrame(() => {
      node.style.width = `${to.width}px`; node.style.height = `${to.height}px`; node.style.transform = `translate3d(${to.left}px,${to.top}px,0)`;
      if(fromFace !== toFace){ setTimeout(() => { shell.style.transform='rotateY(88deg)'; setTimeout(() => { if(toFace === 'front'){ node.style.setProperty('--flight-card-w', `${to.width}px`); node.style.setProperty('--flight-card-h', `${to.height}px`); } shell.innerHTML = toFace === 'front' ? cardHtml(card) : backHtml(); shell.style.transform='rotateY(0deg)'; }, Math.max(70, dur*.18)); }, Math.max(55, dur*.34)); }
      setTimeout(finish, dur + 150);
    });
    return wait ? sleep(dur + 70) : Promise.resolve();
  }
  function animateSpoonGone(spoonId, playerId, style){
    const spoon = $(`spoon-${spoonId}`); if(!spoon) return;
    if(prefs.spoonCue === 'hidden' || style === 'subtle') return;
    const from = rectOf(spoon), to = seatRectFor(playerId);
    const clone = document.createElement('div'); clone.className='spoonCueFlight'; clone.style.left=`${from.left}px`; clone.style.top=`${from.top}px`; clone.style.width=`${from.width}px`; clone.style.height=`${from.height}px`; clone.innerHTML='<div class="spoon obvious"></div>'; document.body.appendChild(clone);
    clone.style.transition = `transform ${prefs.spoonCue==='obvious'?260:170}ms cubic-bezier(.2,.78,.18,1), opacity 170ms ease`;
    requestAnimationFrame(()=>{ clone.style.transform=`translate(${to.left-from.left}px,${to.top-from.top}px) scale(.35)`; clone.style.opacity='0'; setTimeout(()=>clone.remove(),360); });
  }
  function shakeSpoon(spoonId){ transient.shakeSpoonId = spoonId; renderSpoons(); setTimeout(()=>{ transient.shakeSpoonId=null; renderSpoons(); },240); }

  function toast(message){ clearTimeout(toastTimer); els.toast.textContent = message; els.toast.classList.remove('show'); void els.toast.offsetWidth; els.toast.classList.add('show'); toastTimer=setTimeout(()=>els.toast.classList.remove('show'),1600); }

  function toggleInlineUpdatePanel(){ els.drawerInlineUpdate.classList.toggle('collapsed'); openDrawer(); if(!els.drawerInlineUpdate.classList.contains('collapsed')) setTimeout(() => checkForUpdate({quiet:true}), 80); }
  function appVersionLabel(){ return VERSION_LABEL; }
  function normalizeVersion(v){ return String(v||'').trim().replace(/^v/i,''); }
  function versionParts(v){ return normalizeVersion(v).split('.').map(n=>Number(n)||0); }
  function isRemoteNewer(remote){ const a=versionParts(remote), b=versionParts(VERSION); for(let i=0;i<Math.max(a.length,b.length);i++){ if((a[i]||0)>(b[i]||0)) return true; if((a[i]||0)<(b[i]||0)) return false; } return false; }
  function displayVersion(v){ const n=normalizeVersion(v); if(!n) return 'Unknown'; const major = n.split('.')[0]; return `v${major}`; }
  function setUpdateStatus(message,kind=''){ els.updateStatusText.textContent = message; els.updateStatusText.classList.toggle('updateFresh', kind==='fresh'); els.updateStatusText.classList.toggle('updateStale', kind==='stale'); }
  async function fetchRemoteVersion(){ const response=await fetch(`./version.json?ts=${Date.now()}`,{cache:'no-store'}); if(!response.ok) throw new Error('Version check failed'); const data=await response.json(); return data.version || data.label || data.appVersion || data.build; }
  function renderUpdateUi(){ els.versionPillBtn.classList.toggle('update', updateIsAvailable); els.applyUpdateBtn.classList.toggle('hidden', !updateIsAvailable); }
  function showUpdatePrompt(remote){ const normalized=normalizeVersion(remote); if(!normalized || dismissedUpdateVersion===normalized) return; els.updateToastText.textContent = `A newer version (${displayVersion(normalized)}) is available.`; els.updateToast.classList.remove('hidden'); }
  function dismissUpdatePrompt(){ dismissedUpdateVersion = latestRemoteVersion ? normalizeVersion(latestRemoteVersion) : dismissedUpdateVersion; els.updateToast.classList.add('hidden'); }
  async function checkForUpdate({quiet=false,auto=false}={}){ if(!auto) setUpdateStatus('Checking for updates…'); lastAutoUpdateCheck=Date.now(); try{ const remote=await fetchRemoteVersion(); latestRemoteVersion=remote; if(remote && isRemoteNewer(remote)){ updateIsAvailable=true; renderUpdateUi(); setUpdateStatus(`Update available: ${displayVersion(remote)}.`,'stale'); showUpdatePrompt(remote); if(!quiet && !auto) toast('Update available.'); return true; } updateIsAvailable=false; renderUpdateUi(); setUpdateStatus(`Spoons ${appVersionLabel()} is current.`,'fresh'); els.updateToast.classList.add('hidden'); if(!quiet && !auto) toast('App is up to date.'); return false; }catch(err){ if(!auto) setUpdateStatus('Could not check for updates.'); if(!quiet && !auto) toast('Update check failed.'); return false; } }
  async function clearAppCaches(){ if(!('caches' in window)) return; const keys=await caches.keys(); await Promise.all(keys.filter(k=>k.startsWith('spoons-pwa-')).map(k=>caches.delete(k))); }
  async function applyLatestVersion(){ if(applyingUpdateNow) return; applyingUpdateNow=true; setUpdateStatus('Applying update…'); try{ await clearAppCaches(); const reg = await navigator.serviceWorker?.getRegistration?.(); if(reg){ await reg.update(); if(reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'}); } window.location.reload(); }catch(err){ applyingUpdateNow=false; setUpdateStatus('Could not apply update.'); toast('Update failed.'); } }
  function registerServiceWorker(){ if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js').catch(()=>{}); } }
  function wireServiceWorkerUpdates(){ if(!('serviceWorker' in navigator)) return; navigator.serviceWorker.addEventListener('controllerchange', () => { if(applyingUpdateNow) return; applyingUpdateNow=true; window.location.reload(); }); }
  function startAutomaticUpdateChecks(){ setUpdateStatus(`Spoons ${appVersionLabel()} is running.`); checkForUpdate({quiet:true,auto:true}); clearInterval(updateCheckTimer); updateCheckTimer=setInterval(()=>checkForUpdate({quiet:true,auto:true}), 10*60*1000); const maybe=()=>{ if(Date.now()-lastAutoUpdateCheck>90*1000) checkForUpdate({quiet:true,auto:true}); }; window.addEventListener('focus', maybe); document.addEventListener('visibilitychange', () => { if(!document.hidden) maybe(); }); }
})();
