/* app.js - STT, Translate, TTS, UI extras (waveform, floating cards, dark mode) */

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
const liveStatus = document.getElementById("liveStatus");
const autoPlay = document.getElementById("autoPlay");

let recognition = null;
let currentFinal = "";

/* ---------- Dark mode & sidebar ---------- */
const toggleDark = document.getElementById("toggleDark");
const sidebar = document.querySelector(".sidebar");
const openSidebar = document.getElementById("openSidebar");
const collapseSidebarBtn = document.getElementById("collapseSidebar");

function setDark(val){
  if(val) document.body.classList.add("dark");
  else document.body.classList.remove("dark");
  localStorage.setItem("dark", val ? "1":"0");
}
setDark(localStorage.getItem("dark")==="1");

if(toggleDark) toggleDark.addEventListener("click", ()=> setDark(!(document.body.classList.contains("dark"))));

if(openSidebar) openSidebar.addEventListener("click", ()=> {
  sidebar.classList.toggle("collapsed");
  document.getElementById("main").classList.toggle("shifted");
});
if(collapseSidebarBtn) collapseSidebarBtn.addEventListener("click", ()=> sidebar.classList.toggle("collapsed"));

/* ---------- Floating cards (history) ---------- */
function pushFloatingCard(text){
  const el = document.createElement("div");
  el.className = "floating-card";
  el.textContent = text;
  floatingArea.prepend(el);
  setTimeout(()=> {
    el.style.transform = "translateY(-8px)";
    el.style.opacity = "1";
  },20);
  setTimeout(()=> el.remove(), 12000); // auto remove
}

/* ---------- STT setup ---------- */
function setupRecognition(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR) {
    alert("Web Speech API not supported. Use Chrome.");
    return null;
  }
  const rec = new SR();
  rec.lang = srcLangSel.value || "en-US";
  rec.interimResults = true;
  rec.continuous = true;

  rec.onstart = ()=> {
    console.log("rec start");
    btnStart.classList.add("listening");
    micPulse.classList.add("active");
    liveStatus.textContent = "● Listening";
    liveStatus.style.background = "#e6fff1";
    liveStatus.style.color = "#059669";
    startWave();
  }
  rec.onend = ()=> {
    console.log("rec end");
    btnStart.classList.remove("listening");
    micPulse.classList.remove("active");
    liveStatus.textContent = "● Idle";
    liveStatus.style.background = "";
    liveStatus.style.color = "";
    stopWave();
  }
  rec.onresult = (evt)=> {
    let interim = "", finalTxt = "";
    for(let i = evt.resultIndex; i < evt.results.length; ++i){
      const r = evt.results[i];
      if(r.isFinal) finalTxt += r[0].transcript;
      else interim += r[0].transcript;
    }
    if(interim) origDiv.textContent = (currentFinal ? currentFinal + " " : "") + interim;
    if(finalTxt){
      currentFinal = (currentFinal ? currentFinal + " " : "") + finalTxt;
      origDiv.textContent = currentFinal;
      translateText(finalTxt);
    }
  };
  rec.onerror = (e)=> console.warn("rec error", e);
  return rec;
}

btnStart.addEventListener("click", ()=> {
  if(!recognition) recognition = setupRecognition();
  try{
    recognition.lang = srcLangSel.value;
    recognition.start();
  }catch(e){ console.warn(e); }
});

btnStop.addEventListener("click", ()=> {
  if(recognition) recognition.stop();
});

/* ---------- Waveform animation control ---------- */
let waveInterval = null;
function startWave(){
  // randomize bar heights for visual effect
  waveInterval = setInterval(()=> {
    const bars = document.querySelectorAll(".waveform .bar");
    bars.forEach((b,i)=> {
      const h = Math.floor(8 + Math.random()*40);
      b.style.height = h + "px";
    });
  }, 160);
}
function stopWave(){
  if(waveInterval) clearInterval(waveInterval);
  // reset
  const bars = document.querySelectorAll(".waveform .bar");
  bars.forEach((b)=> b.style.height = "6px");
}

/* ---------- Translate API call ---------- */
async function translateText(txt){
  try{
    const res = await fetch("/api/translate/", {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body: JSON.stringify({text: txt, target_lang: tgtLangSel.value})
    });
    const j = await res.json();
    const prev = (transDiv.textContent && !transDiv.textContent.includes("No translation")) ? (transDiv.textContent + " ") : "";
    transDiv.textContent = prev + (j.translated || j.translatedText || "[no translation]");
    pushFloatingCard("Translated: " + (j.translated || j.translatedText || "[no translation]"));
    // auto play if toggled
    if(autoPlay && autoPlay.checked) speakText(j.translated || j.translatedText || "");
  }catch(e){
    console.error("translate error", e);
    transDiv.textContent = "[translation error]";
  }
}

/* ---------- DEMO fallback & MyMemory logic (server handles most) ---------- */

/* ---------- TTS (with Marathi fallback) ---------- */
function getBestVoice(lang){
  const voices = speechSynthesis.getVoices();
  // try exact
  let v = voices.find(x => x.lang === lang);
  if(v) return {voice:v, lang};
  // if marathi requested, prefer hi
  if(lang && lang.startsWith("mr")){
    v = voices.find(x => x.lang.startsWith("hi"));
    if(v) return {voice:v, lang:"hi-IN"};
  }
  // try short match
  if(lang && lang.includes("-")){
    const short = lang.split("-")[0];
    v = voices.find(x => x.lang.startsWith(short));
    if(v) return {voice:v, lang: short+"-IN"};
  }
  return {voice: voices[0] || null, lang: lang || "en-US"};
}

function speakText(text){
  if(!text || text.trim()==="") return;
  if(!('speechSynthesis' in window)){
    alert("Speech Synthesis not supported in this browser.");
    return;
  }
  const ut = new SpeechSynthesisUtterance(text);
  const tgt = tgtLangSel.value || "hi-IN";
  const {voice, lang} = getBestVoice(tgt);
  if(voice) ut.voice = voice;
  ut.lang = lang;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(ut);
}

btnSpeakTrans.addEventListener("click", ()=> {
  const txt = transDiv.textContent.replace(/^\[demo-mode\]\s*/i, "").trim();
  if(!txt) { alert("No translation to speak"); return; }
  speakText(txt);
});

/* ---------- Clear buttons ---------- */
clearOriginal.addEventListener("click", ()=> { currentFinal=""; origDiv.textContent="No transcript yet"; });
clearTranslation.addEventListener("click", ()=> { transDiv.textContent="No translation yet"; });

/* ---------- push initial voices (some browsers load voices asynchronously) ---------- */
window.speechSynthesis.onvoiceschanged = ()=> {
  console.log("voices changed", speechSynthesis.getVoices());
};

/* ---------- init ---------- */
(function init(){
  // show online status (approx)
  liveStatus.textContent = "● Ready";
  liveStatus.style.background = "#e6f0ff";
  liveStatus.style.color = "#1157d3";
})();
