// Cadre commun de toutes les pages admin (admin.html, admin-*.html)
// Charge APRÈS config.js et supabase.js. Chaque page attend : await ADM.ready
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const A = (window.ADM = {
    esc,
    fmt: n => Number(n).toLocaleString("fr-FR") + " FCFA",
    n: n => Number(n || 0).toLocaleString("fr-FR"),
    date: d => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }),
    user: null, profile: null, isStaff: false, isAdmin: false, cfg: {},
  });

  // [fichier, icône, libellé, disponible, rôle requis]
  const SECTIONS = [
    ["admin.html", "", "Dashboard", true, "staff"],
    ["admin-produits.html", "", "Produits", true, "staff"],
    ["admin-categories.html", "", "Catégories", true, "staff"],
    ["admin-promotions.html", "", "Promotions", true, "staff"],
    ["admin-contenu.html", "", "Annonces & FAQ", true, "staff"],
    ["admin-messages.html", "", "Messages", true, "staff"],
    ["admin-stats.html", "", "Statistiques", true, "staff"],
    ["admin-membres.html", "", "Membres", true, "admin"],
    ["admin-parametres.html", "", "Paramètres", true, "admin"],
  ];

  /* ---------- Petits outils partagés ---------- */
  A.toast = function (msg, type) {
    let t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.className = "toast show " + (type || "");
    clearTimeout(A._t); A._t = setTimeout(() => (t.className = "toast"), 3200);
  };
  /* Fenêtres de confirmation et de saisie maison : remplacent confirm() et prompt(),
     dont le navigateur affiche toujours « nom-du-site indique » en en-tête. */
  function dialog(html, setup) {
    return new Promise(resolve => {
      const ov = document.createElement("div");
      ov.style.cssText = "position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.55)";
      ov.innerHTML = `<div class="card" role="dialog" aria-modal="true" style="max-width:420px;width:100%;margin:0">${html}</div>`;
      const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); close(null); } };
      const close = v => { document.removeEventListener("keydown", onKey, true); ov.remove(); resolve(v); };
      document.addEventListener("keydown", onKey, true);
      ov.addEventListener("click", e => { if (e.target === ov) close(null); });
      document.body.appendChild(ov);
      setup(ov, close);
    });
  }
  // await ADM.confirm("Message", "Libellé du bouton")  ->  true / false
  A.confirm = (msg, okLabel = "Supprimer") => dialog(
    `<p style="margin:0 0 16px;white-space:pre-line">${esc(msg)}</p>
     <div style="display:flex;gap:8px;justify-content:flex-end">
       <button class="btn ghost" type="button" data-x>Annuler</button>
       <button class="btn ${okLabel === "Supprimer" ? "danger" : ""}" type="button" data-ok>${esc(okLabel)}</button></div>`,
    (ov, close) => {
      ov.querySelector("[data-x]").onclick = () => close(false);
      const ok = ov.querySelector("[data-ok]"); ok.onclick = () => close(true); ok.focus();
    }
  ).then(v => v === true);
  // await ADM.prompt("Message", "valeur initiale")  ->  texte saisi, ou null si annulé
  A.prompt = (msg, value = "", okLabel = "Enregistrer") => dialog(
    `<form><p style="margin:0 0 10px;white-space:pre-line">${esc(msg)}</p>
     <input name="v" maxlength="120" style="width:100%;margin-bottom:16px" value="${esc(value)}">
     <div style="display:flex;gap:8px;justify-content:flex-end">
       <button class="btn ghost" type="button" data-x>Annuler</button>
       <button class="btn" type="submit">${esc(okLabel)}</button></div></form>`,
    (ov, close) => {
      const f = ov.querySelector("form");
      ov.querySelector("[data-x]").onclick = () => close(null);
      f.onsubmit = e => { e.preventDefault(); close(f.v.value); };
      f.v.focus(); f.v.select();
    }
  );

  A.denyAdmin = function () {
    $("#acontent").innerHTML = `<div class="card" style="max-width:480px"><h2 style="margin-top:0">Réservé à l'administrateur</h2>
      <p class="muted">Cette section est accessible uniquement au propriétaire de la boutique.</p>
      <a class="btn" href="admin.html">Retour au dashboard</a></div>`;
  };
  A.requireAdmin = function () { if (!A.isAdmin) { A.denyAdmin(); return false; } return true; };

  /* ---------- Démarrage : session, rôle, paramètres ---------- */
  /* ---------- Verrouillage de l'espace admin (mot de passe dédié) ---------- */
  const LOCK_KEY = "bsl_adm_unlock";   // sessionStorage : date d'expiration du déverrouillage
  const NAV_KEY = "bsl_adm_nav";       // navigation interne entre pages admin (ne verrouille pas)
  const IDLE_MS = 15 * 60 * 1000;      // verrouillage automatique après 15 min d'inactivité
  const isUnlocked = () => Number(sessionStorage.getItem(LOCK_KEY)) > Date.now();
  const touch = () => sessionStorage.setItem(LOCK_KEY, String(Date.now() + IDLE_MS));
  const lockNow = () => sessionStorage.removeItem(LOCK_KEY);
  A.lock = () => { lockNow(); showLock(); };

  function showLock() {
    if (A._lockP) return A._lockP;
    A._lockP = new Promise(async done => {
      const adm = $("#adm");
      if (adm) adm.style.visibility = "hidden";          // masque tout le contenu pendant le verrouillage
      const ov = document.createElement("div");
      ov.id = "lockov";
      ov.style.cssText = "position:fixed;inset:0;z-index:9999;overflow:auto;background:var(--bg,Canvas);color:var(--text,CanvasText)";
      document.body.appendChild(ov);
      const unlock = () => { touch(); ov.remove(); if (adm) adm.style.visibility = ""; A._lockP = null; done(true); };

      const draw = (mode, note) => {
        const titles = { create: "Créer votre code de verrouillage", unlock: "Espace verrouillé", reset: "Réinitialiser le verrouillage" };
        const intro = {
          create: "Première ouverture : choisissez un code de 4 ou 5 chiffres. Il sera demandé à chaque ouverture de l'administration.",
          unlock: "Saisissez votre code pour accéder à l'administration.",
          reset: "Confirmez le mot de passe de votre compte, puis choisissez un nouveau code de 4 ou 5 chiffres.",
        };
        ov.innerHTML = `<div class="loginwrap"><div class="card loginbox">
          <h1>${titles[mode]}</h1>
          <p class="muted">${intro[mode]}</p>
          <p class="msg err" id="kerr" ${note ? "" : "hidden"}>${esc(note || "")}</p>
          <form id="kform">
            ${mode === "reset" ? '<label>Mot de passe du compte<input name="acc" type="password" required autocomplete="current-password"></label>' : ""}
            <label>${mode === "unlock" ? "Code de verrouillage" : "Nouveau code (4 ou 5 chiffres)"}
              <input name="p1" type="password" required autofocus ${mode === "unlock" ? 'inputmode="numeric" autocomplete="off"' : 'inputmode="numeric" pattern="[0-9]{4,5}" minlength="4" maxlength="5" autocomplete="new-password"'}></label>
            ${mode !== "unlock" ? '<label>Confirmer le code<input name="p2" type="password" required inputmode="numeric" pattern="[0-9]{4,5}" minlength="4" maxlength="5" autocomplete="new-password"></label>' : ""}
            <button class="btn" type="submit" style="width:100%">${mode === "unlock" ? "Déverrouiller" : "Enregistrer"}</button>
          </form>
          <p style="margin:14px 0 0;font-size:14px">
            ${mode === "unlock" ? '<a href="#" id="kforgot" style="text-decoration:underline">Code oublié ?</a> · ' : ""}
            ${mode === "reset" ? '<a href="#" id="kback" style="text-decoration:underline">Annuler</a> · ' : ""}
            <a href="index.html" style="text-decoration:underline">Retour au site</a></p>
        </div></div>`;

        const f = $("#kform");
        const err = t => { const e = $("#kerr"); e.textContent = t; e.hidden = !t; };
        const forgot = $("#kforgot"), back = $("#kback");
        if (forgot) forgot.onclick = e => { e.preventDefault(); draw("reset"); };
        if (back) back.onclick = e => { e.preventDefault(); draw("unlock"); };

        f.onsubmit = async e => {
          e.preventDefault(); err("");
          const b = f.querySelector("button"); b.disabled = true;
          try {
            if (mode === "unlock") {
              const r = await sb.rpc("admin_lock_verify", { pass: f.p1.value });
              if (r.error) throw r.error;
              if (r.data === "ok") return unlock();
              err(r.data === "locked" ? "Trop de tentatives. Réessayez dans 5 minutes." : "Code incorrect.");
              f.p1.value = ""; f.p1.focus();
            } else {
              if (!/^\d{4,5}$/.test(f.p1.value)) return err("Le code doit contenir 4 ou 5 chiffres.");
              if (f.p1.value !== f.p2.value) return err("Les deux codes ne correspondent pas.");
              if (mode === "reset") {
                const { error } = await sb.auth.signInWithPassword({ email: A.user.email, password: f.acc.value });
                if (error) return err("Mot de passe du compte incorrect.");
              }
              const r = await sb.rpc(mode === "reset" ? "admin_lock_reset" : "admin_lock_set", { new_pass: f.p1.value });
              if (r.error) throw r.error;
              if (r.data === "ok") return unlock();
              err(r.data === "weak" ? "Le code doit contenir 4 ou 5 chiffres." : r.data === "bad_old" ? "Un code existe déjà : rechargez la page." : "Opération refusée.");
            }
          } catch (ex) { err(ex.message || "Erreur inattendue."); }
          finally { b.disabled = false; }
        };
      };

      const st = await sb.rpc("admin_lock_status");
      if (st.error) {
        ov.innerHTML = `<div class="loginwrap"><div class="card loginbox"><h1>Verrouillage indisponible</h1>
          <p class="muted">Les fonctions SQL du verrouillage ne sont pas installées sur Supabase (${esc(st.error.message)}).</p>
          <a class="btn" href="index.html">Retour au site</a></div></div>`;
        return;
      }
      draw(st.data ? "unlock" : "create");
    });
    return A._lockP;
  }

  // Verrouillage automatique : sortie de l'admin, rechargement, retour arrière, inactivité
  function armAutoLock() {
    sessionStorage.removeItem(NAV_KEY);
    document.addEventListener("click", e => {
      const a = e.target.closest && e.target.closest("a[href]");
      if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || a.target === "_blank") return;
      try {
        const u = new URL(a.href, location.href);
        if (u.origin === location.origin && /\/admin[^/]*\.html$/.test(u.pathname)) {   // lien vers une autre page admin
          sessionStorage.setItem(NAV_KEY, "1");
          setTimeout(() => sessionStorage.removeItem(NAV_KEY), 3000);
        }
      } catch (_) {}
    }, true);
    window.addEventListener("pagehide", () => { if (!sessionStorage.getItem(NAV_KEY)) lockNow(); });
    window.addEventListener("pageshow", e => { if (e.persisted && !isUnlocked()) location.reload(); });

    let last = 0;
    const bump = () => { const n = Date.now(); if (n - last > 5000 && isUnlocked()) { last = n; touch(); } };
    ["pointerdown", "keydown", "mousemove", "touchstart", "scroll"].forEach(ev => addEventListener(ev, bump, { passive: true }));
    const check = () => { if (!isUnlocked() && !A._lockP) showLock(); };
    setInterval(check, 10000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  }

  A.ready = (async () => {
    const [sess, set] = await Promise.all([
      sb.auth.getSession(),
      sb.from("settings").select("value").eq("key", "shop").maybeSingle(),
    ]);
    A.cfg = (set.data && set.data.value) || {};
    A.user = sess.data.session ? sess.data.session.user : null;
    if (A.user) {
      const r = await sb.from("profiles").select("first_name,last_name,role,avatar_url").eq("id", A.user.id).maybeSingle();
      A.profile = r.data || null;
    }
    A.isStaff = !!A.profile && ["staff", "admin"].includes(A.profile.role);
    A.isAdmin = !!A.profile && A.profile.role === "admin";

    if (!A.user) { renderLogin(); return false; }
    if (!A.isStaff) { renderDenied(); return false; }
    armAutoLock();
    if (isUnlocked()) touch(); else await showLock();   // rien ne s'affiche tant que le mot de passe n'est pas validé
    await renderShell();
    return true;
  })();

  /* ---------- Écran de connexion admin ---------- */
  function logoHtml(url, cls) {
    return url ? `<img class="${cls}" src="${esc(url)}" alt="Logo" onerror="this.outerHTML='<span class=&quot;mono ${cls}&quot;>BSL</span>'">`
               : `<span class="mono ${cls}">BSL</span>`;
  }
  function renderLogin() {
    $("#adm").innerHTML = `<div class="loginwrap"><div class="card loginbox">
      ${logoHtml(A.cfg.logo_login, "biglogo")}
      <h1>Espace administration</h1>
      <p class="muted">Réservé à l'équipe BSL La Puissance Zénith.</p>
      <p class="msg err" id="lerr" hidden></p>
      <form id="lform">
        <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
        <label>Mot de passe<input name="pass" type="password" required autocomplete="current-password"></label>
        <button class="btn" type="submit" style="width:100%">Se connecter</button>
      </form>
      <p style="margin:14px 0 0"><a href="#" id="lforgot" style="text-decoration:underline;font-size:14px">Mot de passe oublié ?</a>
        · <a href="index.html" style="text-decoration:underline;font-size:14px">Retour au site</a></p>
      <p><button class="btn ghost sm" data-theme-btn>Sombre</button></p></div></div>`;
    BSLTheme.init();
    const err = t => { const e = $("#lerr"); e.textContent = t; e.hidden = !t; e.className = "msg " + (t && t.startsWith("") ? "good" : "err"); };
    $("#lform").onsubmit = async e => {
      e.preventDefault(); err("");
      const f = e.target, b = f.querySelector("button");
      b.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.pass.value });
      b.disabled = false;
      if (error) return err(/invalid login/i.test(error.message) ? "E-mail ou mot de passe incorrect." : error.message);
      location.reload();
    };
    $("#lforgot").onclick = async e => {
      e.preventDefault();
      const em = $("#lform").email.value.trim();
      if (!em) return err("Saisissez d'abord votre e-mail ci-dessus.");
      const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: new URL("reinitialiser.html", location.href).href });
      err(error ? error.message : "Si cet e-mail est inscrit, un lien vient d'être envoyé.");
    };
  }

  function renderDenied() {
    $("#adm").innerHTML = `<div class="loginwrap"><div class="card loginbox">
      <h1>Accès refusé</h1>
      <p class="muted">Votre compte n'a pas les droits pour accéder à l'administration. Contactez le propriétaire de la boutique pour être nommé employé.</p>
      <a class="btn" href="index.html">Retour au site</a>
      <button class="btn ghost" id="lo">Déconnexion</button></div></div>`;
    $("#lo").onclick = async () => { await sb.auth.signOut(); location.reload(); };
  }

  /* ---------- Cadre : en-tête + menu ---------- */
  async function renderShell() {
    const file = location.pathname.split("/").pop() || "admin.html";
    const name = [A.profile.first_name, A.profile.last_name].filter(Boolean).join(" ") || A.user.email;
    const links = SECTIONS.filter(s => s[4] === "staff" || A.isAdmin).map(([f, ic, label, ok]) =>
      ok ? `<a href="${f}" class="${f === file ? "on" : ""}">${label}${f === "admin-messages.html" ? '<i class="dot" id="unread" hidden></i>' : ""}</a>`
         : `<a class="soon" title="Bientôt disponible">${label}<small>bientôt</small></a>`).join("");

    $("#adm").innerHTML = `
      <header class="topbar"><div class="container wide">
        <a class="brand" href="admin.html">${logoHtml(A.cfg.logo_shop, "lg")}<span class="name">Administration</span></a>
        <span class="spacer"></span>
        <button class="btn ghost sm" data-theme-btn aria-label="Changer le thème">Sombre</button>
        <button class="menubtn" id="menuBtn" type="button" aria-label="Menu" aria-haspopup="true" aria-expanded="false"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
      </div></header>
      <div class="menupanel" id="userMenu" hidden>
        <div class="mhead">
          <span class="avatar">${A.profile.avatar_url ? `<img src="${esc(A.profile.avatar_url)}" alt="">` : esc((name[0] || "?").toUpperCase())}</span>
          <div style="min-width:0"><div class="nm">${esc(name)}</div><span class="mrole ${A.isAdmin ? "admin" : "staff"}">${A.isAdmin ? "Administrateur" : "Employé"}</span>
          <small>${esc(A.user.email || "")}</small></div>
        </div>
        <a href="profil.html">Mon profil</a>
        <a href="index.html">Voir le site</a>
        <button class="mi" type="button" id="alockbtn">Verrouiller maintenant</button>
        <button class="mi out" type="button" id="alogout">Déconnexion</button>
      </div>
      <div class="admwrap"><nav class="admnav">${links}</nav><main class="admmain" id="acontent"></main></div>`;
    BSLTheme.init();
    const ns = document.createElement("script"); ns.src = "js/notify.js"; document.body.appendChild(ns);   // cloche de notifications
    const mb = $("#menuBtn"), mp = $("#userMenu");
    const setMenu = open => {
      if (open) mp.style.top = (mb.getBoundingClientRect().bottom + 8) + "px";
      mp.hidden = !open; mb.setAttribute("aria-expanded", String(open));
    };
    mb.onclick = e => { e.stopPropagation(); setMenu(mp.hidden); };
    document.addEventListener("click", e => { if (!mp.hidden && !mp.contains(e.target)) setMenu(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
    $("#alogout").onclick = async () => { lockNow(); await sb.auth.signOut(); location.href = "admin.html"; };
    $("#alockbtn").onclick = () => { setMenu(false); A.lock(); };

    // Pastille « messages non lus »
    sb.from("messages").select("id", { count: "exact", head: true }).eq("is_read", false)
      .then(r => { const d = $("#unread"); if (d && r.count) { d.hidden = false; d.textContent = r.count; } });
  }
})();
