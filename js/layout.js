// PARTIE 1/2 - Partagé par toutes les pages. Charge APRÈS config.js et supabase.js
// Attend dans la page : <div id="header"></div> ... <div id="footer"></div>
// Charge automatiquement la partie 2 : js/layout-app.js (ne pas l'ajouter dans les pages)
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const VERSION = "8 - 17 déc. 2026";
  const B = (window.BSL = {
    esc,
    fmt: n => Number(n).toLocaleString("fr-FR") + " FCFA",
    user: null, profile: null, isStaff: false, isAdmin: false,
    shop: {}, pendingUrl: null,
  });

  // Lien principal du site : utilisé pour TOUS les partages (site, produits)
  B.SITE_URL = ((window.BSL_CONFIG && window.BSL_CONFIG.SITE_URL) || "https://atchouolivier6-lab.github.io/BSL-BOUTIQUE-V1").replace(/\/+$/, "");
  B.link = path => B.SITE_URL + "/" + (path || "");

  /* ---------- Données ---------- */
  async function loadShop() {
    try {
      const r = await sb.from("settings").select("value").eq("key", "shop").single();
      if (r.data) B.shop = r.data.value;
    } catch (e) {}
  }
  async function refresh() {
    const { data } = await sb.auth.getSession();
    B.user = data.session ? data.session.user : null;
    B.profile = null;
    if (B.user) {
      const r = await sb.from("profiles").select("first_name,last_name,role,avatar_url").eq("id", B.user.id).single();
      B.profile = r.data || null;
    }
    B.isStaff = !!B.profile && ["staff", "admin"].includes(B.profile.role);
    B.isAdmin = !!B.profile && B.profile.role === "admin";
  }

  /* ---------- En-tête / pied de page ---------- */
  function renderHeader() {
    const logo = B.shop.logo_shop
      ? `<img src="${esc(B.shop.logo_shop)}" alt="Logo" onerror="this.outerHTML='<span class=mono>BSL</span>'">`
      : '<span class="mono">BSL</span>';
    $("#header").innerHTML =
      `<header class="topbar"><div class="container">
        <a class="brand" href="index.html">${logo}<span class="name">BSL Zénith</span></a>
        <span class="spacer"></span>
        <a class="cartbtn" href="panier.html" aria-label="Mon panier" title="Mon panier"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.4 12.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.2L21 7H6"/></svg><span class="cartbadge" id="cartCount" hidden>0</span></a>
        <button class="btn ghost sm" data-theme-btn aria-label="Changer le thème">Sombre</button>
        <span id="authzone"></span>
      </div>
      <nav class="mainnav"><div class="container" id="navzone"></div></nav></header>`;
    renderAuthZone();
    BSLTheme.init();
    B.setCartCount(B.cartCount);
  }
  function renderNav() {
    const z = $("#navzone");
    if (!z) return;
    const file = location.pathname.split("/").pop() || "index.html";
    const f = new URLSearchParams(location.search).get("f") || "";
    const items = [
      ["index.html", "", "Accueil"],
      ["catalogue.html", "", "Catalogue"],
      ["catalogue.html", "new", "Nouveautés"],
      ["catalogue.html", "promo", "Promotions"],
    ];
    if (B.user) items.push(["catalogue.html", "fav", "Favoris"]);
    items.push(["apropos.html", "", "À propos"], ["contact.html", "", "Contact"],
               ["localisation.html", "", "Localisation"], ["faq.html", "", "FAQ"]);
    z.innerHTML = items.map(([pg, flt, label]) =>
      `<a href="${pg}${flt ? "?f=" + flt : ""}" class="${file === pg && f === flt ? "on" : ""}">${label}</a>`).join("");
  }
  const ROLE_LABEL = { admin: "Administrateur", staff: "Employé", member: "Membre" };
  const MENU_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

  function renderAuthZone() {
    renderNav();
    const z = $("#authzone");
    if (!z) return;
    document.body.classList.toggle("logged", !!B.user);
    z.innerHTML = (B.user ? "" : `<button class="btn sm" type="button" onclick="BSL.openAuth('signup')">S'inscrire</button>`) +
      `<button class="menubtn" id="menuBtn" type="button" aria-label="Menu" aria-haspopup="true" aria-expanded="false">${MENU_ICON}</button>`;
    $("#menuBtn").onclick = e => { e.stopPropagation(); toggleMenu(); };
    buildMenu();
  }

  // Menu déroulant : profil, rôle, administration, déconnexion (ou inscription / connexion)
  function buildMenu() {
    let p = $("#userMenu");
    if (!p) { p = document.createElement("div"); p.id = "userMenu"; p.className = "menupanel"; p.hidden = true; document.body.appendChild(p); }
    if (B.user) {
      const pr = B.profile || {};
      const full = [pr.first_name, pr.last_name].filter(Boolean).join(" ") || B.user.email || "";
      const ini = ((pr.first_name || B.user.email || "?")[0] || "?").toUpperCase();
      const role = pr.role || "member";
      p.innerHTML = `<div class="mhead">
          <span class="avatar">${pr.avatar_url ? `<img src="${esc(pr.avatar_url)}" alt="">` : esc(ini)}</span>
          <div style="min-width:0"><div class="nm">${esc(full)}</div><span class="mrole ${esc(role)}">${ROLE_LABEL[role] || "Membre"}</span>
          <small>${esc(B.user.email || "")}</small></div></div>
        <a href="profil.html">Mon profil</a>
        ${B.isStaff ? '<a href="admin.html">Administration</a>' : ""}
        <button class="mi" id="menuInstall" type="button" onclick="BSL.closeMenu();BSL.install()">Installer l'application</button>
        <button class="mi" type="button" onclick="BSL.closeMenu();BSL.share()">Partager l'application</button>
        <button class="mi out" type="button" onclick="BSL.logout()">Déconnexion</button>`;
    } else {
      p.innerHTML = `<button class="mi" type="button" onclick="BSL.closeMenu();BSL.openAuth('signup')">Créer un compte</button>
        <button class="mi" type="button" onclick="BSL.closeMenu();BSL.openAuth('login')">Connexion</button>
        <button class="mi" id="menuInstall" type="button" onclick="BSL.closeMenu();BSL.install()">Installer l'application</button>
        <button class="mi" type="button" onclick="BSL.closeMenu();BSL.share()">Partager l'application</button>`;
    }
    updateInstallUI();
  }
  function toggleMenu(force) {
    const p = $("#userMenu"), b = $("#menuBtn");
    if (!p || !b) return;
    const open = force !== undefined ? force : p.hidden;
    if (open) p.style.top = (b.getBoundingClientRect().bottom + 8) + "px";
    p.hidden = !open;
    b.setAttribute("aria-expanded", String(open));
  }
  B.closeMenu = () => toggleMenu(false);
  document.addEventListener("click", e => { const p = $("#userMenu"); if (p && !p.hidden && !p.contains(e.target)) toggleMenu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") toggleMenu(false); });
  const TT = "M15.2 8v11.2a3.4 3.4 0 1 1-3.4-3.4M15.2 8c.4 2.6 2 4.2 4.6 4.5";
  const ICONS = {
    facebook: '<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#1877F2"/><path d="M17.5 26v-8.2h2.8l.5-3.3h-3.3v-2.1c0-.9.4-1.7 1.8-1.7h1.6V7.9c-.3 0-1.3-.2-2.4-.2-2.5 0-4.1 1.5-4.1 4.2v2.6h-2.7v3.3h2.7V26z" fill="#fff"/></svg>',
    tiktok: `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#000"/><g fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${TT}" stroke="#25F4EE" transform="translate(-.9 -.6)"/><path d="${TT}" stroke="#FE2C55" transform="translate(.9 .6)"/><path d="${TT}" stroke="#fff"/></g></svg>`,
    whatsapp: '<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#25D366"/><path d="M16 7.5a8.5 8.5 0 0 0-7.3 12.8L7.6 24.5l4.3-1.1A8.5 8.5 0 1 0 16 7.5z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round"/><path d="M12.9 12.2c-.3.5-.3 1.2.1 2 .9 1.8 2.3 3.1 4.2 3.9.8.3 1.4.2 1.8-.2l.4-.6c.1-.2.1-.4-.1-.5l-1.3-.8c-.2-.1-.4-.1-.5.1l-.3.4c-.8-.3-1.5-1-1.8-1.8l.4-.3c.2-.1.2-.3.1-.5l-.7-1.3c-.1-.2-.3-.2-.5-.1z" fill="#fff"/></svg>',
  };
  function soc(url, key, label) {
    return url ? `<a class="soc" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${label}">${ICONS[key]}<span>${label}</span></a>` : "";
  }
  B.renderAuthZone = renderAuthZone;
  B.socials = function () {
    const s = B.shop;
    return `<div class="socials">${soc(s.facebook, "facebook", "Facebook")}${soc(s.tiktok, "tiktok", "TikTok")}${soc(s.whatsapp_link, "whatsapp", "WhatsApp")}</div>`;
  };
  B.phones = function () {
    return (B.shop.phones || []).map(x => `<a href="tel:${esc(x)}">${esc(x)}</a>`).join(" / ");
  };
  function renderFooter() {
    const s = B.shop, f = $("#footer");
    if (!f) return;
    f.innerHTML = `<footer class="site"><div class="container">
      <b>${esc(s.name || "BSL La Puissance Zénith")}</b><br>
      Adresse : ${esc(s.address || "")}<br>Horaires : ${esc(s.hours || "")}<br>Tél : ${B.phones()}<br>
      <div class="flinks"><a href="apropos.html">À propos</a> · <a href="contact.html">Contact</a> · <a href="localisation.html">Localisation</a> · <a href="faq.html">FAQ</a></div>
      ${B.socials()}
      <div class="installrow" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" id="pwaBtn" type="button" onclick="BSL.install()">Installer l'application</button>
        <button class="btn ghost sm" id="shareBtn" type="button" onclick="BSL.share()">Partager</button></div>
      <p class="muted" style="font-size:12px;margin:10px 0 0">Version ${VERSION}</p>
    </div></footer>`;
    updateInstallUI();
  }

  /* ---------- Application installable (PWA) ---------- */
  // Le bouton reste TOUJOURS visible. Si le navigateur ne propose pas l'installation directe
  // (application déjà installée, iPhone, etc.), un clic affiche les étapes à suivre.
  let deferredInstall = null;
  const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const wasInstalled = () => { try { return localStorage.getItem("bslInstalled") === "1"; } catch (e) { return false; } };
  const markInstalled = () => { try { localStorage.setItem("bslInstalled", "1"); } catch (e) {} };
  if (isStandalone()) markInstalled();

  function updateInstallUI() {
    const sa = isStandalone();
    const b = $("#pwaBtn");
    if (b) { b.hidden = false; b.disabled = sa; b.textContent = sa ? "Application installée" : "Installer l'application"; }
    const m = $("#menuInstall");
    if (m) m.hidden = sa;
  }
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; updateInstallUI(); });
  addEventListener("appinstalled", () => { deferredInstall = null; markInstalled(); updateInstallUI(); B.toast("Application installée"); });

  B.install = async function () {
    if (isStandalone()) return;
    if (deferredInstall) {                       // installation directe proposée par le navigateur
      const ev = deferredInstall;
      deferredInstall = null;                    // un événement ne sert qu'une fois
      ev.prompt();
      try { await ev.userChoice; } catch (e) {}
      updateInstallUI();
      return;
    }
    showInstallHelp();                           // sinon : explications selon l'appareil
  };

  function showInstallHelp() {
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua);
    const android = /android/i.test(ua);
    let steps;
    if (ios) steps = ["Ouvrez ce site dans <b>Safari</b>.", "Appuyez sur le bouton <b>Partager</b> (carré avec une flèche).", "Choisissez <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>."];
    else if (android) steps = ["Appuyez sur les <b>trois points</b> en haut à droite de Chrome.", "Choisissez <b>Installer l'application</b> (ou <b>Ajouter à l'écran d'accueil</b>).", "Confirmez avec <b>Installer</b>."];
    else steps = ["Cliquez sur l'icône d'installation à droite de la barre d'adresse,", "ou ouvrez le menu du navigateur puis choisissez <b>Installer BSL Zénith</b>."];
    const intro = wasInstalled()
      ? "<p>L'application semble <b>déjà installée</b> sur cet appareil : cherchez l'icône <b>BSL Zénith</b> sur votre écran d'accueil ou dans la liste de vos applications.</p><p>Si vous l'avez supprimée, installez-la à nouveau :</p>"
      : "<p>Installez BSL Zénith comme une application, pour l'ouvrir en un appui depuis votre écran d'accueil :</p>";
    let m = $("#installModal");
    if (!m) {
      m = document.createElement("div"); m.id = "installModal"; m.className = "modal"; m.hidden = true;
      m.addEventListener("click", e => { if (e.target === m) m.hidden = true; });
      document.addEventListener("keydown", e => { if (e.key === "Escape") m.hidden = true; });
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">
      <button class="x" type="button" aria-label="Fermer" onclick="document.getElementById('installModal').hidden=true">&times;</button>
      <h2>Installer l'application</h2>${intro}
      <ol style="padding-left:20px;line-height:1.7">${steps.map(t => `<li>${t}</li>`).join("")}</ol>
      <button class="btn" type="button" onclick="document.getElementById('installModal').hidden=true">Compris</button></div>`;
    m.hidden = false;
  }

  // Balises communes ajoutées automatiquement sur toutes les pages publiques
  function injectHead() {
    const h = document.head;
    const add = (tag, attrs) => { const el = document.createElement(tag); for (const k in attrs) el.setAttribute(k, attrs[k]); h.appendChild(el); };
    if (!document.querySelector("link[rel=manifest]")) add("link", { rel: "manifest", href: "manifest.webmanifest" });
    if (!document.querySelector("link[rel=apple-touch-icon]")) add("link", { rel: "apple-touch-icon", href: "icons/apple-touch-icon.png" });
    if (!document.querySelector("link[rel=icon]")) add("link", { rel: "icon", type: "image/png", href: "icons/favicon-48.png" });
    if (!document.querySelector("meta[name=description]"))
      add("meta", { name: "description", content: "BSL La Puissance Zénith, Baname : énergie solaire, électronique, télécommunications et commerce général. Catalogue, promotions et nouveautés." });
    add("meta", { name: "mobile-web-app-capable", content: "yes" });
    add("meta", { name: "apple-mobile-web-app-capable", content: "yes" });
    add("meta", { name: "apple-mobile-web-app-title", content: "BSL Zénith" });
  }
  injectHead();
  if ("serviceWorker" in navigator)
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

  // Éléments partagés avec la partie 2
  B.refresh = refresh;
  B.partB = new Promise(res => (B._partBDone = res));

  /* ---------- Démarrage ---------- */
  B.ready = (async () => {
    // On attend la partie 2 (4 s maximum) puis les données de la boutique et la session
    await Promise.race([B.partB, new Promise(r => setTimeout(r, 4000))]);
    if (!B.setCartCount) {
      document.body.insertAdjacentHTML("afterbegin",
        '<div style="background:#dc2626;color:#fff;padding:10px 14px;font:14px system-ui">Fichier manquant : js/layout-app.js. Ajoutez-le dans GitHub.</div>');
      return;
    }
    await Promise.all([loadShop(), refresh()]);
    renderHeader();
    renderFooter();
    B.loadCartCount();
  })();
})();

// Charge la partie 2 immédiatement, avant les scripts suivants de la page
document.write('<script src="js/layout-app.js"><\/script>');
document.write('<script src="js/notify.js"><\/script>');
// PARTIE 2/2 de layout.js : fenêtre d'inscription / connexion, cartes produit, panier.
// Chargé automatiquement par js/layout.js : ne pas l'ajouter dans les pages.
(function () {
  const $ = s => document.querySelector(s);
  const B = window.BSL;
  const esc = B.esc;

  /* ---------- Fenêtre inscription / connexion ---------- */
  function buildModal() {
    const m = document.createElement("div");
    m.className = "modal"; m.id = "authModal"; m.hidden = true;
    m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">
      <button class="x" aria-label="Fermer" onclick="BSL.closeAuth()">&times;</button>
      <h2 id="amTitle"></h2>
      <p id="amInfo" class="msg" hidden></p>
      <div class="tabs">
        <button type="button" id="tSignup" onclick="BSL.openAuth('signup')">Inscription</button>
        <button type="button" id="tLogin" onclick="BSL.openAuth('login')">Connexion</button>
      </div>
      <p id="amErr" class="msg err" hidden></p>

      <form id="fSignup" onsubmit="BSL.signup(event)">
        <div class="row2">
          <label>Prénom<input name="first" required autocomplete="given-name"></label>
          <label>Nom<input name="last" required autocomplete="family-name"></label>
        </div>
        <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
        <label>Mot de passe (6 caractères minimum)<input name="pass" type="password" minlength="6" required autocomplete="new-password"></label>
        <button class="btn" type="submit">Créer mon compte</button>
      </form>

      <form id="fLogin" onsubmit="BSL.login(event)" hidden>
        <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
        <label>Mot de passe<input name="pass" type="password" required autocomplete="current-password"></label>
        <button class="btn" type="submit">Me connecter</button>
        <p style="text-align:center;margin:14px 0 0"><a href="#" style="text-decoration:underline;font-size:14px"
           onclick="BSL.openAuth('reset');return false">Mot de passe oublié ?</a></p>
      </form>

      <form id="fReset" onsubmit="BSL.reset(event)" hidden>
        <p class="muted" style="margin-top:0;font-size:14px">Entrez votre e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
        <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
        <button class="btn" type="submit">Envoyer le lien</button>
        <p style="text-align:center;margin:14px 0 0"><a href="#" style="text-decoration:underline;font-size:14px"
           onclick="BSL.openAuth('login');return false">← Retour à la connexion</a></p>
      </form>
    </div>`;
    m.addEventListener("click", e => { if (e.target === m) B.closeAuth(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") B.closeAuth(); });
    document.body.appendChild(m);
  }
  function showErr(t) { const e = $("#amErr"); e.textContent = t || ""; e.hidden = !t; }
  function friendly(err) {
    const m = (err && err.message) || "";
    if (/already registered/i.test(m)) return "Cet e-mail est déjà inscrit. Utilisez l'onglet Connexion.";
    if (/invalid login/i.test(m)) return "E-mail ou mot de passe incorrect.";
    if (/password/i.test(m)) return "Mot de passe trop court (6 caractères minimum).";
    if (/rate limit|too many/i.test(m)) return "Trop de tentatives. Réessayez dans quelques minutes.";
    if (/not confirmed/i.test(m)) return "Confirmez d'abord votre e-mail (lien reçu par message).";
    if (/fetch|network/i.test(m)) return "Problème de connexion internet.";
    return m || "Une erreur est survenue.";
  }

  B.openAuth = function (mode, info) {
    mode = ["login", "reset"].includes(mode) ? mode : "signup";
    $("#authModal").hidden = false;
    document.body.style.overflow = "hidden";
    $("#amTitle").textContent = mode === "signup" ? "Rejoignez BSL Zénith" : mode === "reset" ? "Mot de passe oublié" : "Bon retour !";
    $("#fReset").hidden = mode !== "reset";
    $("#fSignup").hidden = mode !== "signup";
    $("#fLogin").hidden = mode !== "login";
    $("#tSignup").classList.toggle("on", mode === "signup");
    $("#tLogin").classList.toggle("on", mode === "login");
    const i = $("#amInfo");
    if (info !== undefined) { i.textContent = info; i.hidden = !info; }
    showErr("");
  };
  B.closeAuth = function () {
    const m = $("#authModal");
    if (m) m.hidden = true;
    document.body.style.overflow = "";
    B.pendingUrl = null;
    B.pendingAdd = null;
  };
  async function afterAuth() {
    const go = B.pendingUrl, add = B.pendingAdd;
    B.closeAuth();
    await B.refresh();
    B.renderAuthZone();
    await loadCartCount();
    document.dispatchEvent(new Event("bsl-auth"));
    if (go) location.href = go;
    else if (add) B.addToCart(add);
  }
  B.signup = async function (e) {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    btn.disabled = true; showErr("");
    const { data, error } = await sb.auth.signUp({
      email: f.email.value.trim(),
      password: f.pass.value,
      options: { data: { first_name: f.first.value.trim(), last_name: f.last.value.trim() } },
    });
    btn.disabled = false;
    if (error) return showErr(friendly(error));
    if (!data.session) {
      // Confirmation e-mail encore activée dans Supabase
      const i = $("#amInfo");
      i.textContent = "Compte créé ! Ouvrez le lien reçu par e-mail pour l'activer, puis connectez-vous.";
      i.hidden = false; B.openAuth("login");
      return;
    }
    afterAuth();
  };
  B.login = async function (e) {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    btn.disabled = true; showErr("");
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.pass.value });
    btn.disabled = false;
    if (error) return showErr(friendly(error));
    afterAuth();
  };
  B.reset = async function (e) {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    btn.disabled = true; showErr("");
    const redirectTo = new URL("reinitialiser.html", location.href).href;
    const { error } = await sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo });
    btn.disabled = false;
    if (error) return showErr(friendly(error));
    B.openAuth("login", "Si cet e-mail est inscrit, un lien de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.");
  };
  B.logout = async function () { await sb.auth.signOut(); location.href = "index.html"; };

  // Clic sur un produit : membre -> fiche ; visiteur -> invitation à s'inscrire
  B.openProduct = function (id) {
    const url = "produit.html?id=" + encodeURIComponent(id);
    if (B.user) { location.href = url; return; }
    B.pendingUrl = url;
    B.openAuth("signup", "Inscrivez-vous gratuitement pour voir les détails de ce produit.");
  };

  B.noimg = '<svg viewBox="0 0 48 48" width="40%" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--mu);opacity:.55"><rect x="6" y="9" width="36" height="30" rx="4"/><circle cx="17" cy="20" r="3.5"/><path d="M6 34l10-9 8 7 6-5 12 10"/></svg>';
  // Nombre compact : 1250 -> 1,3 k
  B.n = n => {
    n = Number(n) || 0;
    return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",").replace(",0", "") + " k" : String(n);
  };
  // Carte produit commune (accueil, catalogue)
  B.card = function (p) {
    const old = p.old_price != null ? p.old_price : p.price;
    const img = p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc(p.name)}" loading="lazy">` : B.noimg;
    const price = p.on_promo
      ? `<span class="price">${B.fmt(p.final_price)}</span><span class="old">${B.fmt(old)}</span>`
      : `<span class="price">${B.fmt(p.final_price)}</span>`;
    return `<div class="pitem"><button class="pcard" onclick="BSL.openProduct('${esc(p.id)}')">
      <div class="im">${img}${p.on_promo ? '<span class="badge">PROMO</span>' : ""}${p.is_new ? '<span class="badge new">NOUVEAU</span>' : ""}</div>
      <div class="b"><span class="n">${esc(p.name)}</span><span class="c">${esc(p.category_name || "")}</span>
      <div>${price}</div>
      <div class="stats"><span>${B.n(p.likes_count)} j'aime</span><span>${B.n(p.views_count)} vues</span></div>
      ${B.user ? "" : '<span class="lock">Détails après inscription</span>'}</div></button>
      <button class="btn ghost sm addcart" type="button" onclick="BSL.addToCart('${esc(p.id)}', this)">Ajouter au panier</button></div>`;
  };

  /* ---------- Panier ---------- */
  B.cartCount = 0;
  B.setCartCount = function (n) {
    B.cartCount = n || 0;
    const b = $("#cartCount");
    if (b) { b.textContent = B.cartCount > 99 ? "99+" : B.cartCount; b.hidden = !B.cartCount; }
  };
  async function loadCartCount() {
    if (!B.user) return B.setCartCount(0);
    const r = await sb.from("cart_items").select("product_id", { count: "exact", head: true }).eq("user_id", B.user.id);
    B.setCartCount(r.count || 0);
  }
  B.toast = function (msg, withLink) {
    let t = $("#pubtoast");
    if (!t) { t = document.createElement("div"); t.id = "pubtoast"; t.className = "pubtoast"; document.body.appendChild(t); }
    t.innerHTML = `<span>${esc(msg)}</span>${withLink ? '<a href="panier.html">Voir le panier</a>' : ""}`;
    t.classList.add("show");
    clearTimeout(B._tt); B._tt = setTimeout(() => t.classList.remove("show"), 3500);
  };
  // Ajoute 1 exemplaire ; retourne la quantité dans le panier (ou null si impossible)
  B.addToCart = async function (id, btn) {
    if (!B.user) {
      B.pendingAdd = id;
      B.openAuth("signup", "Inscrivez-vous gratuitement pour utiliser le panier.");
      return null;
    }
    if (btn) btn.disabled = true;
    const cur = await sb.from("cart_items").select("quantity").eq("user_id", B.user.id).eq("product_id", id).maybeSingle();
    const q = Math.min(99, (cur.data ? cur.data.quantity : 0) + 1);
    const { error } = await sb.from("cart_items").upsert({ user_id: B.user.id, product_id: id, quantity: q }, { onConflict: "user_id,product_id" });
    if (btn) btn.disabled = false;
    if (error) { B.toast(/plein/i.test(error.message) ? "Panier plein (50 articles maximum)." : "Ajout impossible, réessayez."); return null; }
    if (!cur.data) B.setCartCount(B.cartCount + 1);
    B.toast(cur.data ? `Quantité mise à jour : ${q}` : "Ajouté au panier", true);
    if (btn) { const old = btn.textContent; btn.textContent = q > 1 ? `Dans le panier (${q})` : "Ajouté"; setTimeout(() => (btn.textContent = old), 2000); }
    return q;
  };
  B.loadCartCount = loadCartCount;

  /* ---------- Partager l'application (lien du site, pour que d'autres l'installent) ---------- */
  const siteUrl = () => B.link("");
  const SHARE_TEXT = "Installez l'application BSL Zénith (énergie solaire, électronique, télécoms). Ouvrez ce lien dans Chrome, puis appuyez sur « Installer l'application ».";

  /* Partage « image + texte » : la feuille de partage d'Android affiche alors l'image (le logo ou la photo du produit)
     au lieu d'afficher en gros l'adresse « nom-du-compte.github.io ». Le lien reste écrit dans le message. */
  const imgFile = async (src, base) => {
    const r = await fetch(src, { cache: "force-cache" });
    if (!r.ok) throw new Error("image");
    const blob = await r.blob();
    const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").replace(/[^a-z0-9]/g, "") || "png";
    return new File([blob], base + "." + ext, { type: blob.type || "image/png" });
  };
  let iconP = null;      // logo préchargé : le partage reste instantané (le navigateur exige un geste récent)
  const getIcon = () => iconP || (iconP = imgFile("icons/icon-192.png", "BSL-Zenith").catch(() => imgFile("icons/apple-touch-icon.png", "BSL-Zenith")).catch(() => null));
  addEventListener("load", () => setTimeout(getIcon, 1500));

  // BSL.shareWith({ title, text, url, image?, fileName?, heading?, note? })
  B.shareWith = async function (o) {
    const text = o.text || SHARE_TEXT;
    if (navigator.share) {
      try {   // 1) image + texte (le lien est dans le texte)
        const file = o.image ? await imgFile(o.image, o.fileName || "BSL-Zenith").catch(() => null) : null;
        const f = file || await getIcon();
        if (f) {
          const data = { files: [f], title: o.title, text: text + "\n" + o.url };
          if (navigator.canShare && navigator.canShare(data)) { await navigator.share(data); return true; }
        }
      } catch (e) { if (e && e.name === "AbortError") return false; }
      try {   // 2) à défaut : partage classique avec le lien
        await navigator.share({ title: o.title, text, url: o.url }); return true;
      } catch (e) { if (e && e.name === "AbortError") return false; }
    }
    shareFallback(o.url, text, o.heading, o.note); return true;   // 3) sinon : copier le lien ou WhatsApp
  };

  B.share = () => B.shareWith({ title: "BSL Zénith", text: SHARE_TEXT, url: siteUrl() });

  function shareFallback(url, text, heading, note) {
    text = text || SHARE_TEXT;
    let m = $("#shareModal");
    if (!m) {
      m = document.createElement("div"); m.id = "shareModal"; m.className = "modal"; m.hidden = true;
      m.addEventListener("click", e => { if (e.target === m) m.hidden = true; });
      document.addEventListener("keydown", e => { if (e.key === "Escape") m.hidden = true; });
      document.body.appendChild(m);
    }
    const wa = "https://wa.me/?text=" + encodeURIComponent(text + " " + url);
    m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">
      <button class="x" type="button" aria-label="Fermer" onclick="document.getElementById('shareModal').hidden=true">&times;</button>
      <h2>${esc(heading || "Partager l'application")}</h2>
      <p>${esc(note || "Envoyez ce lien : la personne pourra ouvrir le site puis l'installer sur son téléphone.")}</p>
      <label>Lien du site<input id="shareLink" value="${esc(url)}" readonly onfocus="this.select()"></label>
      <button class="btn" type="button" id="shareCopy">Copier le lien</button>
      <a class="btn wa" style="margin-top:8px;text-align:center;text-decoration:none" href="${wa}" target="_blank" rel="noopener">Envoyer sur WhatsApp</a></div>`;
    m.hidden = false;
    $("#shareCopy").onclick = async () => {
      try { await navigator.clipboard.writeText(url); }
      catch (e) { const i = $("#shareLink"); i.select(); try { document.execCommand("copy"); } catch (x) {} }
      B.toast("Lien copié");
    };
  }

  buildModal();
  B._partBDone();      // prévient la partie 1 que tout est prêt
})();
