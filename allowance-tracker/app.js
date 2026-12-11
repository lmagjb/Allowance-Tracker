// Allowance tracker: sign-in with Firebase Auth, data in Cloud Firestore.
// Each user's data lives under users/{uid}; firestore.rules lets only that
// signed-in, verified user read or write it.
import { firebaseConfig, appCheckSiteKey } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const VIEWS = ["loadView", "authView", "verifyView", "setupView", "app"];
const show = v => { for (const id of VIEWS) $(id).hidden = id !== v; };

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

const ready = firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith("PASTE");
if (!ready) {
  show("setupView");
} else {
  start().catch(() => {
    show("setupView");
    $("setupView").querySelector("p").textContent = "The app couldn't connect to Firebase. Check your internet connection and the settings in firebase-config.js, then reload.";
  });
}

async function start() {
  const V = "10.14.1", G = "https://www.gstatic.com/firebasejs/" + V + "/";
  const { initializeApp } = await import(G + "firebase-app.js");
  const A = await import(G + "firebase-auth.js");
  const F = await import(G + "firebase-firestore.js");
  const fb = initializeApp(firebaseConfig);

  // App Check: blocks requests that don't come from your own site. Optional.
  if (appCheckSiteKey && !String(appCheckSiteKey).startsWith("PASTE")) {
    const AC = await import(G + "firebase-app-check.js");
    AC.initializeAppCheck(fb, { provider: new AC.ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  }

  const auth = A.getAuth(fb);
  let db;
  try { db = F.initializeFirestore(fb, { localCache: F.persistentLocalCache() }); }
  catch (e) { db = F.getFirestore(fb); }

  const CATS = [["food", "Food", "Fd"], ["transport", "Transport", "Tr"], ["school", "School", "Sc"], ["load", "Load", "Ld"], ["other", "Other", "Ot"]];
  const CAT_KEYS = CATS.map(c => c[0]);
  const OLD_KEY = "allowance-tracker-v1";
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const todayStr = () => ymd(new Date());
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const peso = n => (n < 0 ? "−" : "") + "₱" + Math.abs(n).toLocaleString("en-PH", { minimumFractionDigits: Math.abs(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDay = s => { const t = todayStr(); if (s === t) return "Today"; if (s === ymd(addDays(new Date(), -1))) return "Yesterday"; return parse(s).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" }); };

  // State: settings doc + entries subcollection
  let S = null, userRef = null, entriesCol = null, unsubs = [];
  const stop = () => { unsubs.forEach(u => u()); unsubs = []; };
  const cleanEntry = (id, e) => ({ id, amt: Number(e.amt) || 0, cat: CAT_KEYS.includes(e.cat) ? e.cat : "other", note: String(e.note || "").slice(0, 80), date: isYmd(e.date) ? e.date : todayStr(), ts: Number(e.ts) || 0 });
  const fail = () => { $("err").textContent = "Couldn't save to your account. Check your connection; it will retry when you're back online."; };
  const saveSettings = () => F.setDoc(userRef, { amount: S.amount, period: S.period, start: S.start }).catch(fail);
  const putEntry = e => F.setDoc(F.doc(entriesCol, e.id), { amt: e.amt, cat: e.cat, note: e.note, date: e.date, ts: e.ts }).catch(fail);
  const removeEntry = id => F.deleteDoc(F.doc(entriesCol, id)).catch(fail);

  /* ---------- sign in ---------- */
  let mode = "in";
  const say = (el, t, good) => { $(el).textContent = t; $(el).className = "msg " + (good ? "good" : "bad"); };
  const setMode = m => {
    mode = m;
    $("tabIn").setAttribute("aria-selected", m === "in");
    $("tabUp").setAttribute("aria-selected", m === "up");
    $("aSubmit").textContent = m === "in" ? "Sign in" : "Create account";
    $("aPass").autocomplete = m === "in" ? "current-password" : "new-password";
    $("aHint").hidden = m === "in";
    $("aReset").hidden = m === "up";
    $("aMsg").textContent = "";
  };
  $("tabIn").onclick = () => setMode("in");
  $("tabUp").onclick = () => setMode("up");
  const nice = e => {
    const c = (e && e.code) || "";
    return ({
      "auth/invalid-credential": "That email and password don't match an account.",
      "auth/wrong-password": "That email and password don't match an account.",
      "auth/user-not-found": "That email and password don't match an account.",
      "auth/email-already-in-use": "An account already uses that email. Try Sign in.",
      "auth/weak-password": "Use at least 8 characters, with a letter and a number.",
      "auth/password-does-not-meet-requirements": "That password doesn't meet the rules. Use at least 8 characters, with a letter and a number.",
      "auth/invalid-email": "That email address doesn't look right.",
      "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.",
      "auth/network-request-failed": "No connection. Check your internet and try again.",
      "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
      "auth/popup-blocked": "Your browser blocked the Google window. Use email instead, or allow pop-ups.",
      "auth/operation-not-allowed": "This sign-in method isn't turned on in Firebase yet."
    })[c] || "Something went wrong. Please try again.";
  };
  const strong = pw => pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);

  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    const em = $("aEmail").value.trim(), pw = $("aPass").value;
    if (!em || !pw) { say("aMsg", "Enter your email and password."); return; }
    if (mode === "up" && !strong(pw)) { say("aMsg", "Use at least 8 characters, with a letter and a number."); return; }
    $("aSubmit").disabled = true; say("aMsg", "Please wait…", true);
    try {
      if (mode === "in") await A.signInWithEmailAndPassword(auth, em, pw);
      else { const cred = await A.createUserWithEmailAndPassword(auth, em, pw); await A.sendEmailVerification(cred.user); }
      $("aPass").value = "";
    } catch (err) { say("aMsg", nice(err)); }
    finally { $("aSubmit").disabled = false; }
  });
  $("aGoogle").onclick = async () => { try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); } catch (err) { say("aMsg", nice(err)); } };
  $("aReset").onclick = async () => {
    const em = $("aEmail").value.trim();
    if (!em) { say("aMsg", "Type your email above first."); return; }
    // Same message whether or not the account exists, so the form doesn't reveal who has one.
    try { await A.sendPasswordResetEmail(auth, em); } catch (err) { if (err.code === "auth/network-request-failed") { say("aMsg", nice(err)); return; } }
    say("aMsg", "If an account uses that email, a reset link is on its way.", true);
  };
  $("outBtn").onclick = () => A.signOut(auth);
  $("vOut").onclick = () => A.signOut(auth);
  $("vResend").onclick = async () => {
    try { await A.sendEmailVerification(auth.currentUser); say("vMsg", "Sent. Check your inbox and spam folder.", true); }
    catch (err) { say("vMsg", nice(err)); }
  };
  $("vDone").onclick = async () => {
    const u = auth.currentUser; if (!u) return;
    await u.reload();
    if (u.emailVerified) { await u.getIdToken(true); openUser(u); }
    else say("vMsg", "Not verified yet. Open the link in the email first.");
  };

  const needsVerify = u => !u.emailVerified && u.providerData.some(p => p.providerId === "password");

  A.onAuthStateChanged(auth, user => {
    stop(); S = null; userRef = null;
    if (!user) { show("authView"); return; }
    if (needsVerify(user)) { $("vEmail").textContent = user.email || ""; $("vMsg").textContent = ""; show("verifyView"); return; }
    openUser(user);
  });

  function openUser(user) {
    stop();
    show("loadView");
    $("whoTxt").textContent = user.email || user.displayName || "";
    userRef = F.doc(db, "users", user.uid);
    entriesCol = F.collection(userRef, "entries");
    S = { amount: 0, period: "weekly", start: todayStr(), entries: [] };
    let gotSettings = false, gotEntries = false;
    const done = () => { if (gotSettings && gotEntries) { show("app"); render(); } };
    const loadErr = () => { show("app"); $("err").textContent = "Couldn't load your data. Check your connection and that the security rules are deployed."; };

    unsubs.push(F.onSnapshot(userRef, snap => {
      if (snap.exists()) {
        const d = snap.data();
        S.amount = Number(d.amount) || 0;
        S.period = d.period === "monthly" ? "monthly" : "weekly";
        S.start = isYmd(d.start) ? d.start : todayStr();
      } else if (snap.metadata.fromCache) {
        return; // wait for the server before deciding this is a new account
      } else if (!gotSettings) {
        firstRun();
      }
      gotSettings = true; done(); if (gotEntries) render();
    }, loadErr));

    unsubs.push(F.onSnapshot(entriesCol, snap => {
      S.entries = snap.docs.map(d => cleanEntry(d.id, d.data()));
      gotEntries = true; done(); if (gotSettings) render();
    }, loadErr));
  }

  // New account: bring over entries saved on this device by the older version, if any.
  async function firstRun() {
    let old = null;
    try { old = JSON.parse(localStorage.getItem(OLD_KEY)); } catch (e) {}
    if (old && !old.sample && Array.isArray(old.entries) && old.entries.length) {
      S.amount = Number(old.amount) > 0 ? Number(old.amount) : 1000;
      S.period = old.period === "monthly" ? "monthly" : "weekly";
      S.start = isYmd(old.start) ? old.start : todayStr();
      saveSettings();
      const batch = F.writeBatch(db);
      for (const e of old.entries.slice(0, 450)) {
        const c = cleanEntry(F.doc(entriesCol).id, e);
        if (c.amt > 0) batch.set(F.doc(entriesCol, c.id), { amt: c.amt, cat: c.cat, note: c.note, date: c.date, ts: c.ts });
      }
      batch.commit().then(() => { try { localStorage.removeItem(OLD_KEY); } catch (e) {} }).catch(fail);
    } else {
      S.amount = 1000; S.period = "weekly"; S.start = todayStr();
      saveSettings();
      setTimeout(openSettings, 50);
    }
  }

  /* ---------- app ---------- */
  function periodEnd() {
    const s = parse(S.start);
    if (S.period === "monthly") { const e = new Date(s.getFullYear(), s.getMonth() + 1, s.getDate()); return ymd(addDays(e, -1)); }
    return ymd(addDays(s, 6));
  }
  let cat = "food";
  $("chips").innerHTML = CATS.map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === cat}">${l}</button>`).join("");
  $("chips").addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    cat = b.dataset.k;
    for (const c of $("chips").children) c.setAttribute("aria-pressed", c.dataset.k === cat);
  });
  $("date").value = todayStr();

  function render() {
    if (!S || !S.amount) return;
    const end = periodEnd(), t = todayStr();
    const inP = S.entries.filter(x => x.date >= S.start && x.date <= end);
    const spent = inP.reduce((a, x) => a + x.amt, 0);
    const left = S.amount - spent;
    const total = daysBetween(S.start, end) + 1;
    const ended = t > end, notYet = t < S.start;
    const elapsed = notYet ? 0 : ended ? total : daysBetween(S.start, t) + 1;
    const daysLeft = ended ? 0 : notYet ? total : daysBetween(t, end) + 1;
    const spentToday = inP.filter(x => x.date === t).reduce((a, x) => a + x.amt, 0);
    const short = d => parse(d).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
    $("periodTxt").textContent = (S.period === "monthly" ? "Monthly" : "Weekly") + " allowance of " + peso(S.amount) + " · " + short(S.start) + " to " + short(end);
    $("left").textContent = peso(left); $("left").classList.toggle("neg", left < 0);
    $("mFill").style.width = Math.min(100, spent / S.amount * 100) + "%";
    $("mFill").classList.toggle("over", spent > S.amount);
    $("mPace").style.left = "calc(" + Math.min(100, elapsed / total * 100) + "% - 1.5px)";
    $("mSpent").textContent = peso(spent) + " spent";
    $("mTotal").textContent = "of " + peso(S.amount);
    const diff = S.amount * elapsed / total - spent;
    $("pace").textContent = notYet ? "This period hasn't started yet."
      : left < 0 ? "You're " + peso(-left) + " over your allowance."
      : Math.abs(diff) < 1 ? "You're right on pace. The yellow mark is where you'd be if you spent evenly."
      : diff > 0 ? "You're " + peso(diff) + " under pace. The yellow mark is where even spending would put you today."
      : "You're " + peso(-diff) + " ahead of pace. Spend a little less to catch up.";
    $("daily").textContent = ended ? "—" : peso(Math.max(0, left) / daysLeft);
    $("daysLeft").textContent = ended ? "This period is over" : daysLeft === 1 ? "Last day, including today" : "for " + daysLeft + " days, including today";
    $("today").textContent = peso(spentToday);
    const budgetToday = ended ? 0 : (Math.max(0, left) + spentToday) / daysLeft;
    $("todayNote").textContent = ended ? "" : spentToday > budgetToday ? "Over today's share of " + peso(budgetToday) : "Today's share is " + peso(budgetToday);
    $("endedBox").hidden = !ended;
    if (ended) $("endedTxt").textContent = "This period ended " + fmtDay(end).toLowerCase() + " with " + peso(left) + " left.";
    const byCat = CATS.map(([k, l]) => [l, inP.filter(x => x.cat === k).reduce((a, x) => a + x.amt, 0)]);
    const mx = Math.max(1, ...byCat.map(c => c[1]));
    $("cats").innerHTML = spent ? byCat.map(([l, v]) => `<div class="cat"><span>${l}</span><span class="bar"><i style="width:${v / mx * 100}%"></i></span><span class="amt">${peso(v)}</span></div>`).join("") : `<div class="empty">Nothing spent yet this period.</div>`;
    const days = [...new Set(inP.map(x => x.date))].sort().reverse();
    $("list").innerHTML = days.length ? days.map(d => {
      const its = inP.filter(x => x.date === d).sort((a, b) => b.ts - a.ts);
      return `<div class="day"><h3><span>${esc(fmtDay(d))}</span><span>${peso(its.reduce((a, x) => a + x.amt, 0))}</span></h3>` + its.map(x => {
        const c = CATS.find(c => c[0] === x.cat) || CATS[4];
        return `<div class="item"><span class="dot">${c[2]}</span><div><div class="t">${c[1]}</div>${x.note ? `<div class="n">${esc(x.note)}</div>` : ""}</div><span class="a">${peso(x.amt)}</span><button class="del" type="button" data-id="${esc(x.id)}" aria-label="Delete ${c[1]} expense of ${peso(x.amt)}">×</button></div>`;
      }).join("") + `</div>`;
    }).join("") : `<div class="empty">No expenses logged this period. Add your first one with the form.</div>`;
  }

  $("form").addEventListener("submit", e => {
    e.preventDefault();
    const a = Math.round(parseFloat($("amt").value) * 100) / 100;
    if (!(a > 0) || a > 1000000) { $("err").textContent = "Enter an amount between ₱0 and ₱1,000,000."; $("amt").focus(); return; }
    const d = isYmd($("date").value) ? $("date").value : todayStr();
    const entry = { id: F.doc(entriesCol).id, amt: a, cat, note: $("note").value.trim().slice(0, 80), date: d, ts: Date.now() };
    S.entries.push(entry); putEntry(entry);
    $("err").textContent = ""; $("amt").value = ""; $("note").value = "";
    if (d < S.start || d > periodEnd()) $("err").textContent = "Saved, but that date is outside the current period, so it isn't counted here.";
    render(); $("amt").focus();
  });

  let lastDel = null, tTimer;
  $("list").addEventListener("click", e => {
    const b = e.target.closest(".del"); if (!b) return;
    const i = S.entries.findIndex(x => x.id === b.dataset.id); if (i < 0) return;
    lastDel = S.entries.splice(i, 1)[0]; removeEntry(lastDel.id); render();
    $("toastTxt").textContent = "Deleted " + peso(lastDel.amt) + " expense"; $("toast").hidden = false;
    clearTimeout(tTimer); tTimer = setTimeout(() => { $("toast").hidden = true; lastDel = null; }, 6000);
  });
  $("undo").addEventListener("click", () => {
    if (lastDel) { S.entries.push(lastDel); putEntry(lastDel); lastDel = null; render(); }
    $("toast").hidden = true;
  });
  $("newPeriod").addEventListener("click", () => { S.start = todayStr(); saveSettings(); render(); });

  const dlg = $("dlg");
  function openSettings() {
    if (!S) return;
    $("sAmt").value = S.amount; $("sPer").value = S.period; $("sStart").value = S.start; $("sErr").textContent = "";
    dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
  }
  $("setBtn").addEventListener("click", openSettings);
  $("sCancel").addEventListener("click", () => dlg.close());
  $("setForm").addEventListener("submit", e => {
    e.preventDefault();
    const a = Math.round(parseFloat($("sAmt").value) * 100) / 100;
    if (!(a > 0) || a > 10000000) { $("sErr").textContent = "Enter an allowance above ₱0."; return; }
    if (!isYmd($("sStart").value)) { $("sErr").textContent = "Pick a start date."; return; }
    S.amount = a; S.period = $("sPer").value === "monthly" ? "monthly" : "weekly"; S.start = $("sStart").value;
    saveSettings(); dlg.close(); render();
  });
  setInterval(() => { if (document.visibilityState === "visible") render(); }, 60000);
}
