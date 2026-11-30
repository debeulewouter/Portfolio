// Projectpagina op de Work pagina.
//
// Klik je op een project, dan groeit het beeld uit de carrousel uit tot een eigen pagina:
// groot beeld met daarnaast de titel, je verhaal en de info.
// Sluit je (kruisje of Esc), dan krimpt het beeld terug naar zijn kaart.
//
// Alle inhoud komt uit de kaarten in work.html (de verborgen .card__case),
// dus je past een project maar op één plek aan.
//
// Let op: work.js en dit script delen dezelfde namen, daarom heten de variabelen
// hier anders (projectCards in plaats van cards, enzovoort).

// Alle projecten, niet de "Coming soon" kaart. In work.html staan ze van oud naar nieuw.
const projectCards = [...document.querySelectorAll('.card:not(.card--soon)')];

const view = document.querySelector('.project');
const viewClose = view.querySelector('.project__close');
const viewSound = view.querySelector('.project__sound');
const viewVolume = view.querySelector('.project__volume');
const viewPage = view.querySelector('.project__page');
const viewHero = view.querySelector('.project__hero');
const viewContent = view.querySelector('.project__content');
const viewIntro = view.querySelector('.project__intro');
const viewBar = view.querySelector('.project__bar');
// Het proces onder het project (hoe het gemaakt is). Niet elk project heeft er een.
const viewProcess = view.querySelector('.project__process');
const viewStage = viewProcess.querySelector('.process__stage');
// Wat achter een open project ligt: het menu en de carrousel
const behind = [...document.querySelectorAll('.nav, main')];
// Op een gsm en een staande tablet staan beeld en tekst onder elkaar.
// Liggend (laag scherm) staan ze naast elkaar, zoals op de computer.
const phone = window.matchMedia('(max-width: 768px) and (not ((max-height: 560px) and (orientation: landscape))), (max-width: 1200px) and (orientation: portrait)');

const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';   // zacht vertrekken, zacht landen (dezelfde curve als piece-in)
const FLIGHT = 700;   // zo lang vliegt het beeld tussen de kaart en de projectpagina, in milliseconden
const STEP_BREATH = 16;   // op een gsm: minstens zoveel wit onder het project en rond een processtap, in pixels
const MIN_FIT = 0.75;     // kleiner dan dit schaalt een blok nooit mee: daaronder worden de letters te klein

// De bewegende achtergrond (de <video class="backdrop"> achter alles) staat stil zolang een project open is.
// Speelt hij mee, dan lopen er twee video's met een verschillend tempo (achtergrond 24, project 25 beelden per
// seconde) en verlaagt Chrome het tempo van het hele scherm: de projectvideo slaat dan beelden over en hapert.
const backdrop = document.querySelector('.backdrop');

function holdBackdrop(hold) {
  if (!backdrop) return;
  if (hold) backdrop.pause();
  else backdrop.play().catch(() => {});
}

// Start de achtergrond pas (hij laadt soms later dan de pagina) terwijl er een project open staat? Dan meteen weer stil.
if (backdrop) {
  backdrop.addEventListener('play', () => {
    if (view.classList.contains('is-open')) backdrop.pause();
  });
}

let currentProject = 0;   // welk project open staat
let landHero = null;      // zet een vliegend beeld op zijn plek (zie flyHero)
let closingWithControl = false;


// ---------- Hulpfuncties ----------

// Zet stukken van de pagina uit (of weer aan): je kunt er dan niet op klikken en komt er met de
// Tab toets niet op. Voor alles wat achter een andere laag ligt of even onzichtbaar is.
function setInert(elements, inert) {
  elements.forEach((element) => {
    element.inert = inert;
  });
}


// ---------- De pagina vullen ----------

function fill(i) {
  const card = projectCards[i];

  viewPage.querySelector('.project__title').textContent = card.querySelector('.card__title').textContent;
  const caseContent = viewPage.querySelector('.project__case');
  caseContent.innerHTML = card.querySelector('.card__case').innerHTML;
  view.setAttribute('aria-label', card.querySelector('.card__title').textContent);

  // Het grote beeld: een kopie van wat in de kaart staat (foto, of de grijze placeholder).
  // Een video kopiëren we niet: de video van de kaart zelf verhuist hierheen (zie openProject).
  const cardImage = card.querySelector('.card__image');
  const cardVideo = cardImage.querySelector('video');
  const hasVideo = Boolean(cardVideo);
  viewHero.replaceChildren(...(hasVideo ? [] : [...cardImage.childNodes].map((node) => node.cloneNode(true))));
  viewHero.classList.toggle('placeholder', cardImage.classList.contains('placeholder'));
  viewHero.classList.toggle('project__hero--video', hasVideo);
  // Het vak krijgt de vorm van de video (uit width en height in work.html), zo snijden we niets weg
  const ratio = hasVideo ? cardVideo.width / cardVideo.height : 1;
  viewIntro.style.setProperty('--hero-ratio', ratio);
  viewIntro.classList.toggle('project__intro--wide', ratio > 1.2);
  // Een video kun je aanklikken om hem groot te bekijken (zie "Video groot bekijken")
  if (hasVideo) {
    viewHero.setAttribute('role', 'button');
    viewHero.setAttribute('tabindex', '0');
    viewHero.setAttribute('aria-label', 'Enlarge video');
  } else {
    ['role', 'tabindex', 'aria-label'].forEach((name) => viewHero.removeAttribute(name));
  }

  // Het proces: uit de verborgen .card__process van de kaart. De beelden hebben loading="lazy":
  // in de verborgen kaart laadt de browser ze nooit, hier pas als je ernaartoe scrolt.
  const cardProcess = card.querySelector('.card__process');
  viewProcess.hidden = !cardProcess;
  viewStage.innerHTML = cardProcess ? cardProcess.innerHTML : '';
  watchSteps();

  // Foto's uitpakken buiten het tekenen om, zodat een beeld nooit een beweging ophoudt
  viewPage.querySelectorAll('img').forEach((image) => {
    image.decoding = 'async';
  });

  viewPage.scrollTop = 0;
  view.classList.remove('is-scrolled');
}


// ---------- Animaties ----------

// Het beeld vliegt van de ene plek naar de andere. Een video vliegt zelf mee en blijft spelen:
// er is maar één video per kaart, die verhuist van de kaart naar het project en terug.
// Zo staat hij nooit stil en hoeft hij nergens op dezelfde tijd gezet te worden.
//
// Twee lagen die alleen schalen, zodat de grafische kaart de hele vlucht kan doen, los van de pagina:
//   - .project-ghost is de rechthoek die je ziet en snijdt af wat erbuiten valt;
//   - .project-ghost__image zit erin en heeft de maat van het grote beeld. Hij schaalt in de andere
//     richting terug, zodat het beeld samen nooit uitgerekt wordt en de rechthoek altijd helemaal vult.
//
// cardImage is het beeld in de carrousel. Dat verbergen we tijdens de vlucht,
// anders zie je het beeld twee keer: de kaart en de kopie die erheen vliegt.
// home is waar de video na de landing woont: het grote beeld of de kaart.
function flyHero(from, to, cardImage, video, home) {
  // De lagen krijgen de maat van het grote beeld: alleen daar staat het hele beeld in.
  // Bij openen is dat de bestemming, bij sluiten het vertrekpunt.
  const opening = view.classList.contains('is-open');
  const big = opening ? to : from;

  const ghost = document.createElement('div');
  ghost.className = 'project-ghost';
  Object.assign(ghost.style, {
    top: `${big.top}px`,
    left: `${big.left}px`,
    width: `${big.width}px`,
    height: `${big.height}px`,
  });
  // Een foto of placeholder kopiëren we, een video verhuist hieronder zelf mee
  const image = viewHero.cloneNode(!video);
  image.classList.add('project-ghost__image');
  ghost.append(image);
  document.body.append(ghost);
  if (video) {
    image.append(video);   // verhuizen pauzeert een video, dus meteen weer starten
    keepPlaying(video);
  }
  // Met opacity en niet met visibility: Safari tekent een video die start terwijl hij
  // visibility: hidden heeft, daarna maar half.
  viewHero.style.opacity = '0';
  cardImage.style.opacity = '0';

  // De vlucht in 30 kleine stukjes: de zichtbare rechthoek gaat in een rechte lijn van de ene plek naar
  // de andere, en op elk stukje vult het beeld die rechthoek precies.
  const mix = (a, b, part) => a + (b - a) * part;
  const ghostSteps = [];
  const imageSteps = [];
  for (let k = 0; k <= 30; k++) {
    const left = mix(from.left, to.left, k / 30);
    const top = mix(from.top, to.top, k / 30);
    const scaleX = mix(from.width, to.width, k / 30) / big.width;
    const scaleY = mix(from.height, to.height, k / 30) / big.height;
    // Zo groot dat de rechthoek helemaal gevuld is. Onderweg een haar groter (niet te zien):
    // Safari rekent de twee lagen net iets anders uit, en dan zie je anders soms een lege rand.
    const cover = Math.max(scaleX, scaleY) * (k === 0 || k === 30 ? 1 : 1.006);

    ghostSteps.push({ transform: `translate(${left - big.left}px, ${top - big.top}px) scale(${scaleX}, ${scaleY})` });
    imageSteps.push({ transform: `scale(${cover / scaleX}, ${cover / scaleY})` });
  }

  const timing = { duration: FLIGHT, easing: EASE, fill: 'forwards' };
  const flight = ghost.animate(ghostSteps, timing);
  const parts = [flight, image.animate(imageSteps, timing)];
  // Een kaart opzij is vervaagd: het beeld wordt tijdens de vlucht vol, niet in één klap
  if (opening) {
    parts.push(ghost.animate({ opacity: [getComputedStyle(cardImage.closest('.card')).opacity, 1] }, timing));
  }
  // Allemaal op exact hetzelfde moment starten: lopen de twee lagen uit de pas, dan zie je een lege rand
  const startTime = document.timeline.currentTime;
  parts.forEach((part) => {
    part.startTime = startTime;
  });

  // Geland (of onderbroken door een nieuwe klik): de video naar zijn plek, de lagen weg
  landHero = () => {
    flight.cancel();   // een onderbroken vlucht mag niet later alsnog landen
    if (video) {
      home.append(video);
      keepPlaying(video);
    }
    ghost.remove();
    viewHero.style.opacity = '';
    cardImage.style.opacity = '';
    landHero = null;
  };
  flight.onfinish = landHero;
}


// ---------- De tekst laten passen ----------

// Naast elkaar (computer, liggende gsm): de tekst mag nooit hoger zijn dan het beeld, en de pagina
// scrolt niet. Past hij niet, dan maken we het BEELD kleiner, nooit de tekst: kleine tekst is slecht leesbaar.
// Onder elkaar (gsm rechtop, staande tablet): het beeld staat over de volle breedte en de pagina mag
// scrollen. Daar valt niets te passen.
// Dit meet de pagina, dus het gebeurt alleen bij openen en als je het venster groter of kleiner maakt.
//
// Het proces staat onder het project, buiten het eerste scherm. Meten doen we dus alleen het eerste scherm:
// de hoogte onder de rij met het kruisje, min de witruimte onderaan. Zoveel plaats krijgt het project ook
// (minHeight), zodat het eerste scherm er precies zo uitziet als zonder proces en het proces pas daaronder begint.
function firstScreen() {
  return viewPage.clientHeight - viewBar.offsetHeight - parseFloat(getComputedStyle(viewPage).paddingBottom);
}

function pageFits() {
  return Math.max(viewHero.offsetHeight, viewContent.offsetHeight) <= firstScreen() + 1;
}

function textFits() {
  return pageFits() && viewContent.offsetHeight <= viewHero.offsetHeight + 1;
}

// Hoe hoog beeld en tekst van het project samen zijn (gsm rechtop en staande tablet: onder elkaar)
function introHeight() {
  return viewContent.offsetTop + viewContent.offsetHeight - viewHero.offsetTop;
}

// Laat een blok als geheel meeschalen (--fit in de CSS: beeld, letters en witruimte samen) tot fits() klopt.
// Alles schaalt evenredig, dus de eerste gok (wanted) klopt bijna altijd; door afronding van letters kan het
// een fractie schelen, dan gaat het in kleine stapjes verder omlaag. Kleiner dan MIN_FIT wordt een blok nooit.
function fitBlock(element, wanted, fits) {
  let fit = Math.max(MIN_FIT, Math.min(1, wanted));
  element.style.setProperty('--fit', fit.toFixed(3));
  for (let tries = 0; tries < 10 && fit > MIN_FIT && !fits(); tries++) {
    fit = Math.max(MIN_FIT, fit - 0.01);
    element.style.setProperty('--fit', fit.toFixed(3));
  }
}

function fitText() {
  viewIntro.style.setProperty('--hero-scale', 1);
  viewIntro.style.removeProperty('--fit');
  viewIntro.style.minHeight = '';
  if (phone.matches) {
    // Gsm rechtop en staande tablet: het project vult minstens het hele eerste scherm, zodat je eerst alleen
    // het project ziet. Het proces begint pas als je scrolt.
    const room = visibleHeight() - viewBar.offsetHeight;
    // Past het project niet op het eerste scherm (het vierkante beeld van Pyro is hoog, of het scherm is klein),
    // dan schaalt het hele blok mee, net zoveel als nodig: zo zie je altijd alles meteen, zo groot als het kan.
    const height = introHeight();
    if (height + STEP_BREATH > room) {
      fitBlock(viewIntro, (room - STEP_BREATH) / height, () => introHeight() + STEP_BREATH <= room);
    }
    viewIntro.style.minHeight = `${room}px`;
    pinProcess();
    return;
  }
  viewIntro.style.minHeight = `${firstScreen()}px`;

  // Tijdens het meten geen scrollbalk: die neemt breedte in en zou de tekst anders laten afbreken
  viewPage.style.overflowY = 'hidden';

  // Lukt "niet hoger dan het beeld" niet (een heel laag scherm), dan is niet scrollen genoeg.
  // Lukt ook dat niet (de allerkleinste schermen), dan scrolt de pagina een klein beetje:
  // liever dat dan te kleine tekst. Het beeld blijft dan klein, zodat de tekst zo breed mogelijk is.
  if (!textFits() && !shrinkHero(textFits)) {
    viewIntro.style.setProperty('--hero-scale', 1);
    if (!pageFits() && !shrinkHero(pageFits)) viewIntro.style.setProperty('--hero-scale', 0.6);
  }
  viewPage.style.overflowY = '';
  pinProcess();   // pas na het passen: het project bepaalt waar het proces begint
}

// Zoek het grootste beeld tussen 60% en 100% waarbij fits() klopt: van groot naar klein proberen.
// Halveren kan hier niet: bij een liggende video wordt het beeld sneller laag dan de tekst,
// dus soms past een middenmaat wel en de kleinste maat niet.
// Kleiner dan 60% maken we het beeld nooit. Geeft terug of het gelukt is.
function shrinkHero(fits) {
  for (let scale = 0.98; scale >= 0.6; scale -= 0.02) {
    viewIntro.style.setProperty('--hero-scale', scale);
    if (fits()) return true;
  }
  return false;
}

let fitFrame = null;
window.addEventListener('resize', () => {
  const zoomVideo = zoomLayer.querySelector('video');
  if (zoomVideo && isZoomed()) placeZoomVideo(zoomVideo);
  if (!view.classList.contains('is-open') || fitFrame) return;
  fitFrame = requestAnimationFrame(() => {
    fitFrame = null;
    fitText();
  });
});


// ---------- Openen en sluiten ----------

// Waar het beeld terechtkomt als de kaart op ware grootte staat. Stond het project opzij in de carrousel,
// dan schuift het bij het sluiten naar het midden, maar de browser maakt de kaart (card-focus in style.css)
// pas een beeldje later groot. Meten we gewoon, dan vliegt het beeld naar de kleine maat en springt het daarna.
function restingRect(cardElement, image) {
  const cardRect = cardElement.getBoundingClientRect();
  const imageRect = image.getBoundingClientRect();
  const scale = cardRect.width / cardElement.offsetWidth;
  const centerX = cardRect.left + cardRect.width / 2;
  const centerY = cardRect.top + cardRect.height / 2;

  return {
    left: centerX + (imageRect.left - centerX) / scale,
    top: centerY + (imageRect.top - centerY) / scale,
    width: imageRect.width / scale,
    height: imageRect.height / scale,
  };
}

function openProject(i, addHistory = true) {
  // Vliegt het beeld nog (heel snel open en weer dicht)? Dan eerst op zijn plek zetten.
  if (landHero) landHero();

  currentProject = i;
  // De vorige keer weghalen: zo start de animatie hieronder opnieuw (fitText ververst de pagina tussendoor).
  // Pas daarna weer aanzetten: tijdens het meten mag de tekst niet verschoven staan.
  view.classList.remove('is-entering');
  fill(i);
  fitText();

  const cardImage = projectCards[i].querySelector('.card__image');
  const from = cardImage.getBoundingClientRect();
  const video = cardImage.querySelector('video');
  // De andere video's hoeven niet te spelen achter de projectpagina
  document.querySelectorAll('.card__image video').forEach((other) => {
    if (other !== video) other.pause();
  });
  view.classList.add('is-open');
  holdBackdrop(true);
  document.body.classList.add('no-scroll');
  setInert(behind, true);
  // Een stap in de geschiedenis van de browser: zo sluit de terugknop het project (zie "Klikken en toetsen").
  // Zonder adres erbij: de link in de adresbalk blijft dezelfde en Umami telt geen extra bezoek.
  if (addHistory) history.pushState({ project: true, projectIndex: i }, '');
  viewClose.focus({ preventScroll: true });

  if (lessMotion) {
    if (video) viewHero.append(video);
    return;
  }
  flyHero(from, viewHero.getBoundingClientRect(), cardImage, video, viewHero);
  // Teller, titel, verhaal en info komen stuk per stuk binnen, zoals op Me en Contact (piece-in in style.css)
  view.classList.add('is-entering');
  scheduleNudge();
}

// wentBack: je ging terug met de terugknop van de browser, of veegde terug op je gsm.
// Dan is het project meteen weg, zonder animatie: bij het vegen toont de browser zelf al de vorige
// pagina, en een tweede animatie erachteraan ziet eruit als een hapering.
function closeProject(wentBack = false) {
  stopNudge(true);
  if (landHero) landHero();
  // Staat de video nog groot, of krimpt hij nog terug? Dan staat hij meteen weer in het project.
  if (isZoomed()) zoomOut();
  if (zoomAnimation) zoomAnimation.onfinish();

  const heroRect = viewHero.getBoundingClientRect();
  const video = viewHero.querySelector('video');

  view.classList.toggle('is-instant', wentBack);
  view.classList.remove('is-open');
  holdBackdrop(false);
  document.body.classList.remove('no-scroll');
  setInert(behind, false);
  // Laat de carrousel weten welk project open stond, dan zet hij dat in het midden
  document.dispatchEvent(new CustomEvent('project:close', { detail: { index: currentProject } }));
  projectCards[currentProject].focus({ preventScroll: true });

  const card = projectCards[currentProject].querySelector('.card__image');

  // Staat het grote beeld nog (deels) in beeld? Dan krimpt het terug naar zijn kaart.
  // Ben je ver naar beneden gescrold, dan verdwijnt de pagina gewoon.
  if (!lessMotion && !wentBack && heroRect.bottom > 0) {
    flyHero(heroRect, restingRect(projectCards[currentProject], card), card, video, card);
  } else if (video) {
    card.append(video);
    keepPlaying(video);
  }
}


// ---------- Video groot bekijken ----------

// Klik op de video in het project: hij groeit tot hij het scherm vult (helemaal zichtbaar,
// niet bijgesneden) en de rest van de pagina vervaagt. Klik nog eens (of Esc) en hij krimpt terug.
//
// We verhuizen de echte video naar een laag boven de pagina (.project-zoom), zodat hij gewoon
// verder speelt. De beweging is weer alleen schalen en bijsnijden, zoals bij flyHero.
const zoomLayer = document.createElement('div');
zoomLayer.className = 'project-zoom';
zoomLayer.hidden = true;
zoomLayer.tabIndex = -1;   // zodat hij focus kan krijgen (voor Esc en schermlezers)
view.append(zoomLayer);

let zoomAnimation = null;

function isZoomed() {
  return view.classList.contains('is-zoomed');
}

// De grote maat: zo groot mogelijk op het scherm, met wat witruimte rond, in de vorm van de video
function zoomRect(video) {
  // Zelfde maateenheid als --u in de CSS: op een scherm groter dan 1920x1080 groeit de witruimte mee
  const unit = Math.max(1, Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
  const space = window.innerWidth <= 768 ? 16 : 48 * unit;
  const ratio = (video.videoWidth || video.width) / (video.videoHeight || video.height);
  const width = Math.min(window.innerWidth - 2 * space, (window.innerHeight - 2 * space) * ratio);
  const height = width / ratio;
  return {
    left: (window.innerWidth - width) / 2,
    top: (window.innerHeight - height) / 2,
    width,
    height,
  };
}

function placeZoomVideo(video) {
  const big = zoomRect(video);
  Object.assign(video.style, {
    left: `${big.left}px`,
    top: `${big.top}px`,
    width: `${big.width}px`,
    height: `${big.height}px`,
  });
  // Het labeltje voor het geluid komt in de hoek rechtsonder van de video (zie .project__audio in de CSS)
  view.style.setProperty('--zoom-right', `${window.innerWidth - big.left - big.width}px`);
  view.style.setProperty('--zoom-bottom', `${window.innerHeight - big.top - big.height}px`);
  return big;
}

// Transform en bijsnijden waarmee de grote video er precies uitziet als het kleine beeld in het project
function heroLook(big, hero) {
  const scale = Math.max(hero.width / big.width, hero.height / big.height);
  const clipX = (big.width - hero.width / scale) / 2;
  const clipY = (big.height - hero.height / scale) / 2;
  return {
    transform: `translate(${hero.left + hero.width / 2 - big.left - (scale * big.width) / 2}px, ${hero.top + hero.height / 2 - big.top - (scale * big.height) / 2}px) scale(${scale})`,
    clipPath: `inset(${clipY}px ${clipX}px)`,
  };
}

// Geluid aan of uit. Geluid kan alleen in de grote weergave; terug in het project is hij altijd stil.
// Het schuifje volgt mee: staat het geluid uit, dan staat het schuifje helemaal links.
function setSound(on) {
  const video = zoomLayer.querySelector('video');
  if (video) {
    if (on && video.volume === 0) video.volume = 1;   // aanzetten met het volume op nul zou niets doen
    video.muted = !on;
  }
  viewSound.setAttribute('aria-pressed', String(on));
  const level = on && video ? video.volume : 0;
  viewVolume.value = level;
  viewVolume.style.setProperty('--volume', level);   // tot waar de lijn wit is (zie .project__volume in de CSS)
}

viewSound.addEventListener('click', () => {
  setSound(viewSound.getAttribute('aria-pressed') !== 'true');
});

// Schuiven regelt hoe luid de video is. Helemaal naar links = geluid uit.
viewVolume.addEventListener('input', () => {
  const video = zoomLayer.querySelector('video');
  const level = Number(viewVolume.value);
  if (video && level > 0) video.volume = level;
  setSound(level > 0);
});

// Heeft de video een geluidsspoor? Elke browser vertelt dat op zijn eigen manier.
function hasAudio(video) {
  if (video.audioTracks) return video.audioTracks.length > 0;             // Safari
  if (video.mozHasAudio !== undefined) return video.mozHasAudio;          // Firefox
  return video.webkitAudioDecodedByteCount > 0;                           // Chrome
}

function keepPlaying(video) {
  if (!lessMotion) video.play().catch(() => {});
}

function zoomIn() {
  const video = viewHero.querySelector('video');
  if (!video || isZoomed()) return;
  zoomAnimation?.finish();

  const hero = viewHero.getBoundingClientRect();
  zoomLayer.hidden = false;
  zoomLayer.append(video);   // verhuizen pauzeert een video, dus meteen weer starten
  // Groot = met geluid. Dat mag van de browser, omdat je zelf net op de video klikte.
  // Weigert een browser het toch, dan speelt de video stil verder en kun je het icoon gebruiken.
  setSound(true);
  video.play().catch(() => {
    if (!isZoomed() || video.parentElement !== zoomLayer) return;
    setSound(false);
    video.play().catch(() => {});
  });
  const big = placeZoomVideo(video);
  // Geluidsknop alleen bij een video die geluid heeft. Sommige browsers weten dat pas
  // als de video speelt, dus we kijken nog een keer zodra hij loopt.
  const checkSound = () => view.classList.toggle('has-sound', hasAudio(video));
  checkSound();
  video.addEventListener('timeupdate', checkSound, { once: true });
  view.classList.add('is-zoomed');
  // De pagina (met het kruisje erin) is nu vervaagd: dan kom je er met de Tab toets ook niet meer op
  setInert([viewPage], true);
  zoomLayer.focus({ preventScroll: true });

  if (lessMotion) return;
  zoomAnimation = video.animate(
    [heroLook(big, hero), { transform: 'none', clipPath: 'inset(0px 0px)' }],
    { duration: 600, easing: EASE }
  );
}

function zoomOut() {
  if (!isZoomed()) return;
  const video = zoomLayer.querySelector('video');
  zoomAnimation?.finish();
  setSound(false);
  if (lessMotion) video.pause();
  view.classList.remove('is-zoomed');
  setInert([viewPage], false);

  const putBack = () => {
    zoomAnimation = null;
    video.getAnimations().forEach((animation) => animation.cancel());
    video.removeAttribute('style');
    viewHero.append(video);
    keepPlaying(video);
    zoomLayer.hidden = true;
    viewHero.focus({ preventScroll: true });
  };
  if (lessMotion) return putBack();

  const big = zoomRect(video);
  zoomAnimation = video.animate(
    [{ transform: 'none', clipPath: 'inset(0px 0px)' }, heroLook(big, viewHero.getBoundingClientRect())],
    { duration: 500, easing: EASE, fill: 'forwards' }
  );
  zoomAnimation.onfinish = putBack;
}

zoomLayer.addEventListener('click', zoomOut);


// ---------- Klikken en toetsen ----------

projectCards.forEach((card, i) => {
  card.addEventListener('click', (event) => {
    event.preventDefault();
    openProject(i);
  });
});

function requestProjectClose() {
  if (closingWithControl) return;
  if (!history.state?.project) {
    closeProject();
    return;
  }
  // Wacht op popstate, zodat een snelle nieuwe klik geen extra stap in de geschiedenis maakt.
  closingWithControl = true;
  history.back();
}

viewClose.addEventListener('click', requestProjectClose);

// Terug sluit het project. Vooruit opent hetzelfde project zonder een nieuwe stap toe te voegen.
window.addEventListener('popstate', (event) => {
  const wentBack = !closingWithControl;
  closingWithControl = false;
  const index = event.state?.projectIndex;
  if (event.state?.project && Number.isInteger(index) && projectCards[index]) {
    if (view.classList.contains('is-open')) {
      if (currentProject === index) return;
      closeProject(true);
    }
    openProject(index, false);
  } else if (view.classList.contains('is-open')) {
    closeProject(wentBack);
  }
});

// Herladen terwijl een project open stond: keer terug naar de carrousel.
if (history.state?.project) history.back();

// ---------- Proces: gestapeld ----------

// Op elk scherm blijft elke stap even staan en schuift de volgende eroverheen
// (zie .process--stack in de CSS; dat doet de browser zelf). Hier zetten we alleen de maten:
// net onder de rij met het kruisje, en zo hoog als het scherm eronder.
// Op een gsm rechtop en een staande tablet staat de tekst onder het beeld, in dezelfde stap.
// Met minder beweging, of als een stap niet op het scherm past (een kleine gsm met een hoog beeld),
// staan de stappen gewoon onder elkaar: liever dat dan tekst die onder de volgende stap verdwijnt.

// Een gsm of tablet: daar kan een balk van de browser over de pagina liggen, en past niet elke stap op het scherm.
const lowLandscape = window.matchMedia('(max-height: 560px) and (orientation: landscape)');
// 100svh is de schermhoogte met alle balken van de browser zichtbaar: het kleinste stuk dat je zeker ziet.
const svhProbe = document.createElement('div');
svhProbe.style.cssText = 'position: fixed; top: 0; left: 0; width: 0; height: 100svh; visibility: hidden; pointer-events: none;';
document.body.append(svhProbe);

// Hoeveel van de projectpagina je echt ziet. Op de computer is dat gewoon de pagina zelf.
function visibleHeight() {
  if (!phone.matches && !lowLandscape.matches) return viewPage.clientHeight;
  const viewport = window.visualViewport;
  const seen = viewport && viewport.scale === 1 ? viewport.height : Infinity;   // ingezoomd met twee vingers telt niet
  return Math.min(viewPage.clientHeight, svhProbe.offsetHeight || Infinity, seen);
}

// Hoe hoog beeld en tekst van een stap samen zijn
function stepHeight(step) {
  const parts = [...step.children].map((part) => part.getBoundingClientRect());
  return Math.max(...parts.map((part) => part.bottom)) - Math.min(...parts.map((part) => part.top));
}

// Scrollen per scherm. Staan de stappen gestapeld, dan klikt de pagina vast (scroll-snap in de CSS) op het project
// en op elke stap: je blijft nooit halverwege tussen twee stappen hangen, en elke veeg of scroll gaat één stap verder.
// De browser doet het scrollen zelf; hier zetten we alleen onzichtbare ankers op de plaatsen waar de pagina
// moet stilstaan. De stappen zelf zijn sticky en verschuiven tijdens het scrollen: daarom vaste ankers ernaast.
let snapPoints = [];   // waar de pagina mag stilstaan (scrollTop): het project en elke stap

function placeSnaps(steps) {
  viewProcess.querySelectorAll('.process__snap').forEach((snap) => snap.remove());
  viewProcess.style.removeProperty('--stack-end');
  snapPoints = [];
  // Alleen als ook het project zelf op het scherm past: anders zou je de onderkant ervan niet kunnen lezen
  const snapping = steps.length > 0 && viewBar.offsetHeight + viewIntro.offsetHeight <= viewPage.clientHeight + 1;
  viewPage.classList.toggle('is-snapping', snapping);
  if (steps.length > 0) {
    // De pagina eindigt precies bij de laatste stap. Zonder dit kun je nog een stukje verder scrollen (de witruimte
    // onderaan de pagina) en schuift de laatste stap hoger dan de andere.
    const pageBottom = parseFloat(getComputedStyle(viewPage).paddingBottom) || 0;
    const stageHeight = visibleHeight() - viewBar.offsetHeight;
    const below = viewPage.clientHeight - viewBar.offsetHeight - stageHeight;   // ligt er een balk van de browser over de pagina, dan zoveel
    viewProcess.style.setProperty('--stack-end', `${below - pageBottom}px`);
  }
  if (!snapping) return;
  viewPage.style.setProperty('--snap-top', `${viewBar.offsetHeight}px`);
  // Waar de bovenkant van het scherm moet staan zodat een stap precies onder de rij met het kruisje ligt,
  // gemeten vanaf de bovenkant van het proces
  let top = viewStage.getBoundingClientRect().top - viewProcess.getBoundingClientRect().top - viewBar.offsetHeight;
  const processTop = viewProcess.getBoundingClientRect().top - viewPage.getBoundingClientRect().top + viewPage.scrollTop;
  snapPoints.push(0);
  steps.forEach((step) => {
    const snap = document.createElement('span');
    snap.className = 'process__snap';
    snap.style.top = `${top}px`;
    viewProcess.append(snap);
    snapPoints.push(processTop + top);
    top += step.offsetHeight;
  });
}

// Met het muiswiel, een trackpad of het toetsenbord: één beweging is één stap. De browser klikt zelf wel vast na
// een veeg op een aanraakscherm, maar één tik van een muiswiel is te klein en zou terugveren. Daarom scrollen we
// hier zelf naar de volgende of vorige stap.
let snapIndex = 0;        // de stap waar we staan of naartoe gaan
let snapBusyUntil = 0;    // tot dan loopt de beweging nog: verdere wielbewegingen tellen niet
let lastWheelTime = 0;
let lastWheelSize = 0;

function nearestSnap() {
  const here = viewPage.scrollTop;
  let best = 0;
  snapPoints.forEach((point, index) => {
    if (Math.abs(point - here) < Math.abs(snapPoints[best] - here)) best = index;
  });
  return best;
}

function stepSnap(direction) {
  const now = performance.now();
  if (now >= snapBusyUntil) snapIndex = nearestSnap();
  const next = Math.max(0, Math.min(snapPoints.length - 1, snapIndex + direction));
  if (next === snapIndex) return;
  snapIndex = next;
  snapBusyUntil = now + 650;
  viewPage.scrollTo({ top: snapPoints[next], behavior: 'smooth' });
}

viewPage.addEventListener('wheel', (event) => {
  if (!viewPage.classList.contains('is-snapping') || event.ctrlKey || snapPoints.length === 0) return;   // ctrl + wiel = inzoomen
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  event.preventDefault();
  const now = performance.now();
  const size = Math.abs(event.deltaY) * (event.deltaMode === 1 ? 32 : 1);   // sommige muizen tellen in regels
  const pause = now - lastWheelTime;
  const fading = size < lastWheelSize || size < 20;   // een trackpad rolt na een veeg nog even uit, steeds zwakker
  lastWheelTime = now;
  lastWheelSize = size;
  if (now < snapBusyUntil) return;
  if (pause < 80 && fading) return;   // de staart van de vorige beweging
  if (size < 4) return;
  stepSnap(event.deltaY > 0 ? 1 : -1);
}, { passive: false });

function pinProcess() {
  const steps = [...viewStage.querySelectorAll('.process__step')];
  viewProcess.style.removeProperty('--fit');
  const stack = !lessMotion && steps.length > 0 && !viewProcess.hidden;
  viewProcess.classList.toggle('process--stack', stack);
  if (!stack) {
    placeSnaps([]);
    return;
  }
  const stage = visibleHeight() - viewBar.offsetHeight;
  viewProcess.style.setProperty('--stage-top', `${viewBar.offsetHeight}px`);
  // Elke stap vult het hele scherm onder de rij met het kruisje (de CSS houdt wit rond het beeld)
  viewProcess.style.setProperty('--stage-height', `${stage}px`);
  if (!phone.matches && !lowLandscape.matches) {
    placeSnaps(steps);
    return;
  }
  // Gsm rechtop en staande tablet (beeld boven de tekst): is een stap te hoog voor het scherm (het vierkante beeld
  // van Pyro op een kleine gsm), dan schalen alle stappen van dit project samen mee, net zoveel als de hoogste
  // stap nodig heeft. Zo stapelt elk project en horen de stappen bij elkaar.
  if (phone.matches) {
    const tallest = () => Math.max(...steps.map(stepHeight));
    const height = tallest();
    if (height + 2 * STEP_BREATH > stage) {
      fitBlock(viewProcess, (stage - 2 * STEP_BREATH) / height, () => tallest() + 2 * STEP_BREATH <= stage);
    }
  }
  // Past elke stap (beeld en tekst samen) nu op het scherm? Zo niet, dan niet stapelen.
  const fits = steps.every((step) => Math.max(stepHeight(step), step.offsetHeight) <= stage + 1);
  if (!fits) {
    viewProcess.classList.remove('process--stack');
    viewProcess.style.removeProperty('--fit');
  }
  placeSnaps(fits ? steps : []);
}

// Scrol je naar het proces, dan krijgt de rij met het kruisje een witte strook (zie .is-scrolled in de CSS):
// zo schuiven de beelden eronderdoor en staat het kruisje nooit over een beeld.
viewPage.addEventListener('scroll', () => {
  const scrolled = viewPage.scrollTop > 0;
  const changed = scrolled !== view.classList.contains('is-scrolled');
  view.classList.toggle('is-scrolled', scrolled);
  if (scrolled) stopNudge();
  if (changed) enterSteps();
}, { passive: true });


// ---------- Proces: de tekst komt binnen ----------

// De tekst van een stap komt binnen zoals die van het project als je het opent: eerst de zin, dan de uitleg,
// dan het lijstje (piece-in in de CSS, via .is-in op de stap). Dat start zodra de helft van de tekst in beeld
// geschoven is, dus als de stap bijna op zijn plek staat. Schuift een stap weer helemaal uit beeld (je scrolt terug
// omhoog), dan begint hij de volgende keer opnieuw. Een stap die onder de volgende ligt, houdt zijn tekst:
// scrol je terug, dan staat hij er nog.
// De browser kijkt zelf wat in beeld is (IntersectionObserver): er draait geen script tijdens het scrollen.
const stepsInView = new Set();   // de stappen waarvan de tekst nu in beeld staat

const stepWatcher = !lessMotion && 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const step = entry.target.closest('.process__step');
      if (entry.intersectionRatio >= 0.5) stepsInView.add(step);
      else if (!entry.isIntersecting) stepsInView.delete(step);   // pas weg als er niets meer van te zien is
    });
    enterSteps();
  }, { root: viewPage, threshold: [0, 0.5] })
  : null;

// Bij elk project dat opent: de nieuwe stappen in het oog houden
function watchSteps() {
  viewProcess.classList.toggle('process--pieces', Boolean(stepWatcher));
  if (!stepWatcher) return;
  stepWatcher.disconnect();
  stepsInView.clear();
  viewStage.querySelectorAll('.process__text').forEach((text) => stepWatcher.observe(text));
}

// Alleen als je echt gescrold hebt. Bij de hint (de pagina piept even naar stap 1, zie hieronder) komt de tekst
// ook in beeld, maar dan staat hij er gewoon: de animatie is voor het moment dat je zelf naar de stap gaat.
function enterSteps() {
  const scrolled = viewPage.scrollTop > 0;
  viewStage.querySelectorAll('.process__step').forEach((step) => {
    step.classList.toggle('is-in', scrolled && stepsInView.has(step));
  });
}


// ---------- Hint: de pagina schuift even ----------

// Je ziet eerst alleen het project, en niets verraadt dat eronder het proces staat. Daarom schuift de inhoud
// kort na het openen vanzelf een stuk omhoog, tot je het begin van stap 1 ziet, en veert dan terug.
// Scrol je niet, dan gebeurt het na een paar seconden nog één keer. Zodra je zelf scrolt of het scherm aanraakt
// stopt het. De hint komt bij elk project dat je opent.
// Het is geen echt scrollen maar een verschuiving (transform): zo botst het niet met het vastklikken per scherm.
let nudgeTimers = [];
let nudgeMoves = [];

// instant: meteen terug op zijn plek (bij het sluiten). Anders glijdt de inhoud kort terug, zodat het niet verspringt.
function stopNudge(instant = false) {
  nudgeTimers.forEach(clearTimeout);
  nudgeTimers = [];
  let back = null;
  nudgeMoves.forEach((move) => {
    const part = move.effect.target;
    const now = getComputedStyle(part).transform;
    move.onfinish = null;
    move.cancel();
    if (!instant && now !== 'none') back = part.animate([{ transform: now }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  });
  nudgeMoves = [];
  // De stappen krijgen hun witte vlak terug (zie clearPanels): meteen als je echt scrolt, want dan moet een stap
  // het project bedekken; anders pas als de inhoud weer op zijn plek staat
  if (back && viewPage.scrollTop === 0) back.onfinish = () => clearPanels(false);
  else clearPanels(false);
}

// Tijdens de hint zijn de witte vlakken van de stappen doorzichtig. Anders schuift er onderaan een wit vlak over
// de bewegende achtergrond, terwijl je het project nog ziet: zo komt alleen het beeld en de tekst van stap 1 piepen.
function clearPanels(clear) {
  viewStage.querySelectorAll('.process__step').forEach((step) => {
    step.style.background = clear ? 'transparent' : '';
  });
}

function nudge() {
  nudgeMoves = [];
  if (!view.classList.contains('is-open') || isZoomed() || viewPage.scrollTop > 0 || viewProcess.hidden) return;
  const image = viewStage.querySelector('.process__step img');
  if (!image) return;
  const seen = visibleHeight();
  const bottom = viewPage.getBoundingClientRect().top + seen;
  // Zo ver dat de bovenkant van het beeld van stap 1 goed in beeld komt, maar nooit meer dan een halve schermhoogte
  const distance = Math.max(72, Math.min(seen * 0.45, image.getBoundingClientRect().top - bottom + seen * 0.1));
  const frames = [
    { transform: 'translateY(0)', easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
    { transform: `translateY(${-distance}px)`, offset: 0.4 },
    { transform: `translateY(${-distance}px)`, offset: 0.58, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
    { transform: 'translateY(0)' },
  ];
  // De inhoud verschuift, niet de vakken waar de pagina op vastklikt (het project en de ankers van het proces)
  nudgeMoves = [viewHero, viewContent, viewStage].map((part) => part.animate(frames, { duration: 1700 }));
  clearPanels(true);
  nudgeMoves[0].onfinish = () => clearPanels(false);
}

function scheduleNudge() {
  stopNudge(true);
  if (lessMotion) return;
  // Eerst komt de tekst van het project rustig binnen (piece-in in de CSS, klaar na ongeveer 2,4 s): pas daarna de hint
  nudgeTimers = [setTimeout(nudge, 3000), setTimeout(nudge, 8500)];
}

// Raak je het scherm aan (of scrol je met een wiel), dan neem jij het over
viewPage.addEventListener('touchstart', () => stopNudge(), { passive: true });
viewPage.addEventListener('wheel', () => stopNudge(), { passive: true });

viewHero.addEventListener('click', zoomIn);
// Met het toetsenbord: Enter of spatie op de video
viewHero.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    zoomIn();
  }
});

// Esc: eerst de grote video terug, nog eens Esc sluit het project
document.addEventListener('keydown', (event) => {
  if (!view.classList.contains('is-open')) return;
  if (event.key === 'Escape') {
    if (isZoomed()) zoomOut();
    else requestProjectClose();
    return;
  }
  // Pijltjes, Page Up/Down en spatie: één stap verder of terug (zie "Scrollen per scherm")
  if (isZoomed() || !viewPage.classList.contains('is-snapping') || event.target === viewHero) return;
  const down = ['ArrowDown', 'PageDown'].includes(event.key) || (event.key === ' ' && !event.shiftKey);
  const up = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === ' ' && event.shiftKey);
  if (!down && !up) return;
  event.preventDefault();
  stepSnap(down ? 1 : -1);
});
