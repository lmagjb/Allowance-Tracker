// Allowance tracker: sign-in with Supabase Auth, data in Supabase (Postgres).
// Row Level Security in supabase/schema.sql lets each signed-in user read and
// write only their own rows. The publishable key in config.js is safe to ship.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const $ = id => document.getElementById(id);
const VIEWS = ["loadView", "authView", "verifyView", "newPassView", "setupView", "app"];
const show = v => { for (const id of VIEWS) $(id).hidden = id !== v; };

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

const ready = /^https:\/\/.+/.test(SUPABASE_URL || "") && SUPABASE_PUBLISHABLE_KEY && !String(SUPABASE_PUBLISHABLE_KEY).startsWith("PASTE");
if (!ready || !window.supabase) show("setupView");
else start();

function start() {
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
  });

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
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));

  let S = null, user = null, loading = false;
  const cacheKey = () => "allowance-cache-" + user.id;
  const cacheSave = () => { try { localStorage.setItem(cacheKey(), JSON.stringify(S)); } catch (e) {} };
  const cacheLoad = () => { try { return JSON.parse(localStorage.getItem(cacheKey())); } catch (e) { return null; } };
  const cacheClear = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith("allowance-cache-")) localStorage.removeItem(k); } catch (e) {} };
  const fail = () => { $("err").textContent = "Couldn't save to your account. Check your connection and try again."; };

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
    const m = String((e && (e.code || e.message)) || "").toLowerCase();
    if (m.includes("invalid_credentials") || m.includes("invalid login")) return "That email and password don't match an account.";
    if (m.includes("email_not_confirmed") || m.includes("not confirmed")) return "Confirm your email first. Check your inbox for the link.";
    if (m.includes("weak_password") || m.includes("password should")) return "Use at least 8 characters, with a letter and a number.";
    if (m.includes("over_email_send_rate_limit") || m.includes("rate limit") || m.includes("too many")) return "Too many tries. Wait a few minutes and try again.";
    if (m.includes("not authorized")) return "This app can't send emails to that address yet. Ask the app's owner to set up email sending.";
    if (m.includes("same_password")) return "Pick a password you haven't used here before.";
    if (m.includes("fetch") || m.includes("network")) return "No connection. Check your internet and try again.";
    return "Something went wrong. Please try again.";
  };
  const strong = pw => pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const home = () => location.origin + location.pathname;

  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("aEmail").value.trim(), password = $("aPass").value;
    if (!email || !password) { say("aMsg", "Enter your email and password."); return; }
    if (mode === "up" && !strong(password)) { say("aMsg", "Use at least 8 characters, with a letter and a number."); return; }
    $("aSubmit").disabled = true; say("aMsg", "Please wait…", true);
    try {
      if (mode === "in") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: home() } });
        if (error) throw error;
        if (!data.session) { $("vEmail").textContent = email; $("vMsg").textContent = ""; show("verifyView"); }
      }
      $("aPass").value = "";
    } catch (err) { say("aMsg", nice(err)); }
    finally { $("aSubmit").disabled = false; }
  });

  $("aReset").onclick = async () => {
    const email = $("aEmail").value.trim();
    if (!email) { say("aMsg", "Type your email above first."); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: home() });
    if (error && /fetch|network/i.test(error.message)) { say("aMsg", nice(error)); return; }
    // Same message either way, so the form doesn't reveal who has an account.
    say("aMsg", "If an account uses that email, a reset link is on its way.", true);
  };
  $("vResend").onclick = async () => {
    const { error } = await sb.auth.resend({ type: "signup", email: $("vEmail").textContent, options: { emailRedirectTo: home() } });
    error ? say("vMsg", nice(error)) : say("vMsg", "Sent. Check your inbox and spam folder.", true);
  };
  $("vBack").onclick = () => { setMode("in"); show("authView"); };
  $("outBtn").onclick = async () => { cacheClear(); await sb.auth.signOut(); };

  $("newPassForm").addEventListener("submit", async e => {
    e.preventDefault();
    const password = $("npPass").value;
    if (!strong(password)) { say("npMsg", "Use at least 8 characters, with a letter and a number."); return; }
    const { error } = await sb.auth.updateUser({ password });
    if (error) { say("npMsg", nice(error)); return; }
    $("npPass").value = "";
    history.replaceState(null, "", home());
    if (user) openUser(); else show("authView");
  });

  sb.auth.onAuthStateChange((event, session) => {
    // Run outside the callback so Supabase isn't blocked while we load data.
    setTimeout(() => {
      if (event === "PASSWORD_RECOVERY") { user = session && session.user; $("npMsg").textContent = ""; show("newPassView"); return; }
      const u = session ? session.user : null;
      if (!u) { user = null; S = null; show("authView"); return; }
      if (user && user.id === u.id && S && event !== "SIGNED_IN") { user = u; return; }
      user = u;
      if (!$("newPassView").hidden) return;
      if (location.search.includes("code=")) history.replaceState(null, "", home());
      openUser();
    }, 0);
  });

  /* ---------- data ---------- */
  async function openUser() {
    $("whoTxt").textContent = user.email || "";
    const cached = cacheLoad();
    if (cached) { S = cached; show("app"); render(); } else show("loadView");
    await reload();
  }

  async function reload() {
    if (!user || loading) return;
    loading = true;
    try {
      const { data: set, error: e1 } = await sb.from("settings").select("amount, period, start").maybeSingle();
      if (e1) throw e1;
      if (!set) { await firstRun(); return; }
      const base = { amount: Number(set.amount), period: set.period === "monthly" ? "monthly" : "weekly", start: set.start };
      const end = periodEndOf(base);
      const { data: rows, error: e2 } = await sb.from("entries").select("id, amt, cat, note, date, created_at")
        .gte("date", base.start).lte("date", end).order("created_at", { ascending: false }).limit(2000);
      if (e2) throw e2;
      S = { ...base, entries: rows.map(r => ({ id: r.id, amt: Number(r.amt), cat: CAT_KEYS.includes(r.cat) ? r.cat : "other", note: r.note || "", date: r.date, ts: Date.parse(r.created_at) || 0 })) };
      cacheSave(); show("app"); render();
    } catch (err) {
      if (S) { show("app"); render(); $("err").textContent = "You're offline or the server didn't answer. Showing your last saved data."; }
      else { show("app"); $("err").textContent = "Couldn't load your data. Check your connection, and that the database setup in the README is done."; }
    } finally { loading = false; }
  }

  // New account: create settings, and bring over entries saved on this device by the older version.
  async function firstRun() {
    let old = null;
    try { old = JSON.parse(localStorage.getItem(OLD_KEY)); } catch (e) {}
    const useOld = old && !old.sample && Array.isArray(old.entries) && old.entries.length;
    const base = useOld
      ? { amount: Number(old.amount) > 0 ? Number(old.amount) : 1000, period: old.period === "monthly" ? "monthly" : "weekly", start: isYmd(old.start) ? old.start : todayStr() }
      : { amount: 1000, period: "weekly", start: todayStr() };
    const { error } = await sb.from("settings").insert(base);
    if (error) throw error;
    if (useOld) {
      const rows = old.entries.filter(e => Number(e.amt) > 0 && Number(e.amt) <= 1000000 && isYmd(e.date)).slice(0, 500)
        .map(e => ({ id: newId(), amt: Number(e.amt), cat: CAT_KEYS.includes(e.cat) ? e.cat : "other", note: String(e.note || "").slice(0, 80), date: e.date }));
      if (rows.length) { const { error: e2 } = await sb.from("entries").insert(rows); if (!e2) { try { localStorage.removeItem(OLD_KEY); } catch (e) {} } }
    }
    loading = false;
    await reload();
    if (!useOld) openSettings();
  }

  const saveSettings = async () => {
    const { error } = await sb.from("settings").update({ amount: S.amount, period: S.period, start: S.start }).eq("user_id", user.id);
    if (error) fail(); else reload();
  };
  const putEntry = async e => {
    const { error } = await sb.from("entries").insert({ id: e.id, amt: e.amt, cat: e.cat, note: e.note, date: e.date });
    if (error) { fail(); S.entries = S.entries.filter(x => x.id !== e.id); render(); } else cacheSave();
  };
  const removeEntry = async id => {
    const { error } = await sb.from("entries").delete().eq("id", id);
    if (error) { fail(); reload(); } else cacheSave();
  };

  /* ---------- app ---------- */
  function periodEndOf(p) {
    const s = parse(p.start);
    if (p.period === "monthly") { const e = new Date(s.getFullYear(), s.getMonth() + 1, s.getDate()); return ymd(addDays(e, -1)); }
    return ymd(addDays(s, 6));
  }
  const periodEnd = () => periodEndOf(S);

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
    if (!S) return;
    const a = Math.round(parseFloat($("amt").value) * 100) / 100;
    if (!(a > 0) || a > 1000000) { $("err").textContent = "Enter an amount between ₱0 and ₱1,000,000."; $("amt").focus(); return; }
    const d = isYmd($("date").value) ? $("date").value : todayStr();
    const entry = { id: newId(), amt: a, cat, note: $("note").value.trim().slice(0, 80), date: d, ts: Date.now() };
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
  $("newPeriod").addEventListener("click", () => { S.start = todayStr(); S.entries = []; render(); saveSettings(); });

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
    dlg.close(); render(); saveSettings();
  });

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && user && S) reload(); });
  setInterval(() => { if (document.visibilityState === "visible") render(); }, 60000);
}
