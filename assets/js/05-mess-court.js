/**
 * RoomCo - Mess court
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

/* ---------- MESS COURT ---------- */
const dishes = [
  ['dal', '🥣 Paani wali dal'],
  ['paneer', '🧀 Paneer-less paneer'],
  ['rajma', '🍛 Sunday rajma chawal'],
  ['kaddu', '🎃 Kaddu ki sabzi'],
  ['poha', '🍚 Poha + sev'],
  ['egg', '🥚 Raat ka anda curry'],
];
let dish = 'dal';
const dc = $('#dishChips');
dishes.forEach(([id, lab]) => {
  const b = el('button', 'chip pk', lab);
  b.type = 'button';
  b.setAttribute('aria-pressed', id === dish ? 'true' : 'false');
  b.addEventListener('click', () => {
    dish = id;
    $$('#dishChips .chip').forEach((x) =>
      x.setAttribute('aria-pressed', x === b ? 'true' : 'false')
    );
    sfx('pop');
  });
  dc.appendChild(b);
});
let messFile = null,
  previewURL = null;
/**
 * Set photo.
 * @param {*} f - F.
 */
function setPhoto(f) {
  if (f && !/^image\//.test(f.type)) {
    toast('Sirf photo chalegi bhai');
    return;
  }
  messFile = f || null;
  if (previewURL) {
    URL.revokeObjectURL(previewURL);
  }
  previewURL = null;
  const img = $('#messPreview');
  if (messFile) {
    previewURL = URL.createObjectURL(messFile);
    img.src = previewURL;
    img.hidden = false;
    $('#clearPhoto').hidden = false;
    sfx('pop');
    hasImageSupport().then((ok) => {
      if (!ok && aiOn) {
        toast('Is view mein photo AI tak nahi jaayegi, dish + notes se faisla hoga');
      }
    });
  } else {
    img.hidden = true;
    img.removeAttribute('src');
    $('#clearPhoto').hidden = true;
    $('#messFile').value = '';
  }
}
$('#messFile').addEventListener('change', (e) => setPhoto(e.target.files[0]));
$('#clearPhoto').addEventListener('click', () => setPhoto(null));
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) =>
  drop.addEventListener(t, (e) => {
    e.preventDefault();
    drop.classList.add('over');
  })
);
['dragleave', 'drop'].forEach((t) =>
  drop.addEventListener(t, (e) => {
    e.preventDefault();
    drop.classList.remove('over');
  })
);
drop.addEventListener('drop', (e) => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) {
    setPhoto(f);
  }
});

const messLoading = [
  'Judge dal mein paani naap rahe hain…',
  'Roti ki strength test ho rahi hai…',
  'Sabzi ki identity verify ho rahi hai…',
  'Mess bhaiya ka bayaan liya ja raha hai…',
];
const localRoasts = {
  dal: [
    'Is dal mein dal kam aur Ganga zyada hai. Isko soup bolke bhi bechoge toh refund maangenge.',
    'Dal itni patli hai ki usme apna future saaf dikh raha hai, aur woh bhi bhookha hai.',
  ],
  paneer: [
    'Paneer ka sirf naam hai, kaam gravy kar rahi hai. Missing person report file karo.',
    'Paneer dhoondhne mein Google Maps bhi fail ho gaya.',
  ],
  rajma: [
    'Aaj mess ne sabit kiya ki bhagwan hai. Rajma ne poore hafte ka paap dho diya.',
    'Rajma chawal itna accha ki ghar ki yaad aa gayi, phir yaad aaya fees kitni hai.',
  ],
  kaddu: [
    'Kaddu ki sabzi dekh ke Maggi ne bhi aankh maari. Ye sabzi nahi, saza hai.',
    'Kaddu ko plate pe dekh ke pet ne strike announce kar di.',
  ],
  poha: [
    'Poha theek hai, par sev ne akele poori team carry ki. MVP: sev.',
    'Poha itna sookha ki paani ki bottle ne overtime kiya.',
  ],
  egg: [
    'Anda curry mein anda itna akela hai ki usko therapy chahiye.',
    'Gravy mein anda nahi, anda mein ummeed dhoondh rahe hain.',
  ],
};
const dishName = () => dishes.find((d) => d[0] === dish)[1].replace(/^\S+\s/, '');
/**
 * Local mess.
 */
function localMess() {
  const good = dish === 'rajma';
  const score = good ? +(7.5 + Math.random() * 2).toFixed(1) : +(1 + Math.random() * 4).toFixed(1);
  const verdict = score >= 7 ? 'INNOCENT' : score >= 4.5 ? 'BAIL' : 'GUILTY';
  const head = good
    ? 'Mess ne aaj dil jeet liya'
    : pick(['Khaane ne court ka apmaan kiya', 'Ye thali nahi, saboot hai', 'Pet ne FIR likhwa di']);
  const charges = good
    ? ['Ghar jaisa swaad', 'Extra chawal', 'Zero complaints']
    : pick([
        ['Swaad gayab', 'Namak ka ghotala', 'Thanda khaana'],
        ['Rubber roti', 'Paani ki milawat', 'Identity crisis'],
        ['Tel ka samundar', 'Mirchi attack', 'Portion chori'],
      ]);
  const complaint = good
    ? `Respected Warden Sir/Ma'am,\n\nAaj ka ${dishName()} itna accha tha ki hum shikayat nahi, shukriya likh rahe hain. Mess bhaiya ko ek din ki chutti aur ek certificate diya jaaye. Kripya ye recipe roz follow karwayein.\n\nDhanyavaad,\nEk Khush Student`
    : `Respected Warden Sir/Ma'am,\n\nAaj ke ${dishName()} ne students ke dil aur pet dono tod diye. Swaad ka koi saboot nahi mila aur kai students ne Maggi ka sahara liya. Kripya mess committee ki emergency meeting bulayein aur khaane ki quality check karwayein.\n\nDhanyavaad,\nEk Bhookha Student`;
  return { score, verdict, headline: head, roast: pick(localRoasts[dish]), charges, complaint };
}
/**
 * Clean mess.
 * @param {*} r - R.
 */
function cleanMess(r) {
  if (!r || typeof r !== 'object') {
    return null;
  }
  const score = Math.max(0, Math.min(10, Number(r.score)));
  if (!isFinite(score)) {
    return null;
  }
  let v = String(r.verdict || '').toUpperCase();
  if (!['GUILTY', 'BAIL', 'INNOCENT'].includes(v)) {
    v = score >= 7 ? 'INNOCENT' : score >= 4.5 ? 'BAIL' : 'GUILTY';
  }
  const ch = Array.isArray(r.charges) ? r.charges.slice(0, 4).map(String) : [];
  return {
    score: Math.round(score * 10) / 10,
    verdict: v,
    headline: String(r.headline || 'Faisla aa gaya'),
    roast: String(r.roast || ''),
    charges: ch,
    complaint: String(r.complaint || ''),
  };
}
let lastMess = null,
  caseNo = 48;
/**
 * Count up.
 * @param {HTMLElement} node - Node.
 * @param {*} to - To.
 */
function countUp(node, to) {
  if (reduced) {
    node.textContent = to.toFixed(1);
    return;
  }
  const t0 = performance.now(),
    dur = 700;
  (function step(t) {
    const k = Math.min(1, (t - t0) / dur);
    node.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(1);
    if (k < 1) {
      requestAnimationFrame(step);
    }
  })(t0);
}
/**
 * Stamp it.
 * @param {HTMLElement} node - Node.
 * @param {string} text - Text.
 * @param {*} cls - Cls.
 */
function stampIt(node, text, cls) {
  node.className = `stamp ${cls}`;
  node.textContent = text;
  void node.offsetWidth;
  node.classList.add('in');
  setTimeout(() => sfx('stamp'), 220);
}
/**
 * Render mess.
 * @param {*} r - R.
 * @param {boolean} isAI - Is ai.
 */
function renderMess(r, isAI) {
  lastMess = r;
  $('#mvEx').textContent = isAI ? 'AI verdict' : 'Offline verdict';
  $('#mvCase').textContent = `Case #0${caseNo++} · Verdict`;
  countUp($('#mvScore'), r.score);
  $('#mvHead').textContent = r.headline;
  $('#mvRoast').textContent = `"${r.roast.replace(/^"|"$/g, '')}"`;
  const c = $('#mvCharges');
  c.textContent = '';
  r.charges.forEach((x) => c.appendChild(el('span', null, x)));
  $('#mvLetter').textContent = r.complaint;
  stampIt(
    $('#mvStamp'),
    r.verdict,
    r.verdict === 'INNOCENT' ? 'g' : r.verdict === 'BAIL' ? 'b' : ''
  );
  if (r.verdict === 'INNOCENT') {
    confetti();
    sfx('win');
  }
  RC.onMess(r);
}
/**
 * Run mess.
 * @param {*} fresh - Fresh.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function runMess(fresh) {
  const btns = [$('#messGo'), $('#messAgain')];
  btns.forEach((b) => (b.disabled = true));
  const card = $('#messVerdict');
  card.classList.add('loading');
  let li = 0;
  $('#messThinking').textContent = messLoading[0];
  const iv = setInterval(() => {
    li++;
    $('#messThinking').textContent = messLoading[li % messLoading.length];
  }, 1400);
  if (innerWidth < 900) {
    card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }
  const notes = $('#messNotes').value.trim().slice(0, 300);
  const imgOK = messFile && (await hasImageSupport());
  const prompt = `You are "Justice Mess-ra", a savage but funny Gen-Z judge in an Indian college hostel who rates MESS FOOD. Write in Hinglish (Hindi words in Roman script mixed with English), short punchy meme-style lines. Roast only the food and the mess, never any real person, no slurs, keep it college-friendly.
Dish: ${dishName()}.
${imgOK ? 'A photo of the actual plate is attached; base the roast on what you see in it.' : 'No photo; judge from the dish name.'}
Student's extra testimony: ${notes || 'none'}.
Be honest: if the food sounds/looks genuinely good, give a high score and an INNOCENT verdict.
Reply with only JSON: {"score": number 0-10 with one decimal, "verdict": "GUILTY" | "BAIL" | "INNOCENT", "headline": string (max 8 words, Hinglish), "roast": string (max 40 words, Hinglish), "charges": [3 strings, max 4 words each], "complaint": string (a formal-but-funny Hinglish complaint letter to the hostel warden, 60-90 words, starting "Respected Warden Sir/Ma'am," with blank lines between greeting, body and sign-off, signed "Ek Bhookha Student")}`;
  const raw = await askJudge(prompt, { images: imgOK ? messFile : undefined, fresh });
  const r = cleanMess(raw);
  clearInterval(iv);
  card.classList.remove('loading');
  btns.forEach((b) => (b.disabled = false));
  renderMess(r || localMess(), !!r);
}
$('#messForm').addEventListener('submit', (e) => {
  e.preventDefault();
  sfx('thud');
  runMess(false);
});
$('#messAgain').addEventListener('click', () => {
  sfx('thud');
  runMess(true);
});
$('#copyLetter').addEventListener('click', () =>
  copyText($('#mvLetter').textContent, 'Letter copy ho gaya, warden ko bhejo 📨', $('#mvLetter'))
);
$('#messShame').addEventListener('click', () => {
  const r = lastMess || {
    headline: $('#mvHead').textContent,
    verdict: 'GUILTY',
    score: 2.1,
    roast: $('#mvRoast').textContent.replace(/"/g, ''),
  };
  addDocket({
    type: 'mess',
    head: r.headline,
    verdict: `${r.verdict} · ${r.score}/10`,
    detail: `"${String(r.roast).replace(/^"|"$/g, '')}"`,
  });
});
