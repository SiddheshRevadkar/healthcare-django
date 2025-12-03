/* Clean app.js without sidebar — STT, Translation, TTS, UI animations */

/* --------- UI refs --------- */
const origDiv = document.getElementById("orig");
const transDiv = document.getElementById("trans");
const srcLangSel = document.getElementById("srcLang");
const tgtLangSel = document.getElementById("tgtLang");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");
const btnSpeakTrans = document.getElementById("btnSpeakTrans");
const clearOriginal = document.getElementById("clearOriginal");
const clearTranslation = document.getElementById("clearTranslation");
const micPulse = document.getElementById("micPulse");
const waveform = document.getElementById("waveform");
const floatingArea = document.getElementById("floatingArea");
const autoPlay = document.getElementById("autoPlay");
const toggleDark = document.getElementById("toggleDark");

let recognition = null;
let currentFinal = "";

/* ---------- DARK MODE ---------- */
function setDark(val){
  if(val) document.body.classList.add("dark");
  else document.body.classList.remove("dark");
  localStorage.setItem("dark", val ? "1" : "0");
}
setDark(localStorage.getItem("dark") === "1");

toggleDark.addEventListener("click", () => {
  setDark(!document.body.classList.contains("dark"));
});

/* ---------- Floating cards ---------- */
function pushFloatingCard(text){
  const el = document.createElement("div");
  el.className = "floating-card";
  el.textContent = text;

  floatingArea.prepend(el);

  setTimeout(()=> {
    el.style.opacity = "1";
    el.style.transform = "translateY(-6px)";
  }, 30);

  setTimeout(()=> el.remove(), 9000);
}

/* ---------- Speech Recognition ---------- */
function setupRecognition(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){
    alert("Speech Recognition not supported in this browser.");
    return null;
  }

  const rec = new SR();
  rec.lang = srcLangSel.value;
  rec.continuous = true;
  rec.interimResults = true;

  rec.onstart = () => {
    btnStart.classList.add("listening");
    micPulse.classList.add("active");
    startWave();
  };

  rec.onend = () => {
    btnStart.classList.remove("listening");
    micPulse.classList.remove("active");
    stopWave();
  };

  rec.onresult = (evt) => {
    let interim = "", finalTxt = "";

    for (let i = evt.resultIndex; i < evt.results.length; i++){
      let r = evt.results[i];
      if(r.isFinal) finalTxt += r[0].transcript;
      else interim += r[0].transcript;
    }

    if(interim) origDiv.textContent = currentFinal + " " + interim;

    if(finalTxt){
      currentFinal = currentFinal + " " + finalTxt;
      origDiv.textContent = currentFinal;
      translateText(finalTxt);
    }
  };

  return rec;
}

btnStart.addEventListener("click", () => {
  if(!recognition) recognition = setupRecognition();
  recognition.lang = srcLangSel.value;

  try {
    recognition.start();
  } catch(e) {
    console.warn("Already listening...");
  }
});

btnStop.addEventListener("click", () => {
  if(recognition) recognition.stop();
});

/* ---------- Waveform Animation ---------- */
let waveInterval = null;

function startWave(){
  waveInterval = setInterval(() => {
    const bars = document.querySelectorAll(".waveform .bar");
    bars.forEach((b) => {
      const h = Math.floor(8 + Math.random()*40);
      b.style.height = h + "px";
    });
  }, 150);
}

function stopWave(){
  if(waveInterval) clearInterval(waveInterval);
  const bars = document.querySelectorAll(".waveform .bar");
  bars.forEach((b) => b.style.height = "6px");
}

/* ---------- Translation ---------- */
async function translateText(txt){
  try{
    const res = await fetch("/api/translate/", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({ text: txt, target_lang: tgtLangSel.value })
    });

    const j = await res.json();
    const translated =
      j.translated || j.translatedText || "[no translation]";

    transDiv.textContent =
      (transDiv.textContent.includes("No translation") ? "" : transDiv.textContent + " ") +
      translated;

    pushFloatingCard("Translated: " + translated);

    if(autoPlay.checked) speakText(translated);

  } catch (e) {
    transDiv.textContent = "[translation error]";
  }
}

/* ---------- TTS with Marathi fallback ---------- */
function getBestVoice(lang){
  const voices = speechSynthesis.getVoices();

  let v = voices.find(voice => voice.lang === lang);
  if(v) return { voice: v, lang };

  if(lang.startsWith("mr")){
    v = voices.find(voice => voice.lang.startsWith("hi"));
    if(v) return { voice: v, lang: "hi-IN" };
  }

  let short = lang.split("-")[0];
  v = voices.find(voice => voice.lang.startsWith(short));
  if(v) return { voice: v, lang };

  return { voice: voices[0], lang: "en-US" };
}

function speakText(text){
  if(!text || !text.trim()) return;

  const u = new SpeechSynthesisUtterance(text);
  const tgt = tgtLangSel.value;

  const { voice, lang } = getBestVoice(tgt);
  u.voice = voice;
  u.lang = lang;

  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

btnSpeakTrans.addEventListener("click", () => {
  const txt = transDiv.textContent.trim();
  if(!txt || txt.includes("No translation")) return;
  speakText(txt);
});

/* ---------- Clear Buttons ---------- */
clearOriginal.addEventListener("click", () => {
  currentFinal = "";
  origDiv.textContent = "No transcript yet";
});

clearTranslation.addEventListener("click", () => {
  transDiv.textContent = "No translation yet";
});

/* ---------- Init ---------- */
window.speechSynthesis.onvoiceschanged = () => {
  console.log("Voices loaded:", speechSynthesis.getVoices().length);
};
