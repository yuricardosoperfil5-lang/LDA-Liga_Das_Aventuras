/* ============================================================================
   jogo/perfil-e-conquistas.js — o hub (lobby): versão, novidades, XP, conquistas e perfil

   Para mudar versão/novidades/XP/conquistas, procure por "LDA — DADOS DO HUB" (logo abaixo).
   ============================================================================ */
;
/* =====================================================================================
   LDA — DADOS DO HUB: versão, novidades, XP e conquistas   (EDITE AQUI)

   COMO ATUALIZAR (vale para pessoas e para o Claude em outros chats):
   1. Toda mudança no jogo (nova função, ajuste, correção visível ao jogador) =>
        a) suba PR_VERSION pela regra de quatro números (ex.: 1.7.0.0), definida pelo Yuri em 2027-01-01:
           1º número: só muda em atualização muito grande mesmo;
           2º número: muda a cada minijogo adicionado;
           3º número: muda a cada atualização de mapa dos minijogos;
           4º número: muda a cada mudança pequena (configurações, botão novo, pequenas regras).
           Se uma atualização tiver mudanças de mais de um tipo, só muda UM número: o maior,
           o mais à esquerda (ex.: mapa novo + mudança de configuração = só o 3º número sobe).
           Todas as mudanças são registradas nas Novidades, mesmo as pequenas.
        b) adicione uma entrada NO TOPO de PR_NEWS com essa versão, a data (AAAA-MM-DD),
           um título curto e 2 a 6 itens em português, escritos para quem joga (não para quem programa);
        c) a entrada mais nova SEMPRE tem v === PR_VERSION (o selo vermelho de "Novidades" aparece
           sozinho para quem ainda não viu essa versão).
   2. Conquista nova => acrescente UMA linha em PR_ACHIEVEMENTS (id único em snake_case, ícone [nome de uma classe
       .ic-NOME do CSS, sem emoji], nome, descrição,
      XP da recompensa de 15 a 50 e a função ok). `ok(p, c)` recebe o perfil `p` (contadores abaixo) e o evento `c`
      que acabou de acontecer, com c.level (nível atual):
        c.kind === "round"  : { rank, points, players, game, value }   (game: obstaculos | bola | esconde | cozinha)
        c.kind === "match"  : { champion, players }
        c.kind === "goal" | "finish"
      Contadores em `p`: xp, rodadas, vitorias, partidas, titulos, gols, chegadas.
      Para um contador novo: acrescente o nome em NUMS e no `applyEvent` de hub-core.js (bloco "Task: contadores").
   3. XP e curva de níveis: PR_XP (nível L -> L+1 custa levelBase * L XP).
   O progresso (XP, conquistas) é salvo no aparelho, na chave localStorage "pr.profile".
   ===================================================================================== */
window.PR_VERSION = "1.8.0.2";

window.PR_NEWS = [
  {
    v: "1.8.0.2",
    data: "2027-01-02",
    titulo: "Vozes na Cidade e mini mapa na Fórmula Um",
    itens: [
      "Na Cidade do Esconde-Esconde, todo mundo fala agora: moradores e jogadores têm falas engraçadas em português, com sotaques variados, e balão na cabeça.",
      "Consertado o carregamento da Cidade na segunda rodada sem fechar o jogo.",
      "A Fórmula Um ganhou um mini mapa da pista no canto da tela, mostrando onde cada carro está."
    ]
  },
  {
    v: "1.8.0.1",
    data: "2027-01-02",
    titulo: "Atualizações chegam na hora",
    itens: [
      "Consertado o problema de alguns celulares ficarem presos numa versão antiga do jogo.",
      "Agora, quando sai uma atualização, o celular baixa a versão nova sozinho ao abrir o jogo, sem precisar apagar cache."
    ]
  },
  {
    v: "1.8.0.0",
    data: "2027-01-01",
    titulo: "Novo minijogo: Fórmula Um",
    itens: [
      "Chegou a Fórmula Um: corrida de 3 voltas numa pista inspirada em Suzuka, com carros de corrida na cor de cada jogador.",
      "Dá para trocar de câmera durante a corrida: por fora do carro, de dentro do cockpit ou do capô.",
      "Os adversários aparecem na pista como fantasmas, sem bater um no outro: vence quem completar as 3 voltas primeiro.",
      "Sons de verdade de corrida: motor, pneu, batida e torcida."
    ]
  },
  {
    v: "1.7.3.0",
    data: "2027-01-01",
    titulo: "Esconde-Esconde: novo mapa Cidade",
    itens: [
      "O Esconde-Esconde ganhou um mapa novo: a Cidade, com prédios, ruas, calçadas e árvores.",
      "Na Cidade, em vez de animais, os jogadores se disfarçam de pessoas e se misturam com os moradores.",
      "Só os jogadores fazem barulho: os moradores não têm ícone de fala, então o caçador precisa prestar atenção no som.",
      "O mapa da Fazenda continua como opção: quem cria a sala escolhe Fazenda ou Cidade no painel Modo de jogo."
    ]
  },
  {
    v: "1.7.2.1",
    data: "2026-12-31",
    titulo: "Tela final do campeonato com fundo de vitória",
    itens: [
      "A tela de fim de jogo do campeonato agora tem o mesmo fundo bonito da tela de vitória das rodadas.",
      "Os personagens aparecem sobre círculos coloridos, com nome e pontos."
    ]
  },
  {
    v: "1.7.2.0",
    data: "2026-12-31",
    titulo: "Bola Gigante: campo virou um parque na cidade",
    itens: [
      "O campo da Bola Gigante agora é um parque no meio da cidade, com árvores, prédios ao fundo, cerquinha e bancos.",
      "A partida da Bola Gigante ficou mais longa: de 90 para 180 segundos."
    ]
  },
  {
    v: "1.7.1.1",
    data: "2026-12-30",
    titulo: "Caça ao Cervo: recarga da arma e mais tempo",
    itens: [
      "A arma da Caça ao Cervo agora tem pente de 10 balas: quando acaba, ela abaixa e recarrega em 3 segundos.",
      "A caçada ficou mais longa: de 90 para 110 segundos."
    ]
  },
  {
    v: "1.7.1.0",
    data: "2026-12-30",
    titulo: "Corrida de Obstáculos: pista nova e dois mapas",
    itens: [
      "A Corrida de Obstáculos ganhou uma pista nova, larga e cheia de obstáculos: barras girando, buracos, paredes que deslizam, ponte de martelos e esteira.",
      "Agora dá para empurrar os outros jogadores, com botão ou esbarrando.",
      "O mapa antigo continua como opção: quem cria a sala escolhe Mapa Novo ou Antigo no painel Modo de jogo."
    ]
  },
  {
    v: "1.7.0.2",
    data: "2026-12-30",
    titulo: "Tela de vitória nova e ajustes nos minijogos",
    itens: [
      "A tela de resultado da rodada ficou nova, com pódio, medalhas e fundo de feira medieval.",
      "Na Bola Gigante, cada gol tem a cor de quem defende, e toques de dois jogadores ao mesmo tempo somam e fazem a bola subir.",
      "No Esconde-Esconde, a pontuação ficou justa para qualquer quantidade de jogadores: achar todos vale 10 para o caçador e sobreviver vale 10.",
      "Na Cozinha, saiu a plaquinha dos pratos que tapava a visão da panela em telas pequenas."
    ]
  },
  {
    v: "1.7.0.1",
    data: "2026-12-29",
    titulo: "Painel Modo de jogo organizado",
    itens: [
      "O painel Modo de jogo foi reorganizado, com um cartão para cada minijogo.",
      "A Cozinha ganhou opções no painel: duração da partida e modo Normal ou Eventos."
    ]
  },
  {
    v: "1.7.0",
    data: "2026-12-29",
    titulo: "Novo minijogo: Caça ao Cervo e controles novos",
    itens: [
      "Novo minijogo Caça ao Cervo: compita para abater mais cervos, com luneta e câmera lenta da bala.",
      "Campeonato de Cozinha maior, com painel de pedidos na parede e pratos visíveis.",
      "Shift Lock no PC: a câmera segue o mouse sem segurar o botão direito.",
      "Teclas personalizáveis: troque qualquer tecla, deixe sem tecla com Delete ou Backspace e use botão esquerdo, direito e scroll do mouse.",
      "Todas as ações dos minijogos agora estão nas configurações de teclado, incluindo Correr."
    ]
  },
  {
    v: "1.6.0",
    data: "2026-12-26",
    titulo: "Novo minijogo: Campeonato de Cozinha",
    itens: [
      "Cozinhe com o seu personagem, no estilo Overcooked, cada um na sua cozinha.",
      "Seis receitas rápidas, com no máximo 3 ingredientes por pedido.",
      "A cozinha se ajusta para 2, 3 ou 4 jogadores.",
      "Lave os pratos sujos e não deixe a comida queimar."
    ]
  },
  {
    v: "1.4.0",
    data: "2026-12-24",
    titulo: "Visual cartoon e nova tela inicial",
    itens: [
      "A tela inicial ganhou um novo cenário.",
      "Botões, janelas, placar e controles de toque estão com visual de desenho animado.",
      "Os emojis deram lugar a ícones próprios e a retratos dos personagens.",
      "A contagem para começar agora usa números grandes e coloridos."
    ]
  },
  {
    v: "1.3.0",
    data: "2026-12-23",
    titulo: "Lobby novo e botão de sair da partida",
    itens: [
      "O lobby ganhou um cenário novo: o pátio do castelo nas ilhas flutuantes.",
      "No menu de configurações, durante a partida, há o botão Sair da partida.",
      "Se o anfitrião usar o botão, todos voltam ao lobby na mesma sala para ajustar o modo."
    ]
  },
  {
    v: "1.2.0",
    data: "2026-12-23",
    titulo: "Esconde-Esconde: barulho obrigatório e sons reais",
    itens: [
      "Todos os bichos e o tiro agora usam gravações reais.",
      "Ao escolher um bicho, um bicho igual sai da vila: são sempre 3 de cada no mapa.",
      "Os escondidos têm um botão para fazer barulho. Quem passar 15 segundos calado faz barulho sem querer.",
      "A contagem de cada um aparece na lista de jogadores.",
      "A cada barulho, aparece ao lado do relógio o nome do jogador e a distância até o caçador."
    ]
  },
  {
    v: "1.1.0",
    data: "2026-12-22",
    titulo: "Novo minijogo: Esconde-Esconde",
    itens: [
      "Um jogador é sorteado como caçador e ganha uma espingarda com 5 balas. Ele espera 10 segundos sem ver nada.",
      "Os outros escolhem um bicho (cachorro, gato, coelho, porco, vaca, pintinho, raposa ou panda) e se escondem na vila.",
      "A vila está cheia de bichos de verdade andando à toa e fazendo barulho. Descubra quem é jogador!",
      "O caçador vence se achar todos. Os bichos vencem se as balas ou o tempo (2 minutos) acabarem."
    ]
  },
  {
    v: "1.0.0",
    data: "2026-12-17",
    titulo: "Hub, perfil, XP, conquistas e novidades",
    itens: [
      "Novo hub depois do JOGAR: seu personagem no centro e o botão JOGAR no canto, como num jogo de verdade.",
      "Botão + ao lado do personagem para chamar amigos: eles aparecem ao seu lado (até 4 jogadores).",
      "Perfil com apelido editável, nível e barra de XP. Você ganha XP a cada rodada e partida.",
      "10 conquistas para desbloquear, cada uma com recompensa de XP.",
      "Área de Novidades com a versão do jogo e o que mudou em cada atualização.",
      "Minijogos e rodadas agora ficam no cartão de modo, ao lado do botão JOGAR."
    ]
  }
];

window.PR_XP = { round: 10, perPoint: 2, roundWin: 10, matchDone: 20, champion: 30, levelBase: 50 };

window.PR_ACHIEVEMENTS = [
  { id: "primeira_partida", icone: "party", nome: "Primeira partida", desc: "Termine uma partida completa", xp: 20, ok: (p) => p.partidas >= 1 },
  { id: "primeira_vitoria", icone: "medal", nome: "Primeira vitória", desc: "Vença uma rodada", xp: 15, ok: (p) => p.vitorias >= 1 },
  { id: "campeao", icone: "trophy", nome: "Campeão", desc: "Seja o campeão de uma partida", xp: 50, ok: (p) => p.titulos >= 1 },
  { id: "veterano", icone: "vet", nome: "Veterano", desc: "Jogue 5 partidas", xp: 30, ok: (p) => p.partidas >= 5 },
  { id: "pegando_jeito", icone: "fire", nome: "Pegando o jeito", desc: "Vença 3 rodadas", xp: 25, ok: (p) => p.vitorias >= 3 },
  { id: "artilheiro", icone: "ball", nome: "Artilheiro", desc: "Marque um gol na Bola Gigante", xp: 20, ok: (p) => p.gols >= 1 },
  { id: "festeiro", icone: "balloons", nome: "Festeiro", desc: "Jogue uma rodada com 4 jogadores", xp: 25, ok: (p, c) => c.kind === "round" && c.players >= 4 },
  { id: "nivel5", icone: "star", nome: "Nível 5", desc: "Chegue ao nível 5", xp: 40, ok: (p, c) => c.level >= 5 }
];

/* visual cartoon: nota musical do esconde-esconde e contagem regressiva com números desenhados */
window.PR_NOTE = new Image();
window.PR_NOTE.src = "data:image/webp;base64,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";
(() => {
  const big = document.getElementById("big");
  if (!big) return;
  new MutationObserver(() => { big.dataset.n = big.textContent; }).observe(big, { childList: true, characterData: true, subtree: true });
})();
;
/* LDA — HUB: lógica pura (perfil, nível, XP, conquistas, novidades lidas).
   Sem DOM e sem rede: recebe eventos já prontos e devolve o que mudou. Dados em PR_* (bloco anterior). */
(() => {
"use strict";
const KEY = "pr.profile", MAXV = 1e7;
const NUMS = ["xp", "rodadas", "vitorias", "partidas", "titulos", "gols", "chegadas"];

const newProfile = () => { const p = { conquistas: {}, novidadeVista: "" }; NUMS.forEach((k) => { p[k] = 0; }); return p; };

function loadProfile(storage) {
  const p = newProfile();
  let raw;
  try { raw = JSON.parse(storage.getItem(KEY)); } catch (e) { return p; }
  if (!raw || typeof raw !== "object") return p;
  NUMS.forEach((k) => { const v = raw[k]; if (typeof v === "number" && isFinite(v) && v > 0) p[k] = Math.min(MAXV, Math.floor(v)); });
  const c = raw.conquistas;
  if (c && typeof c === "object" && !Array.isArray(c)) for (const id in c) if (/^[a-z0-9_]{1,30}$/.test(id) && typeof c[id] === "string") p.conquistas[id] = c[id].slice(0, 10);
  if (typeof raw.novidadeVista === "string") p.novidadeVista = raw.novidadeVista.slice(0, 20);
  return p;
}
function saveProfile(storage, p) { try { storage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* armazenamento bloqueado: segue sem salvar */ } }

// XP acumulado necessário para ALCANÇAR o nível L: levelBase/2 · (L-1) · L  (nível L -> L+1 custa levelBase · L)
const req = (L) => PR_XP.levelBase / 2 * (L - 1) * L;
function levelInfo(xp) {
  const x = typeof xp === "number" && isFinite(xp) && xp > 0 ? xp : 0;
  let L = Math.max(1, Math.floor((1 + Math.sqrt(1 + 8 * x / PR_XP.levelBase)) / 2));
  while (req(L + 1) <= x) L++;
  while (L > 1 && req(L) > x) L--;
  const need = PR_XP.levelBase * L, into = x - req(L);
  return { level: L, into, need, pct: Math.floor(into / need * 100) };
}

const today = () => new Date().toISOString().slice(0, 10);

// Contadores + XP do evento + conquistas. MUTA `p`; devolve { xp (ganho total, com conquistas), unlocked, level:{from,to} }.
function applyEvent(p, ev) {
  const X = PR_XP, from = levelInfo(p.xp).level;
  let gain = 0;
  // ---- contadores e XP por tipo de evento ----
  if (ev.kind === "round") {
    p.rodadas++;
    const win = ev.rank === 1;
    if (win) p.vitorias++;
    gain = X.round + Math.max(0, ev.points | 0) * X.perPoint + (win ? X.roundWin : 0);
  } else if (ev.kind === "match") {
    p.partidas++;
    gain = X.matchDone;
    if (ev.champion) { p.titulos++; gain += X.champion; }
  } else if (ev.kind === "goal") p.gols++;
  else if (ev.kind === "finish") p.chegadas++;
  p.xp += gain;
  // ---- conquistas: repete até estabilizar, porque a recompensa em XP pode subir o nível ----
  const unlocked = [];
  for (let i = 0; i < 5; i++) {
    const level = levelInfo(p.xp).level;
    let any = false;
    for (const a of PR_ACHIEVEMENTS) {
      if (p.conquistas[a.id]) continue;
      let ok = false;
      try { ok = !!a.ok(p, Object.assign({}, ev, { level })); } catch (e) { /* conquista mal escrita não derruba o jogo */ }
      if (!ok) continue;
      p.conquistas[a.id] = today(); p.xp += a.xp; gain += a.xp; unlocked.push(a); any = true;
    }
    if (!any) break;
  }
  p.xp = Math.min(p.xp, MAXV);
  return { xp: gain, unlocked, level: { from, to: levelInfo(p.xp).level } };
}

const newsUnread = (p) => p.novidadeVista !== PR_VERSION;
const markNewsSeen = (p) => { p.novidadeVista = PR_VERSION; };

window.PRHubCore = { newProfile, loadProfile, saveProfile, levelInfo, applyEvent, newsUnread, markNewsSeen };
})();
;
/* =====================================================================================
   LDA — HUB (tela depois do JOGAR): perfil, XP, conquistas, novidades, convite pelo "+".
   O hub É o lobby: a sala do servidor é criada sozinha (reaproveita o af() do jogo pelos botões ocultos
   #create / #join da tela #s-join). Nada aqui desenha quadros ou roda em intervalos: só DOM e eventos.
   Pontes com o código minificado: window.PRApp (net, state, go, render, toast, play, share, view,
   refresh3d, CHARS, CHAR_NAMES, ERR) e os ganchos PRHub.init / enter / onRoom / localPlayers.
   ===================================================================================== */
(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const C = window.PRHubCore;
const store = {
  getItem(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bloqueado: segue sem salvar */ } }
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SLOT = 2.1, VIEW_H = 5.9; // espaçamento entre personagens no 3D (yS) e altura visível da câmera do lobby, em unidades do mundo
const MODALS = ["mProfile", "mAch", "mNews", "mChars", "mMode", "mInvite"];

let app = null, profile = C.loadProfile(store);
let online = false, rejoinPending = false, creating = null, retryT = 0, pendingCode = "", openId = "", count = 1, qT = 0;
const queue = [];

/* ---------- apelido ---------- */
const cleanNick = (raw) => String(raw == null ? "" : raw).replace(/[\u0000-\u001f<>&"'`]/g, "").replace(/\s+/g, " ").trim().slice(0, 14);
const getNick = () => cleanNick(store.getItem("pr.nick")) || "Jogador";
const myChar = () => {
  const me = app && app.state.room && app.state.room.players.find((p) => p.id === app.state.me);
  const c = (me && me.character) || store.getItem("pr.char");
  return app && app.CHARS.includes(c) ? c : "Knight";
};
const myColor = () => {
  const me = app && app.state.room && app.state.room.players.find((p) => p.id === app.state.me);
  return (me && me.color) || "#ff4d6d";
};

async function setNick(raw) {
  const n = cleanNick(raw) || getNick(); // vazio mantém o apelido anterior
  store.setItem("pr.nick", n);
  if (app && app.state.room) await app.net.call("player:nick", { nick: n });
  else if (app) app.refresh3d();
  renderProfile();
  return n;
}

/* ---------- toasts em fila (XP, conquistas, nível) ---------- */
function say(msg, icon) { queue.push([msg, icon]); if (!qT) pump(); }
function pump() {
  const m = queue.shift();
  if (!m) { qT = 0; return; }
  if (app) app.toast(m[0], m[1]);
  qT = setTimeout(pump, 2300);
}

/* ---------- XP / conquistas ---------- */
function award(ev) {
  const r = C.applyEvent(profile, ev);
  C.saveProfile(store, profile);
  const bonus = r.unlocked.reduce((s, a) => s + a.xp, 0), base = r.xp - bonus;
  if (base > 0) say("+" + base + " XP");
  r.unlocked.forEach((a) => say("Conquista: " + a.nome + " (+" + a.xp + " XP)", "medal"));
  if (r.level.to > r.level.from) say("Nível " + r.level.to + "!", "star");
  renderProfile();
}

/* ---------- renderização ---------- */
function renderProfile() {
  const li = C.levelInfo(profile.xp), ch = myChar(), got = PR_ACHIEVEMENTS.filter((a) => profile.conquistas[a.id]).length;
  $("hubNick").textContent = getNick();
  $("hubLvl").textContent = "Nv " + li.level;
  $("hubXpBar").style.width = li.pct + "%";
  $("hubAv").firstElementChild.className = "pav pav-" + ch;
  $("hubAv").style.setProperty("--c", myColor());
  $("hubChars").firstElementChild.className = "pav pav-" + ch;
  $("hubAchCount").textContent = got + "/" + PR_ACHIEVEMENTS.length;
  $("hubNewsBadge").hidden = !C.newsUnread(profile);
  if (openId === "mProfile") renderProfileModal();
}
function renderProfileModal() {
  const li = C.levelInfo(profile.xp);
  $("profAv").firstElementChild.className = "pav pav-" + myChar();
  $("profAv").style.setProperty("--c", myColor());
  $("profLvl").textContent = "Nível " + li.level;
  $("profBar").style.width = li.pct + "%";
  $("profXp").textContent = Math.floor(li.into) + " / " + li.need + " XP";
  const rows = [["Partidas", "partidas"], ["Títulos", "titulos"], ["Rodadas", "rodadas"], ["Vitórias", "vitorias"], ["Gols", "gols"], ["Chegadas", "chegadas"], ["XP total", "xp"]];
  $("profStats").innerHTML = rows.map(([l, k]) => `<div class="stat"><b>${profile[k]}</b><small>${l}</small></div>`).join("");
}
const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; };
function renderAch() {
  const got = PR_ACHIEVEMENTS.filter((a) => profile.conquistas[a.id]).length;
  $("achSum").textContent = got + " de " + PR_ACHIEVEMENTS.length + " desbloqueadas";
  $("achList").innerHTML = PR_ACHIEVEMENTS.map((a) => {
    const d = profile.conquistas[a.id];
    return `<div class="ach${d ? " on" : ""}"><i class="ic ic-${a.icone}"></i><span><b>${esc(a.nome)}</b><small>${esc(a.desc)}</small><em>${d ? '<i class="ic ic-check"></i> ' + esc(fmtDate(d)) : "+" + a.xp + " XP"}</em></span></div>`;
  }).join("");
}
function renderNews() {
  $("newsVer").textContent = "v" + PR_VERSION;
  $("newsList").innerHTML = PR_NEWS.map((n) =>
    `<section class="news-item"><h3><span>${esc(n.titulo)}</span><small>v${esc(n.v)} · ${esc(fmtDate(n.data))}</small></h3><ul>${n.itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></section>`).join("");
}

// "+" fica logo à direita do último personagem (posição no 3D: yS em hub/lobby; câmera fixa => conta em px, sem projetar)
function placePlus(n) {
  count = n;
  const plus = $("plus");
  plus.hidden = n >= 4;
  plus.style.setProperty("--dx", Math.round(((n - 1) / 2 * SLOT + SLOT) * innerHeight / VIEW_H) + "px");
}

/* ---------- modais ---------- */
function closeModals() { MODALS.forEach((m) => { $(m).hidden = true; }); openId = ""; }
function openModal(id, firstTime) {
  if (id === "mInvite" && !(app && app.state.room)) return app && app.toast("Conectando ao servidor…");
  closeModals();
  openId = id;
  $(id).hidden = false;
  if (id === "mProfile") {
    renderProfileModal();
    $("profAsk").textContent = firstTime ? "COMO QUER SER CHAMADO?" : "APELIDO";
    $("profNick").value = firstTime ? "" : getNick();
    if (firstTime) $("profNick").focus({ preventScroll: true });
  }
  else if (id === "mAch") renderAch();
  else if (id === "mNews") { renderNews(); C.markNewsSeen(profile); C.saveProfile(store, profile); $("hubNewsBadge").hidden = true; }
}

/* ---------- sala: criação automática e entrar por código ---------- */
const maybeEnsure = () => { if (app && app.state.mode === "lobby" && !app.state.room && online && !rejoinPending) ensureRoom(); };

function ensureRoom() {
  if (creating) return creating;
  if (!app || app.state.room || !online || rejoinPending) return Promise.resolve();
  creating = (async () => {
    try {
      for (let i = 0; i < 2 && !app.state.room; i++) {
        const code = pendingCode, btn = $(code ? "join" : "create");
        if (btn.disabled) break; // já há uma chamada do jogo em andamento
        $("nick").value = getNick();
        $("code").value = code;
        await btn.onclick(); // devolve a Promise do af(): cria/entra, guarda a sessão e mostra o lobby
        if (app.state.room) break;
        if (code) { pendingCode = ""; $("code").value = ""; continue; } // não entrou na sala do amigo: cria a própria
        break;
      }
    } finally {
      creating = null;
      pendingCode = "";
      if (!app.state.room && app.state.mode === "lobby") { clearTimeout(retryT); retryT = setTimeout(maybeEnsure, 3000); }
    }
  })();
  return creating;
}

async function joinCode(raw) {
  const code = String(raw || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  if (code.length !== 4) { app.toast("Digite o código de 4 letras"); return false; }
  if (app.state.room && app.state.room.code === code) { closeModals(); return true; }
  if (creating) await creating;
  closeModals();
  if (app.state.room) {
    await app.net.call("room:leave", {});
    app.net.setSession(null);
    app.state.room = app.state.me = null;
    renderConn();
    app.refresh3d();
  }
  pendingCode = code;
  await ensureRoom();
  const ok = !!app.state.room && app.state.room.code === code;
  if (!ok && !app.state.room) await ensureRoom(); // falhou: garante uma sala própria
  return ok;
}

/* ---------- estado do hub ---------- */
function renderConn() {
  if (!app || app.state.room) return;
  $("start").hidden = false;
  $("start").disabled = true;
  $("waitMsg").hidden = false;
  $("waitMsg").textContent = online ? "Criando sala…" : "Conectando ao servidor…";
  $("hubRoomCode").textContent = "----";
  $("roomCode").textContent = "----";
  placePlus(1);
  renderProfile();
}

function onRoom(room, meId) {
  const host = room.hostId === meId, tot = room.minigames.length, n = Array.isArray(room.pick) ? room.pick.length : tot;
  $("start").hidden = !host;
  $("start").disabled = false;
  $("hubRoomCode").textContent = room.code;
  $("hubModeTxt").textContent = (n === tot ? "Todos os minijogos" : n + (n === 1 ? " minijogo" : " minijogos")) + " · " + room.totalRounds + (room.totalRounds > 1 ? " rodadas" : " rodada");
  placePlus(room.players.length);
  renderProfile();
}

function localPlayers() {
  return [{ id: "local", nick: getNick(), character: myChar(), slot: 0, color: "#ff4d6d", total: 0 }];
}

function enter() {
  if (!app) return;
  const first = !store.getItem("pr.nick"); // 1ª visita: pede o apelido
  closeModals();
  renderConn();
  app.refresh3d();
  ensureRoom();
  if (first) openModal("mProfile", true);
}

function pulsePlus() {
  const plus = $("plus");
  plus.classList.remove("pulse");
  void plus.offsetWidth;
  plus.classList.add("pulse");
}

function init(a) {
  app = a;
  rejoinPending = !!store.getItem("pr.session");
  pendingCode = ($("code").value || "").trim(); // vem do link ?sala=ABCD
  $("homeVer").textContent = "v" + PR_VERSION;
  renderProfile();
  const guard = (f) => (d) => { try { f(d); } catch (e) { console.error(e); } };
  const me = () => app.state.me;

  app.net.on("net:status", guard((s) => { online = s === "online"; if (online) maybeEnsure(); else renderConn(); }));
  app.net.on("net:rejoined", guard(() => { rejoinPending = false; }));
  app.net.on("net:rejoinFailed", guard(() => { rejoinPending = false; maybeEnsure(); }));
  app.net.on("round:results", guard((d) => {
    const r = (d.ranking || []).find((x) => x.id === me());
    if (r) award({ kind: "round", rank: r.rank, points: r.points, players: d.ranking.length, game: d.game, value: r.value });
  }));
  app.net.on("festival:final", guard((d) => award({ kind: "match", champion: (d.champions || []).includes(me()), players: (d.standings || []).length })));
  app.net.on("g:goal", guard((d) => { if (d.by && d.by === me()) award({ kind: "goal" }); }));
  app.net.on("g:finish", guard((d) => { if (d.id === me()) award({ kind: "finish" }); }));

  /* "Sair da partida" (menu ⚙). Anfitrião: todos voltam ao lobby, na mesma sala, para acertar a configuração.
     Convidado: sai sozinho da sala e a partida continua para os outros. Pede um segundo toque para confirmar. */
  const leaveBtn = $("setLeave");
  let armT = 0;
  const disarm = () => { clearTimeout(armT); armT = 0; leaveBtn.textContent = "Sair da partida"; };
  const hostAbort = () => { const r = app.state.room; return !!(r && r.canAbort && r.hostId === me()); };
  leaveBtn.onclick = async () => {
    if (!app.state.room) return;
    if (!armT) {
      leaveBtn.textContent = hostAbort() ? "Voltar todos ao lobby?" : "Sair mesmo?";
      armT = setTimeout(disarm, 3000);
      return;
    }
    const all = hostAbort();
    disarm();
    window.PRSettingsPanel.close();
    if (!all) return $("leave").onclick(); // mesma saída do "Sair da sala"
    const r = await app.net.call("match:abort", {});
    if (!r.ok) app.toast("Não deu para voltar ao lobby. Tente de novo.");
  };
  app.net.on("match:aborted", guard((d) => { if (d.by !== me()) app.toast("O anfitrião voltou todos ao lobby"); }));

  const hub = $("s-lobby");
  hub.addEventListener("click", (e) => {
    const o = e.target.closest("[data-open]");
    if (o) { app.play("click"); openModal(o.dataset.open); return; }
    if (e.target.closest("[data-close]") || e.target.classList.contains("hub-modal")) { app.play("click"); closeModals(); return; }
    if (e.target.closest("#leave")) closeModals();
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && openId) closeModals(); });
  addEventListener("resize", () => placePlus(count));

  $("profSave").onclick = async () => {
    const n = await setNick($("profNick").value);
    $("profNick").value = n;
    app.toast("Apelido: " + n);
    closeModals();
  };
  $("profNick").addEventListener("keydown", (e) => { if (e.key === "Enter") $("profSave").click(); });
  $("hubJoin").onclick = () => joinCode($("hubCode").value);
  $("hubCode").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
  $("hubCode").addEventListener("keydown", (e) => { if (e.key === "Enter") $("hubJoin").click(); });

  // sozinho: JOGAR não chama o servidor (ele exige 2+ jogadores); lembra de usar o "+"
  document.addEventListener("click", (e) => {
    if (!e.target.closest || !e.target.closest("#start")) return;
    const room = app.state.room;
    if (room && room.players.filter((p) => p.connected).length < 2) {
      e.stopPropagation();
      e.preventDefault();
      app.toast("Chame um amigo pelo +");
      pulsePlus();
    }
  }, true);
  $("plus").addEventListener("animationend", () => $("plus").classList.remove("pulse"));
}

window.PRHub = { init, enter, onRoom, localPlayers, joinCode, setNick };
})();
