import React, { useEffect, useMemo, useRef, useState } from 'react';
import Mimi from './Mimi.jsx';
import { api, getToken, setToken } from './api.js';
import { mimiReply, calcGoals, estimateFood, calorieBalance } from './mimi.js';
import { LANGS, LOCALES, tr } from './i18n.js';

const LS = 'pulseprotein-state-v1';
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const dstr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const defaultProfile = {
  name: '', onboarded: false, weight: 80, height: 175, age: 35, sex: 'male',
  goal: 'gym', activity: 'moderate', proteinGoal: 140, kcalGoal: 2000, waterGoal: 2500,
  plan: 'free', prices: { monthly: '', annual: '' }, voice: true, sound: true, lang: 'en',
};

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS));
    if (raw) return { profile: { ...defaultProfile, ...raw.profile }, logs: raw.logs || [], stock: raw.stock || [], chat: raw.chat || [], reminders: raw.reminders || [] };
  } catch { /* fresh state */ }
  return { profile: defaultProfile, logs: [], stock: [], chat: [], reminders: [] };
}

const TABS = [
  ['home', 'tab_home'], ['meals', 'tab_meals'], ['photo', 'tab_photo'],
  ['stock', 'tab_stock'], ['goals', 'tab_goals'], ['calendar', 'tab_calendar'],
  ['reminders', 'tab_reminders'], ['weekly', 'tab_weekly'], ['weightgoal', 'tab_weightgoal'],
  ['chat', 'tab_chat'], ['subscription', 'tab_subscription'], ['login', 'tab_login'],
  ['mealplan', 'tab_mealplan'], ['recipes', 'tab_recipes'], ['reports', 'tab_reports'],
  ['achievements', 'tab_achievements'], ['diary', 'tab_diary'], ['education', 'tab_education'],
  ['profile', 'tab_profile'], ['settings', 'tab_settings'], ['help', 'tab_help'],
];


// Support button (Ko-fi, approved by Wilson 2026-12-30)
function SupportButton({ lang }) {
  const label = lang === 'pt' ? '💚 Apoiar o criador' : lang === 'es' ? '💚 Apoyar al creador' : '💚 Support the creator';
  return (
    <a href="https://ko-fi.com/ludwilunity" target="_blank" rel="noopener"
      style={{ position: 'fixed', right: 12, bottom: 12, zIndex: 90, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999, background: 'rgba(3,19,10,.94)', color: '#d8ffe9', border: '1.5px solid rgba(80,220,170,.8)', font: '700 13.5px/1 system-ui,sans-serif', textDecoration: 'none', boxShadow: '0 6px 18px rgba(0,0,0,.35)', opacity: 0.94 }}>
      {label}
    </a>
  );
}

function LangSwitch({ lang, onChange }) {
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      {LANGS.map(([code, label]) => (
        <button key={code} type="button" className={lang === code ? 'on' : ''} onClick={() => onChange(code)}>{label}</button>
      ))}
    </div>
  );
}

export default function App() {
  const [state, setState] = useState(loadState);
  const [view, setView] = useState('home');
  const [entered, setEntered] = useState(false); // welcome screen first, like the mobile app
  const [setup, setSetup] = useState(false);
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState(null);
  const [input, setInput] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [user, setUser] = useState(null);
  const replyCount = useRef(0);
  const firedRef = useRef(new Set());
  const { profile, logs, stock, chat, reminders } = state;
  const lang = profile.lang || 'en';
  const t = (key, vars) => tr(lang, key, vars);
  const fmt = (n) => Math.round(n).toLocaleString(LOCALES[lang] || 'en-US');
  const fmtL = (ml) => {
    const v = (ml / 1000).toFixed(1);
    return lang === 'en' ? v : v.replace('.', ',');
  };

  useEffect(() => { localStorage.setItem(LS, JSON.stringify(state)); }, [state]);
  useEffect(() => { document.documentElement.lang = LOCALES[lang] || 'en'; }, [lang]);

  const today = dstr();
  const todayLogs = logs.filter((l) => l.date === today);
  const proteinToday = todayLogs.reduce((s, l) => s + (l.protein || 0), 0);
  const kcalToday = todayLogs.reduce((s, l) => s + (l.kcal || 0), 0);
  const waterToday = todayLogs.reduce((s, l) => s + (l.waterMl || 0), 0);
  const percent = profile.proteinGoal ? (proteinToday / profile.proteinGoal) * 100 : 0;
  const mimiState = { proteinToday, proteinGoal: profile.proteinGoal, kcalToday, kcalGoal: profile.kcalGoal, waterToday, waterGoal: profile.waterGoal, stock, replyCount: replyCount.current };

  const patch = (p) => setState((s) => ({ ...s, ...p }));
  const patchProfile = (p) => {
    setState((s) => ({ ...s, profile: { ...s.profile, ...p } }));
    if (getToken()) api('/api/profile', { body: { ...profile, ...p } }).catch(() => {});
  };
  const addLog = (log) => {
    const entry = { id: uid(), date: today, ...log };
    setState((s) => ({ ...s, logs: [...s.logs, entry] }));
    if (getToken()) api('/api/logs', { body: entry }).catch(() => {});
    return entry;
  };
  const addStock = (item) => {
    const entry = { id: uid(), ...item };
    setState((s) => ({ ...s, stock: [...s.stock, entry] }));
    if (getToken()) api('/api/stock', { body: entry }).catch(() => {});
  };

  // Voice: her mouth only moves in sync with her speaking audio.
  const speak = (text) => {
    if (!profile.voice || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[💚🔥⭐]/g, ''));
    u.lang = LOCALES[lang] || 'en-US'; u.rate = 1.05;
    const prefix = (LOCALES[lang] || 'en').slice(0, 2);
    const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith(prefix) && /female|zira|samantha|maria|luciana|francisca|paulina|helena/i.test(x.name))
      || speechSynthesis.getVoices().find((x) => x.lang?.startsWith(prefix));
    if (v) u.voice = v;
    u.onstart = () => setSpeaking(true);
    u.onboundary = () => setSpeaking(true);
    u.onend = u.onerror = () => setSpeaking(false);
    speechSynthesis.speak(u);
  };

  const applyActions = (actions = []) => {
    for (const a of actions) {
      if (a.type === 'log') addLog({ name: a.name, grams: a.grams, protein: a.protein, kcal: a.kcal, meal: a.meal || 'log', health: a.health || null, alternative: a.alternative || null });
      else if (a.type === 'water') addLog({ name: 'water', waterMl: a.ml, protein: 0, kcal: 0, meal: 'water', health: 'healthy' });
      else if (a.type === 'stock') addStock({ name: a.name, grams: a.grams, protein: a.protein, kcal: a.kcal, health: a.health || null, alternative: a.alternative || null });
      else if (a.type === 'undo') setState((s) => ({ ...s, logs: s.logs.slice(0, -1) }));
    }
  };

  // Instant conversation: she answers right away, without waiting for AI.
  const talk = async (raw) => {
    const text = (raw || '').trim();
    if (!text) return;
    replyCount.current += 1;
    const { reply, actions } = mimiReply(text, { ...mimiState, replyCount: replyCount.current }, lang);
    applyActions(actions);
    setMsg(reply);
    setState((s) => ({ ...s, chat: [...s.chat, { role: 'me', text, at: Date.now() }, { role: 'mimi', text: reply, at: Date.now() }] }));
    if (getToken()) api('/api/chat/record', { body: { text, reply } }).catch(() => {});
    const difficult = !actions?.length && text.length > 45 && text.includes('?');
    if (!difficult) { speak(reply); return; }
    // Hard question: AI in the background; if not configured, the instant reply stays.
    try {
      const r = await api('/api/ai/talk', { body: { text, state: mimiState, lang } });
      if (r.reply) { setMsg(r.reply); speak(r.reply); return; }
      speak(reply);
    } catch { speak(reply); }
  };

  const listen = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setMsg(t('noListen')); return; }
    speechSynthesis?.cancel(); setSpeaking(false); // silence her own voice while listening
    const rec = new SR();
    rec.lang = LOCALES[lang] || 'en-US'; rec.interimResults = false; // only acts on the final sentence
    rec.onresult = (e) => { const text = e.results[0][0].transcript; setInput(''); talk(text); };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true); rec.start();
  };

  // Reminders: little bell + her calling out loud + notification (app open).
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      for (const r of reminders) {
        const key = `${r.id}-${dstr(now)}-${hhmm}`;
        if (r.enabled && r.time === hhmm && (r.days?.includes(now.getDay()) ?? true) && !firedRef.current.has(key)) {
          firedRef.current.add(key);
          if (r.sound && profile.sound) beep();
          const text = t('reminderHey', { label: r.label || t('reminderDefault') });
          setMsg(text); speak(text);
          if ('Notification' in window && Notification.permission === 'granted') new Notification('Mimi 💚', { body: text });
        }
      }
    }, 20000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reminders, profile.sound, profile.voice, lang]);

  const ctx = { state, patch, patchProfile, addLog, addStock, talk, speak, listen, listening, speaking, msg, setView, setMsg, setMenu, user, setUser, today, proteinToday, kcalToday, waterToday, percent, lang, t, fmt };

  const explore = () => {
    if (!profile.onboarded) {
      const g = calcGoals({ weight: 80, height: 175, age: 35, sex: 'male', goal: 'gym', activity: 'moderate' });
      patchProfile({ ...g, onboarded: true });
    }
    setEntered(true); setSetup(false); setView('home'); setMsg(t('initialMsg'));
  };
  if (!entered && !setup) return <div className="app welcome-app"><Welcome ctx={ctx} onExplore={explore} onSetup={() => setSetup(true)} /><SupportButton lang={lang} /></div>;
  if (!profile.onboarded || setup) return <div className="app"><Onboarding ctx={ctx} first={!profile.onboarded} onDone={() => { setSetup(false); setEntered(true); }} /><SupportButton lang={lang} /></div>;

  return (
    <div className="app">
      {view !== 'dialogue' && (<header className="topbar">
        <div className="brand">
          <div className="logo">P</div>
          <div><h1>PULSEPROTEIN</h1><small>{t('brandSub')}</small></div>
        </div>
        <div className="top-actions">
          <LangSwitch lang={lang} onChange={(code) => patchProfile({ lang: code })} />
          <button className="dots" aria-label={t('openTabs')} onClick={() => setMenu(true)}>···</button>
        </div>
      </header>)}

      {view === 'home' && (
        <>
          <section className="metrics">
            <Metric label={t('metricProtein')} value={`${fmt(proteinToday)}g`} goal={`${t('goalWord')} ${fmt(profile.proteinGoal)}g`} pct={percent} />
            <Metric label={t('metricCalories')} value={fmt(kcalToday)} goal={`${t('goalWord')} ${fmt(profile.kcalGoal)}`} pct={(kcalToday / profile.kcalGoal) * 100} />
            <Metric label={t('metricWater')} value={`${fmtL(waterToday)}L`} goal={`${t('goalWord')} ${fmtL(profile.waterGoal)}L`} pct={(waterToday / profile.waterGoal) * 100} />
            <Metric label={t('metricProgress')} value={`${Math.round(percent)}%`} goal={t('ofTheDay')} pct={percent} />
          </section>
          {(() => { const b = calorieBalance(mimiState); return b.remaining != null && (
            <div className={`kcal-balance ${b.status}`} role="status">
              {b.status === 'over' ? t('kcalOver', { over: fmt(b.over) })
                : b.status === 'near' ? t('kcalNear', { left: fmt(b.remaining) })
                : b.status === 'protein-done' ? t('kcalProteinDone', { left: fmt(b.remaining) })
                : t('kcalLeft', { left: fmt(b.remaining) })}
            </div>); })()}

          <section className="mimi-stage">
            <Mimi percent={percent} speaking={speaking} size={330} />
            <div className="mimi-badge">{t('mimiAlive')}</div>
            <div className="mimi-pct">{Math.round(percent)}%</div>
          </section>

          <div className="msg-box">{msg || t('initialMsg')}</div>
          <div className="quick">
            {[t('quick1'), t('quick2'), t('quick3'), t('quick4')].map((q) => (
              <button key={q} className="chip" onClick={() => talk(q)}>{q}</button>
            ))}
          </div>
        </>
      )}

      {view === 'dialogue' && <Dialogue ctx={ctx} />}
      {view !== 'home' && view !== 'dialogue' && <Screens view={view} ctx={ctx} />}
      <SupportButton lang={lang} />

      {menu && (
        <div className="menu-overlay" onClick={() => setMenu(false)}>
          <nav className="menu" onClick={(e) => e.stopPropagation()}>
            <h2>{t('allTabs')}</h2>
            {TABS.map(([id, key]) => (
              <button key={id} onClick={() => { setView(id === 'chat' ? 'dialogue' : id); setMenu(false); }}>{t(key)}</button>
            ))}
          </nav>
        </div>
      )}

      {(view === 'home' || view === 'dialogue') ? (
        <nav className="bottom-nav" aria-label="Mimi">
          <button type="button" className="side-btn" onClick={() => setView('diary')}><span>📓</span>{t('diaryShort')}</button>
          <button type="button" className="talk-to" onClick={() => setView('dialogue')}><span className="talk-mic">🎤</span>{t('talkToMimi')}</button>
          <button type="button" className="side-btn" onClick={() => setView('stock')}><span>📦</span>{t('stockShort')}</button>
        </nav>
      ) : (
        <form className="talk-bar" onSubmit={(e) => { e.preventDefault(); talk(input); setInput(''); }}>
          <button type="button" className={`mic ${listening ? 'listening' : ''}`} aria-label={t('micAria')} onClick={listen}>🎤</button>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('talkPlaceholder')} aria-label={t('talkAria')} />
          <button className="send" type="submit">{t('send')}</button>
        </form>
      )}
    </div>
  );
}

function Metric({ label, value, goal, pct }) {
  return (
    <div className="metric">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="goal">{goal}</div>
      <div className="bar"><div style={{ width: `${Math.max(0, Math.min(100, pct || 0))}%` }} /></div>
    </div>
  );
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1174, 1568].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.3);
      o.start(ctx.currentTime + i * 0.16); o.stop(ctx.currentTime + i * 0.16 + 0.32);
    });
  } catch { /* no sound */ }
}

// Welcome screen — exactly the mobile app's opening: brand top-left,
// welcome pill top-right, big neon heart, "Hi! I'm Mimi", three stacked rows.
function Welcome({ ctx, onExplore, onSetup }) {
  const { t, lang } = ctx;
  const rows = [
    ['▣', t('monitor'), t('monitorSub')],
    ['✓', t('reach'), t('reachSub')],
    ['↗', t('evolve'), t('evolveSub')],
  ];
  return (
    <section className="welcome-screen">
      <header className="welcome-top">
        <div className="brand">
          <div className="logo">P</div>
          <div><h1>PULSEPROTEIN</h1><small>{t('brandSub')}</small></div>
        </div>
        <div className="welcome-pill"><span className="dot" />{t('welcomePill')}</div>
      </header>
      <div className="welcome-lang">
        <LangSwitch lang={lang} onChange={(code) => ctx.patchProfile({ lang: code })} />
      </div>
      <div className="welcome-heart"><Mimi percent={ctx.percent} speaking={ctx.speaking} size={340} /></div>
      <h2 className="hello">{t('welcomeHello')} <span className="hello-dots">··</span><br />{t('welcomeIm')}<br /><em className="hello-name">{t('welcomeName')} 💚</em></h2>
      <p className="welcome-sub">{t('welcomeSub')}</p>
      <div className="welcome-rows">
        {rows.map(([icon, title, sub]) => (
          <button key={title} type="button" className="welcome-row" onClick={onExplore}>
            <span className="row-icon">{icon}</span>
            <span className="row-text"><b>{title}</b><small>{sub}</small></span>
          </button>
        ))}
      </div>
      <button type="button" className="btn welcome-enter" onClick={onExplore}>{t('explore')}</button>
      <button type="button" className="btn secondary" onClick={onSetup}>{t('createGoals')}</button>
      <p className="sub welcome-note">{t('exploreNote')}</p>
    </section>
  );
}

// Dialogue Center — exactly the mobile screen: SYSTEM ACTIVE, secure
// biometric connection, cognitive bio-link, big heart, press-and-hold mic,
// type a security question, Diary / TALK TO MIMI / Stock at the bottom.
function Dialogue({ ctx }) {
  const { t } = ctx;
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  return (
    <section className="dialogue">
      <header className="dialogue-top">
        <button type="button" className="burger" aria-label={t('openTabs')} onClick={() => ctx.setMenu(true)}>☰</button>
        <div className="dialogue-head">
          <small>{t('systemActive')}</small>
          <h2>{t('dialogueTitle')}</h2>
        </div>
        <span className="live-dot" aria-hidden="true" />
      </header>
      <p className="secure-line"><span className="dot" />{t('secureLink')}</p>
      <p className="bio-link">{t('bioLink')}</p>
      <div className="welcome-heart"><Mimi percent={ctx.percent} speaking={ctx.speaking} size={325} /></div>
      <p className="tuned">{ctx.listening ? t('listeningNow') : t('tunedIn')}</p>
      <svg className="wave-line" viewBox="0 0 600 24" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 12 Q 75 2 150 12 T 300 12 T 450 12 T 600 12" fill="none" stroke="#39ff6a" strokeWidth="2" />
      </svg>
      {ctx.msg && <div className="msg-box dialogue-msg">{ctx.msg}</div>}
      <button
        type="button"
        className={`big-mic ${ctx.listening ? 'listening' : ''}`}
        aria-label={t('micAria')}
        onPointerDown={(e) => { e.preventDefault(); ctx.listen(); }}
        onClick={(e) => e.preventDefault()}
      >🎤</button>
      <p className="press-hold">{t('pressHold')}</p>
      {!typing ? (
        <button type="button" className="type-security" onClick={() => setTyping(true)}>⌨ {t('typeSecurity')}</button>
      ) : (
        <form className="dialogue-type" onSubmit={(e) => { e.preventDefault(); ctx.talk(text); setText(''); }}>
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t('talkPlaceholder')} aria-label={t('talkAria')} />
          <button className="send" type="submit">{t('send')}</button>
        </form>
      )}
      <div className="chat-list dialogue-history">
        {ctx.state.chat.slice(-6).map((m, i) => <div key={i} className={`bubble ${m.role === 'me' ? 'me' : 'mimi'}`}>{m.text}</div>)}
      </div>
    </section>
  );
}

// Onboarding: weight/height/age/goal calculating the target. Exploring is
// open to everyone — no account and nothing to fill in if you just look.
function Onboarding({ ctx, first, onDone }) {
  const { t, fmt, lang } = ctx;
  const p = ctx.state.profile;
  const [form, setForm] = useState({ name: p.name, weight: p.weight, height: p.height, age: p.age, sex: p.sex, goal: p.goal, activity: p.activity });
  const goals = useMemo(() => calcGoals({ ...form, weight: +form.weight, height: +form.height, age: +form.age }) || { proteinGoal: 0, kcalGoal: 0, waterGoal: 0, bmi: 0, healthyWeightMin: 0, healthyWeightMax: 0 }, [form]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const dec = (n) => (lang === 'en' ? String(n) : String(n).replace('.', ','));
  return (
    <section className="screen">
      <div className="explore-row">
        <LangSwitch lang={lang} onChange={(code) => ctx.patchProfile({ lang: code })} />
      </div>
      <div className="welcome">
        <Mimi percent={0} size={210} />
        <h2 className="hello">{t('welcomeHello')} <span className="hello-dots">··</span><br />{t('welcomeIm')}<br /><em className="hello-name">{t('welcomeName')} 💚</em></h2>
        <p className="sub">{t('onboardSub')}</p>
      </div>
      <div className="card">
        <div className="field"><label>{t('yourName')}</label><input value={form.name} onChange={set('name')} placeholder={t('namePlaceholder')} /></div>
        <div className="row">
          <div className="field"><label>{t('weightKg')}</label><input type="number" value={form.weight} onChange={set('weight')} /></div>
          <div className="field"><label>{t('heightCm')}</label><input type="number" value={form.height} onChange={set('height')} /></div>
          <div className="field"><label>{t('age')}</label><input type="number" value={form.age} onChange={set('age')} /></div>
        </div>
        <div className="row">
          <div className="field"><label>{t('sex')}</label>
            <select value={form.sex} onChange={set('sex')}><option value="male">{t('male')}</option><option value="female">{t('female')}</option></select></div>
          <div className="field"><label>{t('activity')}</label>
            <select value={form.activity} onChange={set('activity')}>
              <option value="sedentary">{t('sedentary')}</option><option value="light">{t('light')}</option>
              <option value="moderate">{t('moderate')}</option><option value="intense">{t('intense')}</option><option value="athlete">{t('athlete')}</option>
            </select></div>
        </div>
        <div className="field"><label>{t('yourGoal')}</label>
          <div className="pills">
            {[['gym', t('goalGym')], ['muscle', t('goalMuscle')], ['weightloss', t('goalWeightLoss')], ['health', t('goalHealth')]].map(([v, l]) => (
              <button key={v} type="button" className={`pill ${form.goal === v ? 'on' : ''}`} onClick={() => setForm({ ...form, goal: v })}>{l}</button>
            ))}
          </div>
        </div>
        <div className="card" style={{ margin: '6px 0 14px' }}>
          <h3>{t('idealGoal')}</h3>
          <p>{t('idealLine', { protein: fmt(goals.proteinGoal), kcal: fmt(goals.kcalGoal), water: fmt(goals.waterGoal) })}</p>
          <p className="sub">{t('bmiLine', { bmi: dec(goals.bmi?.toFixed(1)), min: fmt(goals.healthyWeightMin), max: fmt(goals.healthyWeightMax) })}</p>
        </div>
        <button className="btn" onClick={() => {
          ctx.patchProfile({ ...form, weight: +form.weight, height: +form.height, age: +form.age, ...goals, onboarded: true });
          ctx.setView('home'); onDone?.();
          ctx.setMsg(t('readyMsg', { name: form.name ? `, ${form.name}` : '', goal: fmt(goals.proteinGoal) }));
        }}>{first ? t('enterTalk') : t('saveBack')}</button>
        {first && (
          <>
            <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => {
              const g = calcGoals({ weight: 80, height: 175, age: 35, sex: 'male', goal: 'gym', activity: 'moderate' });
              ctx.patchProfile({ ...g, onboarded: true });
              ctx.setView('home'); onDone?.();
              ctx.setMsg(t('initialMsg'));
            }}>{t('explore')}</button>
            <p className="sub" style={{ textAlign: 'center' }}>{t('exploreNote')}</p>
          </>
        )}
      </div>
    </section>
  );
}

// ---------------- Screens (three-dot tabs) ----------------
function Screen({ title, sub, ctx, children }) {
  return (
    <section className="screen">
      <button className="back" onClick={() => ctx.setView('home')}>{ctx.t('back')}</button>
      <h2>{title}</h2>
      {sub && <p className="sub">{sub}</p>}
      {children}
    </section>
  );
}

function Screens({ view, ctx }) {
  const map = {
    meals: <Meals ctx={ctx} />, photo: <Photo ctx={ctx} />, stock: <Stock ctx={ctx} />,
    goals: <Goals ctx={ctx} />, calendar: <Calendar ctx={ctx} />, reminders: <Reminders ctx={ctx} />,
    weekly: <WeeklyReport ctx={ctx} />, weightgoal: <Onboarding ctx={ctx} />,
    chat: <Dialogue ctx={ctx} />, subscription: <Subscription ctx={ctx} />, login: <Login ctx={ctx} />,
    mealplan: <AiPlan ctx={ctx} kind="mealplan" />, recipes: <AiPlan ctx={ctx} kind="recipe" />,
    reports: <Reports ctx={ctx} />, achievements: <Achievements ctx={ctx} />, diary: <Diary ctx={ctx} />,
    education: <Education ctx={ctx} />, profile: <Profile ctx={ctx} />, settings: <Settings ctx={ctx} />,
    help: <Help ctx={ctx} />,
  };
  return map[view] || null;
}

const MEALS = [['breakfast', 'mealBreakfast'], ['lunch', 'mealLunch'], ['snack', 'mealSnack'], ['dinner', 'mealDinner']];
// Health category badge (💚 healthy / ⚠️ watch + lighter swap).
// Falls back to looking the food up by name for entries logged before
// categories existed; unknown foods show no badge (Mimi does not guess).
function HealthBadge({ ctx, entry }) {
  const est = entry?.health ? null : estimateFood(entry?.name || '');
  const health = entry?.health || est?.health || null;
  const alternative = entry?.alternative || est?.alternative || null;
  if (!health) return null;
  return (
    <span className={`health-badge ${health}`}>
      {ctx.t(health === 'watch' ? 'healthWatch' : 'healthHealthy')}
      {health === 'watch' && alternative ? ` · ${ctx.t('healthSwap', { alternative })}` : ''}
    </span>
  );
}

function mealLabel(ctx, meal) {
  const found = MEALS.find(([id]) => id === meal);
  if (found) return ctx.t(found[1]);
  if (meal === 'water') return ctx.t('mealWater');
  if (meal === 'log') return ctx.t('mealLog');
  return meal || '';
}

function Meals({ ctx }) {
  const { t, fmt } = ctx;
  const [text, setText] = useState('');
  const [meal, setMeal] = useState('lunch');
  const est = text ? estimateFood(text) : null;
  const todayLogs = ctx.state.logs.filter((l) => l.date === ctx.today);
  const left = Math.max(0, ctx.state.profile.proteinGoal - ctx.proteinToday);
  return (
    <Screen title={t('mealsTitle')} sub={t('mealsSub', { today: fmt(ctx.proteinToday), goal: fmt(ctx.state.profile.proteinGoal), left: fmt(left) })} ctx={ctx}>
      <div className="card">
        <h3>{t('logMeal')}</h3>
        <div className="pills">{MEALS.map(([id, key]) => <button key={id} className={`pill ${meal === id ? 'on' : ''}`} onClick={() => setMeal(id)}>{t(key)}</button>)}</div>
        <div className="field"><label>{t('whatAte')}</label>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('whatAtePlaceholder')} /></div>
        {est && <p>{t('mimiEstimate', { protein: fmt(est.protein), kcal: fmt(est.kcal), grams: fmt(est.grams), name: est.name })} <HealthBadge ctx={ctx} entry={est} /></p>}
        {text && !est && <p className="sub">{t('unknownFood')}</p>}
        <button className="btn" disabled={!text} onClick={() => {
          ctx.addLog({ name: est?.name || text, grams: est?.grams || 0, protein: est?.protein || 0, kcal: est?.kcal || 0, meal, health: est?.health || null, alternative: est?.alternative || null });
          setText(''); ctx.setMsg(t('registered')); ctx.setView('home');
        }}>{t('logIt')}</button>
        <div className="row" style={{ marginTop: 10 }}>
          {[250, 500].map((ml) => <button key={ml} className="btn secondary" onClick={() => ctx.addLog({ name: 'water', waterMl: ml, protein: 0, kcal: 0, meal: 'water', health: 'healthy' })}>{t('addWater', { ml })}</button>)}
        </div>
      </div>
      <div className="card"><h3>{t('today')}</h3>
        {todayLogs.length === 0 && <p className="sub">{t('nothingYet')}</p>}
        {todayLogs.map((l) => (
          <div className="item" key={l.id}>
            <div>{l.name} <HealthBadge ctx={ctx} entry={l} /><div className="meta">{mealLabel(ctx, l.meal)}{l.waterMl ? ` · ${l.waterMl} ml` : ` · ${t('proteinKcal', { protein: fmt(l.protein || 0), kcal: fmt(l.kcal || 0) })}`}</div></div>
            <button className="del" aria-label={t('delete')} onClick={() => ctx.patch({ logs: ctx.state.logs.filter((x) => x.id !== l.id) })}>🗑</button>
          </div>
        ))}
      </div>
    </Screen>
  );
}

function Photo({ ctx }) {
  const { t, fmt } = ctx;
  const [meal, setMeal] = useState('lunch');
  const [img, setImg] = useState('');
  const [form, setForm] = useState({ name: '', protein: 0, kcal: 0 });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const photosToday = ctx.state.logs.filter((l) => l.date === ctx.today && l.source === 'photo').length;
  const left = Math.max(0, ctx.state.profile.proteinGoal - ctx.proteinToday);
  const onPhoto = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setImg(reader.result); setBusy(true); setNotice('');
      try {
        const r = await api('/api/ai/estimate-photo', { body: { imageDataUrl: reader.result, lang: ctx.lang } });
        setForm({ name: r.name || t('photoDefaultName'), protein: Math.round(r.protein || 0), kcal: Math.round(r.kcal || 0) });
      } catch (e) {
        setNotice(e.status === 501 ? t('photoNoAi') : t('photoFail'));
      } finally { setBusy(false); }
    };
    reader.readAsDataURL(file);
  };
  return (
    <Screen title={t('photoTitle')} sub={t('photoSub', { left: fmt(left) })} ctx={ctx}>
      <div className="card">
        <div className="pills">{MEALS.map(([id, key]) => <button key={id} className={`pill ${meal === id ? 'on' : ''}`} onClick={() => setMeal(id)}>{t(key)}</button>)}</div>
        <div className="photo-drop">
          {img ? <img src={img} alt={t('plateAlt')} /> : <div><div style={{ fontSize: 54 }}>📷</div>{t('plateHere')}</div>}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <label className="btn" style={{ textAlign: 'center' }}>{t('takePhoto')}
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files[0])} /></label>
          <label className="btn secondary" style={{ textAlign: 'center' }}>{t('uploadGallery')}
            <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files[0])} /></label>
        </div>
        {busy && <p className="sub">{t('lookingPlate')}</p>}
        {notice && <p className="notice">{notice}</p>}
        <div className="field"><label>{t('whatsOnPlate')}</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('whatsOnPlatePlaceholder')} /></div>
        <div className="row">
          <div className="field"><label>{t('estProtein')}</label><input type="number" value={form.protein} onChange={(e) => setForm({ ...form, protein: +e.target.value })} /></div>
          <div className="field"><label>{t('estKcal')}</label><input type="number" value={form.kcal} onChange={(e) => setForm({ ...form, kcal: +e.target.value })} /></div>
        </div>
        <button className="btn" disabled={!form.name} onClick={() => {
          const est = estimateFood(form.name);
          ctx.addLog({ name: form.name, protein: form.protein, kcal: form.kcal, meal, source: 'photo', health: est?.health || null, alternative: est?.alternative || null });
          ctx.setMsg(t('photoLogged')); ctx.setView('home');
        }}>{t('logThisMeal')}</button>
        <p className="sub">{t('photoNote', { n: photosToday })}</p>
      </div>
    </Screen>
  );
}

function Stock({ ctx }) {
  const { t, fmt } = ctx;
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [scanMsg, setScanMsg] = useState('');
  const total = ctx.state.stock.reduce((s, i) => s + (i.protein || 0), 0);
  const addFromText = (value) => {
    const est = estimateFood(value);
    ctx.addStock({ name: est?.name || value, grams: est?.grams || 0, protein: est?.protein || 0, kcal: est?.kcal || 0, health: est?.health || null, alternative: est?.alternative || null });
  };
  const scan = async () => {
    if (!('BarcodeDetector' in window)) { setScanMsg(t('qrNoSupport')); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = document.createElement('video'); video.srcObject = stream; await video.play();
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      setScanMsg(t('qrPoint'));
      const timer = setInterval(async () => {
        const codes = await detector.detect(video).catch(() => []);
        if (codes.length) {
          clearInterval(timer); stream.getTracks().forEach((track) => track.stop());
          setCode(codes[0].rawValue); setScanMsg(t('qrRead'));
        }
      }, 400);
      setTimeout(() => { clearInterval(timer); stream.getTracks().forEach((track) => track.stop()); }, 30000);
    } catch { setScanMsg(t('qrNoCamera')); }
  };
  const importXml = (file) => {
    if (!file) return;
    file.text().then((xml) => {
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      const items = [...doc.getElementsByTagName('det')].map((det) => {
        const name = det.getElementsByTagName('xProd')[0]?.textContent || t('xmlItem');
        const q = parseFloat(det.getElementsByTagName('qCom')[0]?.textContent || '1');
        const est = estimateFood(name);
        return { name: est?.name || name, grams: est ? est.grams * q : 0, protein: est ? est.protein * q : 0, kcal: est ? est.kcal * q : 0, health: est?.health || null, alternative: est?.alternative || null };
      });
      items.forEach((i) => ctx.addStock(i));
      setScanMsg(items.length ? t('xmlSaved', { n: items.length }) : t('xmlNone'));
    });
  };
  return (
    <Screen title={t('stockTitle')} sub={t('stockSub', { total: fmt(total) })} ctx={ctx}>
      <div className="card"><h3>{t('addPurchase')}</h3>
        <div className="field"><input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('purchasePlaceholder')} /></div>
        <button className="btn" disabled={!text} onClick={() => { addFromText(text); setText(''); }}>{t('saveStock')}</button>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn secondary" onClick={scan}>{t('readQr')}</button>
          <label className="btn secondary" style={{ textAlign: 'center' }}>{t('importXml')}
            <input type="file" accept=".xml,text/xml" hidden onChange={(e) => importXml(e.target.files[0])} /></label>
        </div>
        <div className="field"><label>{t('orPasteCode')}</label>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('codePlaceholder')} /></div>
        <button className="btn secondary" disabled={!code} onClick={() => { addFromText(code); setCode(''); }}>{t('saveCode')}</button>
        {scanMsg && <p className="sub">{scanMsg}</p>}
      </div>
      <div className="card"><h3>{t('atHome')}</h3>
        {ctx.state.stock.length === 0 && <p className="sub">{t('stockEmpty')}</p>}
        {ctx.state.stock.map((i) => (
          <div className="item" key={i.id}>
            <div>{i.name} <HealthBadge ctx={ctx} entry={i} /><div className="meta">{i.grams ? t('gramsProtein', { grams: fmt(i.grams), protein: fmt(i.protein || 0) }) : t('proteinOnly', { protein: fmt(i.protein || 0) })}</div></div>
            <button className="del" aria-label={t('remove')} onClick={() => ctx.patch({ stock: ctx.state.stock.filter((x) => x.id !== i.id) })}>🗑</button>
          </div>
        ))}
      </div>
    </Screen>
  );
}

function Goals({ ctx }) {
  const { t, fmt } = ctx;
  const p = ctx.state.profile;
  const [form, setForm] = useState({ proteinGoal: p.proteinGoal, kcalGoal: p.kcalGoal, waterGoal: p.waterGoal });
  const now = new Date();
  const monthLogs = ctx.state.logs.filter((l) => l.date.startsWith(dstr(now).slice(0, 7)));
  const monthProtein = monthLogs.reduce((s, l) => s + (l.protein || 0), 0);
  const monthName = now.toLocaleDateString(LOCALES[ctx.lang], { month: 'long' });
  return (
    <Screen title={t('goalsTitle')} ctx={ctx}>
      <div className="card"><h3>{t('today')}</h3>
        {[[t('goalsProtein'), ctx.proteinToday, p.proteinGoal, 'g'], [t('goalsCalories'), ctx.kcalToday, p.kcalGoal, 'kcal'], [t('goalsWater'), ctx.waterToday, p.waterGoal, 'ml']].map(([l, v, g, u]) => (
          <div key={l} style={{ margin: '12px 0' }}>
            <div className="item" style={{ border: 'none', padding: 0 }}><span>{l}</span><b>{fmt(v)} / {fmt(g)} {u}</b></div>
            <div className="bar"><div style={{ width: `${Math.min(100, (v / g) * 100)}%` }} /></div>
          </div>
        ))}
        <button className="btn" style={{ marginTop: 8, fontSize: 18, padding: 18 }} onClick={() => ctx.setView('calendar')}>
          {t('calendarOf', { month: monthName, protein: fmt(monthProtein) })}
        </button>
      </div>
      <div className="card"><h3>{t('adjustGoals')}</h3>
        {[['proteinGoal', t('proteinPerDay')], ['kcalGoal', t('kcalPerDay')], ['waterGoal', t('waterPerDay')]].map(([k, l]) => (
          <div className="field" key={k}><label>{l}</label>
            <input type="number" value={form[k]} onChange={(e) => setForm({ ...form, [k]: +e.target.value })} /></div>
        ))}
        <button className="btn" onClick={() => ctx.patchProfile(form)}>{t('saveGoals')}</button>
      </div>
    </Screen>
  );
}

function Calendar({ ctx }) {
  const { t, fmt } = ctx;
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(null);
  const goal = ctx.state.profile.proteinGoal;
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const firstDow = new Date(cursor.y, cursor.m, 1).getDay();
  const byDay = {};
  for (const l of ctx.state.logs) {
    if (l.date.startsWith(`${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`)) {
      const d = +l.date.slice(8, 10);
      byDay[d] = (byDay[d] || 0) + (l.protein || 0);
    }
  }
  const monthTotal = daysInMonth * goal;
  const registered = Object.values(byDay).reduce((s, v) => s + v, 0);
  const isCurrent = cursor.y === now.getFullYear() && cursor.m === now.getMonth();
  const lastCounted = isCurrent ? now.getDate() - 1 : (new Date(cursor.y, cursor.m) < new Date(now.getFullYear(), now.getMonth()) ? daysInMonth : 0);
  const misses = Array.from({ length: lastCounted }, (_, i) => i + 1).filter((d) => (byDay[d] || 0) < goal).length;
  const move = (delta) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() }); setSel(null);
  };
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString(LOCALES[ctx.lang], { month: 'long', year: 'numeric' });
  return (
    <Screen title={t('calendarTitle')} sub={t('calendarSub')} ctx={ctx}>
      <div className="card" style={{ textAlign: 'center' }}>
        <div className="row">
          <button className="btn secondary small" onClick={() => move(-1)}>{t('prevMonth')}</button>
          <b style={{ textTransform: 'capitalize' }}>{monthName}</b>
          <button className="btn secondary small" onClick={() => move(1)}>{t('nextMonth')}</button>
        </div>
        <p className="sub" style={{ marginBottom: 2 }}>{t('monthTotalLabel', { days: daysInMonth, goal: fmt(goal) })}</p>
        <div className="big-total">{fmt(monthTotal)}g</div>
        <p>{t('monthLine', { registered: fmt(registered), pct: Math.round((registered / monthTotal) * 100), left: fmt(Math.max(0, monthTotal - registered)), misses })}</p>
        <div className="calendar">
          {t('dow').split(',').map((d, i) => <div className="dow" key={i}>{d}</div>)}
          {Array.from({ length: firstDow }).map((_, i) => <div key={`x${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
            const v = byDay[d] || 0;
            const hit = v >= goal;
            const past = d <= lastCounted;
            return (
              <button key={d} className={`day ${hit ? 'hit' : past ? 'miss' : ''} ${isCurrent && d === now.getDate() ? 'today' : ''}`} onClick={() => setSel(d)}>
                {hit && <span className="flame">🔥</span>}{d}{v > 0 && <small>{fmt(v)}g</small>}
              </button>
            );
          })}
        </div>
        {sel && <p style={{ marginTop: 14 }}>{t('dayLine', { day: sel, value: fmt(byDay[sel] || 0), goal: fmt(goal), hit: (byDay[sel] || 0) >= goal ? t('dayHit') : '' })}</p>}
      </div>
    </Screen>
  );
}

function Reminders({ ctx }) {
  const { t } = ctx;
  const [form, setForm] = useState({ time: '12:00', label: t('reminderExample') });
  const add = () => ctx.patch({ reminders: [...ctx.state.reminders, { id: uid(), ...form, days: [0, 1, 2, 3, 4, 5, 6], enabled: true, sound: true }] });
  return (
    <Screen title={t('remindersTitle')} sub={t('remindersSub')} ctx={ctx}>
      <div className="card"><h3>{t('newReminder')}</h3>
        <div className="row">
          <div className="field"><label>{t('time')}</label><input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></div>
          <div className="field"><label>{t('message')}</label><input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></div>
        </div>
        <button className="btn" onClick={add}>{t('createReminder')}</button>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn secondary" onClick={() => { beep(); ctx.speak(t('reminderHey', { label: t('reminderDefault') })); }}>{t('testSound')}</button>
          <button className="btn secondary" onClick={() => 'Notification' in window && Notification.requestPermission()}>{t('allowNotification')}</button>
        </div>
      </div>
      <div className="card"><h3>{t('myTimes')}</h3>
        {ctx.state.reminders.length === 0 && <p className="sub">{t('noReminders')}</p>}
        {ctx.state.reminders.map((r) => (
          <div className="item" key={r.id}>
            <div><b>{r.time}</b> — {r.label}<div className="meta">{r.enabled ? t('on') : t('off')}{r.sound ? t('withSound') : ''}</div></div>
            <div className="row" style={{ flex: '0 0 auto' }}>
              <button className="btn secondary small" onClick={() => ctx.patch({ reminders: ctx.state.reminders.map((x) => x.id === r.id ? { ...x, enabled: !x.enabled } : x) })}>{r.enabled ? t('turnOff') : t('turnOn')}</button>
              <button className="del" aria-label={t('delete')} onClick={() => ctx.patch({ reminders: ctx.state.reminders.filter((x) => x.id !== r.id) })}>🗑</button>
            </div>
          </div>
        ))}
      </div>
    </Screen>
  );
}

function weekData(ctx) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const key = dstr(d);
    const logs = ctx.state.logs.filter((l) => l.date === key);
    return {
      date: key, label: d.toLocaleDateString(LOCALES[ctx.lang], { weekday: 'short', day: '2-digit', month: '2-digit' }),
      protein: logs.reduce((s, l) => s + (l.protein || 0), 0),
      kcal: logs.reduce((s, l) => s + (l.kcal || 0), 0),
      water: logs.reduce((s, l) => s + (l.waterMl || 0), 0),
      meals: logs.filter((l) => !l.waterMl).map((l) => l.name),
    };
  });
}

function WeeklyReport({ ctx }) {
  const { t, fmt } = ctx;
  const p = ctx.state.profile;
  const week = weekData(ctx);
  const avg = week.reduce((s, d) => s + d.protein, 0) / 7;
  const hits = week.filter((d) => d.protein >= p.proteinGoal).length;
  const text = [
    t('reportTitle', { name: p.name || t('reportPatient') }),
    t('reportGoal', { protein: fmt(p.proteinGoal), kcal: fmt(p.kcalGoal), water: fmt(p.waterGoal) }),
    t('reportAvg', { avg: fmt(avg), hits }),
    ...week.map((d) => t('reportDay', { label: d.label, protein: fmt(d.protein), kcal: fmt(d.kcal), water: fmt(d.water), meals: d.meals.length ? ` — ${d.meals.join(', ')}` : '' })),
  ].join('\n');
  return (
    <Screen title={t('weeklyTitle')} sub={t('weeklySub')} ctx={ctx}>
      <div className="card"><pre className="report">{text}</pre></div>
      <div className="row">
        <button className="btn" onClick={() => navigator.clipboard?.writeText(text)}>{t('copy')}</button>
        <button className="btn secondary" onClick={() => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
          a.download = t('reportFile'); a.click();
        }}>{t('download')}</button>
      </div>
    </Screen>
  );
}

function Chat({ ctx }) {
  const { t } = ctx;
  return (
    <Screen title={t('chatTitle')} sub={t('chatSub')} ctx={ctx}>
      <div className="chat-list">
        {ctx.state.chat.length === 0 && <div className="bubble mimi">{t('chatEmpty')}</div>}
        {ctx.state.chat.slice(-60).map((m, i) => <div key={i} className={`bubble ${m.role === 'me' ? 'me' : 'mimi'}`}>{m.text}</div>)}
      </div>
      <p className="sub">{t('chatHint')}</p>
    </Screen>
  );
}

function Subscription({ ctx }) {
  const { t } = ctx;
  const p = ctx.state.profile;
  const price = (v) => (v ? `US$ ${v}` : t('priceTbd'));
  return (
    <Screen title={t('subscriptionTitle')} sub={t('subscriptionSub')} ctx={ctx}>
      <div className="card"><h3>{t('free')}</h3>
        <p className="sub">{t('freeSub')}</p>
        <button className="btn secondary" disabled={p.plan === 'free'} onClick={() => ctx.patchProfile({ plan: 'free' })}>{p.plan === 'free' ? t('currentPlan') : t('useFree')}</button></div>
      <div className="card"><h3>{t('premiumMonthly', { price: price(p.prices.monthly) })}</h3>
        <p className="sub">{t('premiumSub')}</p>
        <button className="btn" disabled={p.plan === 'premium-monthly'} onClick={() => ctx.patchProfile({ plan: 'premium-monthly' })}>{p.plan === 'premium-monthly' ? t('currentPlan') : t('subscribePremium')}</button></div>
      <div className="card"><h3>{t('premiumAnnual', { price: price(p.prices.annual) })}</h3>
        <p className="sub">{t('premiumAnnualSub')}</p>
        <button className="btn" disabled={p.plan === 'premium-annual'} onClick={() => ctx.patchProfile({ plan: 'premium-annual' })}>{p.plan === 'premium-annual' ? t('currentPlan') : t('subscribeAnnual')}</button></div>
      <p className="notice">{t('paymentNote')}</p>
    </Screen>
  );
}

function Login({ ctx }) {
  const { t } = ctx;
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (mode) => {
    setBusy(true); setErr('');
    try {
      const r = await api(`/api/auth/${mode}`, { body: form });
      setToken(r.token); ctx.setUser(r.user);
      const s = await api('/api/state');
      ctx.patch({
        profile: { ...ctx.state.profile, ...(s.profile || {}), onboarded: true },
        logs: s.logs?.length ? s.logs : ctx.state.logs,
        stock: s.stock?.length ? s.stock : ctx.state.stock,
        reminders: s.reminders?.length ? s.reminders : ctx.state.reminders,
      });
      ctx.setMsg(t('welcomeBack', { name: form.name ? `, ${form.name}` : '' }));
      ctx.setView('home');
    } catch (e) {
      setErr(e.status === 409 ? t('errEmailTaken') : e.status === 401 ? t('errWrongLogin') : t('errNoServer'));
    } finally { setBusy(false); }
  };
  if (ctx.user || getToken()) return (
    <Screen title={t('loginTitle')} ctx={ctx}>
      <div className="card"><p>{t('loginIn')}</p>
        <button className="btn secondary" onClick={() => { setToken(null); ctx.setUser(null); }}>{t('logout')}</button></div>
    </Screen>
  );
  return (
    <Screen title={t('loginTitle')} sub={t('loginSub')} ctx={ctx}>
      <div className="card">
        <div className="field"><label>{t('nameCreate')}</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div className="field"><label>{t('email')}</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="field"><label>{t('password')}</label><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        {err && <p className="notice">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy || !form.email || !form.password} onClick={() => go('login')}>{t('loginBtn')}</button>
          <button className="btn secondary" disabled={busy || !form.email || !form.password} onClick={() => go('register')}>{t('createAccount')}</button>
        </div>
      </div>
    </Screen>
  );
}

function AiPlan({ ctx, kind }) {
  const { t, fmt } = ctx;
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const title = kind === 'mealplan' ? t('mealPlanTitle') : t('recipesTitle');
  const local = () => {
    const left = Math.max(0, ctx.state.profile.proteinGoal - ctx.proteinToday);
    const stockNames = ctx.state.stock.map((i) => i.name).join(', ') || t('defaultStock');
    return kind === 'mealplan'
      ? t('localMealPlan', { goal: fmt(ctx.state.profile.proteinGoal), left: fmt(left), stock: stockNames })
      : t('localRecipe', { stock: stockNames });
  };
  const gen = async () => {
    setBusy(true);
    try {
      const r = await api('/api/ai/plan', { body: { kind, goal: ctx.state.profile.proteinGoal, stock: ctx.state.stock, lang: ctx.lang } });
      setOut(r.text || r.plan || local());
    } catch { setOut(local()); } finally { setBusy(false); }
  };
  return (
    <Screen title={title} sub={kind === 'mealplan' ? t('mealPlanSub') : t('recipesSub')} ctx={ctx}>
      <button className="btn" disabled={busy} onClick={gen}>{busy ? t('mimiThinking') : (kind === 'mealplan' ? t('generateMealPlan') : t('generateRecipe'))}</button>
      {out && <div className="card"><pre className="report">{out}</pre></div>}
    </Screen>
  );
}

function Reports({ ctx }) {
  const { t, fmt } = ctx;
  const week = weekData(ctx);
  const month = ctx.state.logs.filter((l) => l.date.startsWith(ctx.today.slice(0, 7)));
  return (
    <Screen title={t('reportsTitle')} ctx={ctx}>
      <div className="card"><h3>{t('last7')}</h3>
        {week.map((d) => (
          <div className="item" key={d.date}><span style={{ textTransform: 'capitalize' }}>{d.label}</span>
            <span>{fmt(d.protein)}g · {fmt(d.kcal)} kcal · {fmt(d.water)} ml</span></div>
        ))}
      </div>
      <div className="card"><h3>{t('thisMonth')}</h3>
        <p>{t('monthLogged', { protein: fmt(month.reduce((s, l) => s + (l.protein || 0), 0)), days: new Set(month.map((l) => l.date)).size })}</p>
        <button className="btn secondary" onClick={() => ctx.setView('weekly')}>{t('seeWeekly')}</button>
      </div>
    </Screen>
  );
}

function Achievements({ ctx }) {
  const { t } = ctx;
  const days = {};
  for (const l of ctx.state.logs) days[l.date] = (days[l.date] || 0) + (l.protein || 0);
  const hits = Object.values(days).filter((v) => v >= ctx.state.profile.proteinGoal).length;
  const totalLogs = ctx.state.logs.length;
  const badges = [
    [t('badgeFirst'), totalLogs >= 1], [t('badgeFirstGoal'), hits >= 1],
    [t('badge7'), hits >= 7], [t('badge30'), hits >= 30],
    [t('badgePhoto'), ctx.state.logs.some((l) => l.source === 'photo')],
    [t('badgeWater'), ctx.waterToday >= ctx.state.profile.waterGoal],
    [t('badgeStock'), ctx.state.stock.length >= 5], [t('badgeChat'), ctx.state.chat.length >= 20],
  ];
  return (
    <Screen title={t('achievementsTitle')} sub={t('achievementsSub', { hits })} ctx={ctx}>
      <div className="card">
        {badges.map(([label, ok]) => <div className="item" key={label}><span style={{ opacity: ok ? 1 : 0.45 }}>{label}</span><b>{ok ? '✅' : '🔒'}</b></div>)}
      </div>
    </Screen>
  );
}

function Diary({ ctx }) {
  const { t, fmt } = ctx;
  const byDate = {};
  for (const l of [...ctx.state.logs].reverse()) (byDate[l.date] ||= []).push(l);
  return (
    <Screen title={t('diaryTitle')} sub={t('diarySub')} ctx={ctx}>
      {Object.keys(byDate).length === 0 && <div className="card"><p className="sub">{t('diaryEmpty')}</p></div>}
      {Object.entries(byDate).map(([date, items]) => (
        <div className="card" key={date}>
          <h3>{new Date(`${date}T12:00`).toLocaleDateString(LOCALES[ctx.lang], { weekday: 'long', day: '2-digit', month: 'long' })} — {fmt(items.reduce((s, l) => s + (l.protein || 0), 0))}g</h3>
          {items.map((l) => <div className="item" key={l.id}><span>{l.name} <HealthBadge ctx={ctx} entry={l} /></span><span className="meta">{l.waterMl ? `${l.waterMl} ml` : `${fmt(l.protein || 0)}g`}</span></div>)}
        </div>
      ))}
    </Screen>
  );
}

function Education({ ctx }) {
  const { t } = ctx;
  const topics = [
    [t('edu1t'), t('edu1b')], [t('edu2t'), t('edu2b')], [t('edu3t'), t('edu3b')],
    [t('edu4t'), t('edu4b')], [t('edu5t'), t('edu5b')],
  ];
  return (
    <Screen title={t('educationTitle')} sub={t('educationSub')} ctx={ctx}>
      {topics.map(([title, body]) => <div className="card" key={title}><h3>{title}</h3><p className="sub">{body}</p></div>)}
    </Screen>
  );
}

function Profile({ ctx }) {
  const { t, fmt } = ctx;
  const p = ctx.state.profile;
  const goalLabel = { gym: t('goalGym'), muscle: t('goalMuscle'), weightloss: t('goalWeightLoss'), health: t('goalHealth') }[p.goal] || p.goal;
  const planLabel = { free: t('planFree'), 'premium-monthly': t('planPremiumMonthly'), 'premium-annual': t('planPremiumAnnual') }[p.plan] || p.plan;
  return (
    <Screen title={t('profileTitle')} ctx={ctx}>
      <div className="card">
        <p><b>{p.name || t('noName')}</b> · {t('profileGoal', { goal: goalLabel })}</p>
        <p className="sub">{t('profileLine', { weight: p.weight, height: p.height, age: p.age, plan: planLabel })}</p>
        <p>{t('profileGoalLine', { protein: fmt(p.proteinGoal), kcal: fmt(p.kcalGoal), water: fmt(p.waterGoal) })}</p>
        <div className="row">
          <button className="btn secondary" onClick={() => ctx.setView('weightgoal')}>{t('redoOnboarding')}</button>
          <button className="btn secondary" onClick={() => ctx.setView('login')}>{t('account')}</button>
        </div>
      </div>
    </Screen>
  );
}

function Settings({ ctx }) {
  const { t, lang } = ctx;
  const p = ctx.state.profile;
  return (
    <Screen title={t('settingsTitle')} ctx={ctx}>
      <div className="card"><h3>{t('language')}</h3>
        <LangSwitch lang={lang} onChange={(code) => ctx.patchProfile({ lang: code })} />
      </div>
      <div className="card"><h3>Mimi</h3>
        <div className="switch"><span>{t('mimiVoice')}</span>
          <input type="checkbox" checked={p.voice} onChange={(e) => ctx.patchProfile({ voice: e.target.checked })} /></div>
        <div className="switch"><span>{t('reminderSound')}</span>
          <input type="checkbox" checked={p.sound} onChange={(e) => ctx.patchProfile({ sound: e.target.checked })} /></div>
      </div>
      <div className="card"><h3>{t('pricesTitle')}</h3>
        <div className="row">
          <div className="field"><label>{t('priceMonthly')}</label>
            <input value={p.prices.monthly} placeholder={t('pricePlaceholder')} onChange={(e) => ctx.patchProfile({ prices: { ...p.prices, monthly: e.target.value } })} /></div>
          <div className="field"><label>{t('priceAnnual')}</label>
            <input value={p.prices.annual} placeholder={t('pricePlaceholder')} onChange={(e) => ctx.patchProfile({ prices: { ...p.prices, annual: e.target.value } })} /></div>
        </div>
        <p className="sub">{t('paymentNote')}</p>
      </div>
      <div className="card"><h3>{t('feedbackTitle')}</h3>
        <p className="sub">{t('feedbackSub')}</p>
        <a className="btn secondary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }} href="https://github.com/ludwil-agent/pulseprotein/issues" target="_blank" rel="noreferrer">{t('feedbackBtn')}</a>
      </div>
      <div className="card"><h3>{t('data')}</h3>
        <button className="btn secondary" onClick={() => {
          if (confirm(t('deleteConfirm'))) {
            ctx.patch({ logs: [], stock: [], chat: [] });
            if (getToken()) api('/api/data', { method: 'DELETE' }).catch(() => {});
          }
        }}>{t('deleteData')}</button>
      </div>
    </Screen>
  );
}

function Help({ ctx }) {
  const { t } = ctx;
  const rows = [
    [t('help1q'), t('help1a')], [t('help2q'), t('help2a')], [t('help3q'), t('help3a')],
    [t('help4q'), t('help4a')], [t('help5q'), t('help5a')], [t('help6q'), t('help6a')],
    [t('help7q'), t('help7a')], [t('help8q'), t('help8a')],
  ];
  return (
    <Screen title={t('helpTitle')} sub={t('helpSub')} ctx={ctx}>
      <div className="card">
        {rows.map(([q, a]) => <div className="item" key={q}><span>{q}</span><span className="meta">{a}</span></div>)}
      </div>
      <div className="card"><p className="sub">{t('helpNote')}</p></div>
    </Screen>
  );
}
