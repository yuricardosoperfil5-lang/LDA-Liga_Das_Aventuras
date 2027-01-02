// LDA — Liga das Aventuras: servidor em arquivo único (gerado por 'npm run single'). Requer: npm install socket.io
"use strict";

// ===== GOOGLE SEARCH CONSOLE (LDA) =====
// Quando o Google te der a linha de verificacao, cole ENTRE AS ASPAS abaixo
// somente o codigo (a parte que fica dentro de content="...").
// Salve no GitHub e aguarde 2 minutos antes de clicar em "Verificar" no Google.
// Ate la, deixe exatamente como esta: o jogo funciona normalmente.
var GOOGLE_VERIFICATION = "qJ306roqbAiizVFeYRTgFI2T-E0Qz0RH7NLE8hwp-WA";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// ===== VERSÃO DOS ARQUIVOS (cache do celular) =====
// O ?v= de cada .js é o começo do SHA-1 do conteúdo: muda sozinho quando o arquivo muda, sem número de versão para editar.
// Fica antes de tudo porque os minijogos já usam isto quando o servidor liga.
var resumoDe = (buf) => require("crypto").createHash("sha1").update(buf).digest();
var versaoDe = (resumo) => resumo.toString("base64url").slice(0, 12);
var versoes = /* @__PURE__ */ new Map(); // caminho -> { marca: tamanho + data de modificação, v }
function versaoDoArquivo(file) {
  const fs = require("fs"), st = fs.statSync(file), marca = st.size + ":" + st.mtimeMs;
  let m = versoes.get(file);
  if (!m || m.marca !== marca) {
    m = { marca, v: versaoDe(resumoDe(fs.readFileSync(file))) };
    versoes.set(file, m);
  }
  return m.v;
}

// players.js
var require_players = __commonJS({
  "players.js"(exports2, module2) {
    "use strict";
    var crypto = require("crypto");
    // a lista de personagens mora em compartilhado/personagens.js
    var CHARACTERS = require(require("path").join(__dirname, "compartilhado", "personagens.js")).ids;
    var COLORS = ["#ff4d6d", "#4dabf7", "#ffd43b", "#51cf66"];
    function sanitizeNick(raw) {
      const s = String(raw == null ? "" : raw).replace(/[\u0000-\u001f<>&"'`]/g, "").replace(/\s+/g, " ").trim().slice(0, 14);
      return s || "Jogador";
    }
    function createPlayer({ socketId, nick, character, slot }) {
      return {
        id: crypto.randomBytes(4).toString("hex"),
        token: crypto.randomBytes(16).toString("hex"),
        socketId,
        nick: sanitizeNick(nick),
        character,
        slot,
        color: COLORS[slot],
        connected: true,
        disconnectedAt: 0,
        total: 0,
        epoch: 0,
        dirty: false,
        lastFix: 0,
        st: { x: 0, y: 0, z: 0, ry: 0, anim: "idle", t: 0 }
        // último estado validado
      };
    }
    var publicPlayer = (p, hostId) => ({
      id: p.id,
      nick: p.nick,
      character: p.character,
      color: p.color,
      slot: p.slot,
      connected: p.connected,
      total: p.total,
      host: p.id === hostId
    });
    function pickCharacter(taken, wanted) {
      return CHARACTERS.includes(wanted) && !taken.includes(wanted) ? wanted : CHARACTERS.find((c) => !taken.includes(c));
    }
    module2.exports = { CHARACTERS, COLORS, sanitizeNick, createPlayer, publicPlayer, pickCharacter };
  }
});

// minigames.js — junta os arquivos da pasta minijogos/ (cada um se registra sozinho)
var require_minigames = __commonJS({
  "minigames.js"(exports2, module2) {
    "use strict";
    var path = require("path");
    var fs = require("fs");
    var TIME_SCALE = Number(process.env.PR_TIME_SCALE) || 1;
    var MINIGAMES = {};
    var r1 = (v) => Math.round(v * 10) / 10;
    function mulberry32(a) {
      return function() {
        a |= 0;
        a = a + 1831565813 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    var rankDesc = (list, key) => list.map((a) => ({ id: a.id, value: a[key], rank: 1 + list.filter((o) => o[key] > a[key]).length })).sort((a, b) => a.rank - b.rank);
    var register = (def) => {
      MINIGAMES[def.id] = { ...MINIGAMES[def.id], implemented: true, ...def, durationMs: Math.round((def.durationMs || 6e4) * TIME_SCALE) };
    };
    var publicList = () => Object.values(MINIGAMES).filter((g) => g.implemented).map(({ id, name, desc, implemented, durationMs, arquivo, visual, opcoes }) => ({ id, name, desc, implemented, durationMs, arquivo, visual, opcoes }));
    // Para criar um minijogo novo basta colocar o arquivo na pasta minijogos/: não precisa mexer aqui.
    var PASTA = path.join(__dirname, "minijogos");
    fs.readdirSync(PASTA)
      .filter((f) => f.endsWith(".js"))
      .map((f) => {
        try {
          return { arquivo: "minijogos/" + f, versao: versaoDoArquivo(path.join(PASTA, f)), jogo: require(path.join(PASTA, f)) };
        } catch (e) {
          console.error("minijogos/" + f + " tem um erro e ficou de fora:", e);
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => (a.jogo.ordem || 999) - (b.jogo.ordem || 999) || a.arquivo.localeCompare(b.arquivo))
      .forEach(({ arquivo, versao, jogo }) => {
        try {
          // o celular recebe o endereço já com ?v=, então baixa de novo só quando o minijogo muda
          jogo.servidor({ register: (def) => register({ ...def, arquivo: arquivo + "?v=" + versao }), r1, mulberry32, rankDesc, TIME_SCALE });
        } catch (e) {
          console.error(arquivo + " tem um erro e ficou de fora:", e);
        }
      });
    module2.exports = { MINIGAMES, register, publicList };
  }
});

// matchmaking.js
var require_matchmaking = __commonJS({
  "matchmaking.js"(exports2, module2) {
    "use strict";
    var { MINIGAMES } = require_minigames();
    var DEFAULT_ROUNDS = 4;
    var POINTS = [10, 7, 4, 2];
    var readyIds = () => Object.values(MINIGAMES).filter((g) => g.implemented).map((g) => g.id);
    // Sorteia entre os minijogos escolhidos: prioriza os menos jogados na partida e evita repetir o anterior.
    function pickMinigame(pool, history) {
      const ready = Object.values(MINIGAMES).filter((g) => g.implemented);
      const list = Array.isArray(pool) ? pool : [pool];
      let src = ready.filter((g) => list.includes(g.id));
      if (!src.length) src = ready;
      const count = (id) => history.filter((h) => h === id).length, prev = history[history.length - 1];
      const min = Math.min(...src.map((g) => count(g.id)));
      let cand = src.filter((g) => count(g.id) === min && g.id !== prev);
      if (!cand.length) cand = src.filter((g) => g.id !== prev);
      if (!cand.length) cand = src;
      return cand[Math.floor(Math.random() * cand.length)];
    }
    // um minijogo pode definir os próprios pontos (ex.: times desiguais no esconde-esconde)
    var awardPoints = (ranking) => ranking.map((r) => ({ ...r, points: r.points !== void 0 ? r.points : POINTS[r.rank - 1] || 1 }));
    var standings = (players) => [...players].sort((a, b) => b.total - a.total || a.nick.localeCompare(b.nick)).map((p, i) => ({ id: p.id, nick: p.nick, character: p.character, color: p.color, total: p.total, pos: i + 1 }));
    var champions = (players) => {
      const max = Math.max(...players.map((p) => p.total));
      return players.filter((p) => p.total === max).map((p) => p.id);
    };
    module2.exports = { DEFAULT_ROUNDS, POINTS, readyIds, pickMinigame, awardPoints, standings, champions };
  }
});

// rooms.js
var require_rooms = __commonJS({
  "rooms.js"(exports2, module2) {
    "use strict";
    var P = require_players();
    var M = require_matchmaking();
    var { MINIGAMES, publicList } = require_minigames();
    var MAX_PLAYERS = 4;
    var COUNTDOWN_MS = 3500;
    var RESULTS_MS = 7e3; // placar parcial entre minijogos (avança sozinho)
    var FINAL_MS = 5e3; // placar da última rodada antes da tela final
    var GRACE_MS = 6e4;
    var EMPTY_TTL_MS = 3e5;
    var SNAP_HZ = 15;
    var PREPARO_MS = 25e3; // espera máxima para os aparelhos baixarem o minijogo
    // campos extras que cada minijogo coloca no estado da sala (ex.: minutos da cozinha)
    var ajustesDosMinijogos = (room) => Object.assign({}, ...Object.values(MINIGAMES).map((g) => g.estado ? g.estado(room) : {}));
    var LIM = { h: 16, up: 22, down: 45 };
    var BURST = 1.5; // segundos de movimento que o jogador pode "acumular" (tolerância a rajadas de pacotes atrasados)
    var ANIMS = /* @__PURE__ */ new Set(["idle", "walk", "run", "jump", "fall", "land", "win", "lose", "interact", "hit", "spawn"]);
    var ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    var rooms = /* @__PURE__ */ new Map();
    var err = (error) => ({ ok: false, error });
    var num = (v, lim) => typeof v === "number" && Math.abs(v) <= lim ? v : null;
    var Room = class {
      constructor(io2, code) {
        this.io = io2;
        this.code = code;
        this.players = [];
        this.hostId = null;
        this.phase = "lobby";
        this.round = 0;
        this.totalRounds = M.DEFAULT_ROUNDS;
        this.history = [];
        this.pick = M.readyIds(); // minijogos escolhidos pelo anfitrião (sorteados a cada rodada)
        this.game = null;
        this.def = null;
        this.nextDef = null;
        this.preparando = null;
        this.nextAt = 0;
        this.blueprint = null;
        this.startAt = 0;
        this.startedAt = 0;
        this.endsAt = 0;
        this.results = null;
        this.final = null;
        this.emptySince = Date.now();
        this.timers = [];
        this.tickTimer = null;
        this.snapTimer = setInterval(() => this.snap(), 1e3 / SNAP_HZ);
      }
      emit(ev, d) {
        this.io.to(this.code).emit(ev, d);
      }
      emitTo(p, ev, d) {
        this.io.to(p.socketId).emit(ev, d);
      }
      find(id) {
        return this.players.find((p) => p.id === id);
      }
      live() {
        return this.players.filter((p) => p.connected);
      }
      later(fn, ms) {
        const t = setTimeout(() => {
          this.timers = this.timers.filter((x) => x !== t);
          fn();
        }, ms);
        this.timers.push(t);
      }
      state() {
        return {
          code: this.code,
          phase: this.phase,
          hostId: this.hostId,
          canAbort: true,
          round: this.round,
          totalRounds: this.totalRounds,
          pick: this.pick,
          ...ajustesDosMinijogos(this),
          players: this.players.map((p) => P.publicPlayer(p, this.hostId)),
          minigames: publicList(),
          standings: M.standings(this.players)
        };
      }
      push() {
        this.emit("room:state", this.state());
      }
      // Estado completo para quem reconecta no meio da partida.
      sync() {
        return {
          phase: this.phase,
          round: this.round,
          totalRounds: this.totalRounds,
          game: this.def && { id: this.def.id, name: this.def.name, desc: this.def.desc, durationMs: this.def.durationMs, arquivo: this.def.arquivo },
          blueprint: this.blueprint,
          startAt: this.startAt,
          startedAt: this.startedAt,
          endsAt: this.endsAt,
          serverNow: Date.now(),
          snapshot: this.phase === "playing" && this.game ? this.game.snapshot() : null,
          results: this.phase === "results" ? this.results : null,
          final: this.phase === "final" ? this.final : null,
          positions: this.players.map((p) => ({ id: p.id, ...p.st }))
        };
      }
      attach(socket, p) {
        p.socketId = socket.id;
        p.connected = true;
        p.disconnectedAt = 0;
        socket.join(this.code);
        socket.data.code = this.code;
        socket.data.pid = p.id;
      }
      add(socket, nick, character) {
        if (this.phase !== "lobby") return err("in_progress");
        if (this.players.length >= MAX_PLAYERS) return err("room_full");
        const slot = [0, 1, 2, 3].find((s) => !this.players.some((p2) => p2.slot === s));
        const ch = P.pickCharacter(this.players.map((p2) => p2.character), character);
        const p = P.createPlayer({ socketId: socket.id, nick, character: ch, slot });
        this.players.push(p);
        if (!this.hostId) this.hostId = p.id;
        this.attach(socket, p);
        this.push();
        return { ok: true, code: this.code, token: p.token, me: p.id, epoch: 0, state: this.state() };
      }
      rejoin(socket, token) {
        const p = this.players.find((x) => x.token === token);
        if (!p) return err("invalid_token");
        this.attach(socket, p);
        this.push();
        return { ok: true, code: this.code, token: p.token, me: p.id, epoch: p.epoch, state: this.state(), sync: this.sync() };
      }
      drop(socket) {
        const p = this.find(socket.data.pid);
        if (!p || p.socketId !== socket.id) return;
        p.connected = false;
        p.disconnectedAt = Date.now();
        if (!this.live().length) this.emptySince = Date.now();
        if (this.hostId === p.id) this.rehost();
        this.push();
        this.naoEsperar(p.id);
      }
      rehost() {
        const h = this.live()[0];
        if (h) this.hostId = h.id;
      }
      remove(p) {
        this.players = this.players.filter((x) => x !== p);
        if (this.hostId === p.id) {
          this.hostId = null;
          this.rehost();
          if (!this.hostId && this.players[0]) this.hostId = this.players[0].id;
        }
        if (!this.players.length) return this.destroy();
        this.push();
        this.naoEsperar(p.id);
      }
      destroy() {
        clearInterval(this.snapTimer);
        clearInterval(this.tickTimer);
        this.timers.forEach(clearTimeout);
        rooms.delete(this.code);
      }
      // ----- lobby -----
      setCharacter(p, ch) {
        if (this.phase !== "lobby" || this.preparando) return err("not_allowed");
        if (!P.CHARACTERS.includes(ch) || this.players.some((x) => x !== p && x.character === ch)) return err("taken");
        p.character = ch;
        this.push();
        return { ok: true };
      }
      // Troca de apelido pelo perfil do hub (só no lobby, igual ao personagem).
      setNick(p, nick) {
        if (this.phase !== "lobby" || this.preparando) return err("not_allowed");
        p.nick = P.sanitizeNick(nick);
        this.push();
        return { ok: true, nick: p.nick };
      }
      setup(p, d) {
        if (p.id !== this.hostId || this.phase !== "lobby" || this.preparando) return err("not_allowed");
        const ready = M.readyIds();
        if (Array.isArray(d.games)) {
          const games = ready.filter((id) => d.games.includes(id));
          if (!games.length) return err("need_game");
          this.pick = games;
        } else if (d.game !== void 0) {
          this.pick = ready.includes(d.game) ? [d.game] : ready; // compatibilidade: "random" = todos
        }
        if (Number.isInteger(d.rounds)) this.totalRounds = Math.min(8, Math.max(1, d.rounds));
        Object.values(MINIGAMES).forEach((g) => g.ajustar && g.ajustar(this, d));
        this.push();
        return { ok: true };
      }
      // ----- fluxo da partida: countdown -> playing -> results -> lobby | final -----
      start(p) {
        if (p.id !== this.hostId || this.phase !== "lobby" || this.preparando) return err("not_allowed");
        if (this.live().length < (process.env.ALLOW_SOLO ? 1 : 2)) return err("need_players");
        // nova partida: a quantidade de rodadas fica travada até o fim e o placar começa do zero
        this.players.forEach((x) => {
          x.total = 0;
        });
        this.round = 0;
        this.history = [];
        this.final = null;
        const def = M.pickMinigame(this.pick, this.history);
        this.preparar(def, () => this.beginRound(def));
        return { ok: true };
      }
      // ----- antes de cada rodada: espera os aparelhos baixarem o arquivo do minijogo -----
      preparar(def, comecar) {
        const prep = this.preparando = { id: def.id, faltam: new Set(this.live().map((p) => p.id)) };
        prep.comecar = () => {
          if (this.preparando !== prep) return;
          this.preparando = null;
          clearTimeout(prep.prazo);
          this.timers = this.timers.filter((t) => t !== prep.prazo);
          comecar();
        };
        prep.prazo = setTimeout(prep.comecar, PREPARO_MS);
        this.timers.push(prep.prazo);
        this.emit("round:preparar", { game: { id: def.id, arquivo: def.arquivo } });
      }
      // alguém já baixou, caiu ou saiu
      naoEsperar(pid) {
        const prep = this.preparando;
        if (prep && prep.faltam.delete(pid) && !prep.faltam.size) prep.comecar();
      }
      pronto(p, d) {
        if (this.preparando && d.id === this.preparando.id) this.naoEsperar(p.id);
      }
      beginRound(def) {
        if (def.durationFor) def = { ...def, durationMs: def.durationFor(this) };
        clearInterval(this.tickTimer);
        const now = Date.now();
        this.nextDef = null;
        this.nextAt = 0;
        const roster = this.players.map((x) => ({ id: x.id, slot: x.slot }));
        this.def = def;
        this.round++;
        this.history.push(def.id);
        this.results = null;
        this.game = def.create({
          roster,
          durationMs: def.durationMs,
          options: def.opcoesDaRodada ? def.opcoesDaRodada(this) : {},
          memo: this.memo || (this.memo = {}), // lembrança da sala entre rodadas (ex.: quem já foi caçador)
          seed: Math.random() * 2 ** 31 | 0,
          get: (id) => this.find(id),
          emit: (e, d) => this.emit(e, d),
          emitV: (e, d) => this.io.to(this.code).volatile.emit(e, d),
          emitTo: (q, e, d) => this.emitTo(q, e, d),
          teleport: (q, pos) => {
            q.epoch++;
            Object.assign(q.st, pos, { t: Date.now() });
            q.dirty = true;
            this.emitTo(q, "g:respawn", { ...pos, e: q.epoch });
          }
        });
        this.blueprint = this.game.blueprint;
        this.blueprint.arquivo = def.arquivo; // o celular usa para saber qual arquivo desenha a partida
        this.players.forEach((x) => {
          x.st = { ...x.st, ...this.blueprint.spawns[x.slot], ry: 0, anim: "idle", t: now };
          x.dirty = true;
        });
        this.phase = "countdown";
        this.startAt = now + COUNTDOWN_MS;
        this.endsAt = 0;
        const epochs = {};
        this.players.forEach((x) => {
          epochs[x.id] = x.epoch;
        });
        this.push();
        this.emit("round:countdown", {
          round: this.round,
          totalRounds: this.totalRounds,
          game: { id: def.id, name: def.name, desc: def.desc, durationMs: def.durationMs, arquivo: def.arquivo },
          blueprint: this.blueprint,
          startAt: this.startAt,
          serverNow: now,
          epochs
          // epoch atual de cada jogador: evita que o cliente envie posições com epoch antigo a partir da 2ª rodada
        });
        this.later(() => this.go(), COUNTDOWN_MS);
      }
      go() {
        if (this.phase !== "countdown") return;
        this.phase = "playing";
        this.startedAt = Date.now();
        this.endsAt = this.startedAt + this.def.durationMs;
        this.game.start(this.startedAt);
        this.emit("round:go", { startedAt: this.startedAt, endsAt: this.endsAt, serverNow: this.startedAt });
        this.tickTimer = setInterval(() => this.tick(), this.def.tickMs || 100);
      }
      tick() {
        const now = Date.now();
        this.game.tick(now);
        if (now >= this.endsAt || this.game.done()) this.finish();
      }
      finish() {
        if (this.phase !== "playing") return;
        clearInterval(this.tickTimer);
        this.phase = "results";
        const ranking = M.awardPoints(this.game.ranking()).filter((r) => this.find(r.id));
        ranking.forEach((r) => {
          const q = this.find(r.id);
          if (q) q.total += r.points;
        });
        const last = this.round >= this.totalRounds, now = Date.now();
        const next = last ? null : M.pickMinigame(this.pick, this.history);
        this.nextDef = next;
        this.nextAt = now + (last ? FINAL_MS : RESULTS_MS);
        this.results = {
          round: this.round,
          totalRounds: this.totalRounds,
          game: this.def.id,
          arquivo: this.def.arquivo,
          last,
          next: next && { id: next.id, name: next.name, desc: next.desc, arquivo: next.arquivo, visual: next.visual },
          nextAt: this.nextAt,
          serverNow: now,
          extra: this.game.extra ? this.game.extra() : null,
          ranking: ranking.map((r) => {
            const q = this.find(r.id);
            return { ...r, nick: q ? q.nick : "?", total: q ? q.total : 0 };
          }),
          standings: M.standings(this.players)
        };
        this.emit("round:results", this.results);
        this.push();
        this.later(() => last ? this.conclude() : this.advance(), this.nextAt - now);
      }
      // Avança automaticamente para o próximo minijogo, mantendo a pontuação acumulada.
      advance() {
        if (this.phase !== "results" || this.preparando) return;
        if (!this.live().length) return this.conclude();
        const def = this.nextDef || M.pickMinigame(this.pick, this.history);
        this.preparar(def, () => this.phase === "results" && this.beginRound(def));
      }
      conclude() {
        if (this.phase !== "results") return;
        this.phase = "final";
        this.game = null;
        this.nextDef = null;
        this.final = { standings: M.standings(this.players), champions: M.champions(this.players) };
        this.emit("festival:final", this.final);
        this.push();
      }
      toLobby() {
        this.phase = "lobby";
        this.game = null;
        this.def = null;
        this.preparando = null;
        this.blueprint = null;
        this.results = null;
        this.push();
      }
      // "Sair da partida" do anfitrião: encerra a partida e leva todos ao lobby (mesma sala, placar zerado).
      abort(p) {
        if (p.id !== this.hostId || !["countdown", "playing", "results"].includes(this.phase)) return err("not_allowed");
        clearInterval(this.tickTimer);
        this.timers.forEach(clearTimeout);
        this.timers = [];
        this.players.forEach((x) => {
          x.total = 0;
        });
        this.round = 0;
        this.history = [];
        this.nextDef = null;
        this.emit("match:aborted", { by: p.id });
        this.toLobby();
        return { ok: true };
      }
      restart(p) {
        if (p.id !== this.hostId || this.phase !== "final") return err("not_allowed");
        this.players.forEach((x) => {
          x.total = 0;
        });
        this.round = 0;
        this.history = [];
        this.final = null;
        this.toLobby();
        return { ok: true };
      }
      // ----- tempo real -----
      onState(p, m) {
        if (!m || this.phase !== "lobby" && this.phase !== "playing" || (m.e | 0) !== p.epoch) return;
        const now = Date.now(), s = p.st;
        if (now - s.t < 30) return;
        const x = num(m.x, 500), y = num(m.y, 200), z = num(m.z, 500), ry = num(m.ry, 10);
        if (x === null || y === null || z === null || ry === null) return;
        // Orçamento de movimento (balde de fichas): o jogador "ganha" LIM*tempo de deslocamento, acumulável por até BURST s.
        // Antes o limite era medido só contra o horário de chegada do último estado aceito: com jitter de rede os pacotes atrasados
        // chegam em rajada, os do meio eram descartados (<30 ms) e o seguinte parecia um teletransporte => falso "p:correct", que
        // devolvia o jogador ao ar com velocidade zero no meio da queda. Assim a rajada passa e a velocidade média continua limitada.
        const el = Math.min(BURST, (now - (p.bt || now)) / 1e3);
        p.bt = now;
        p.bh = Math.min(LIM.h * BURST, (p.bh === void 0 ? LIM.h * BURST : p.bh) + LIM.h * el);
        p.bu = Math.min(LIM.up * BURST, (p.bu === void 0 ? LIM.up * BURST : p.bu) + LIM.up * el);
        p.bd = Math.min(LIM.down * BURST, (p.bd === void 0 ? LIM.down * BURST : p.bd) + LIM.down * el);
        const dh = Math.hypot(x - s.x, z - s.z), dy = y - s.y;
        const ok = dh <= p.bh + 0.6 && dy <= p.bu + 0.6 && -dy <= p.bd + 0.6;
        if (ok) {
          p.bh = Math.max(0, p.bh - dh);
          if (dy > 0) p.bu = Math.max(0, p.bu - dy);
          else p.bd = Math.max(0, p.bd + dy);
        }
        if (!ok) {
          if (now - p.lastFix > 250) {
            p.lastFix = now;
            p.epoch++;
            this.emitTo(p, "p:correct", { x: s.x, y: s.y, z: s.z, e: p.epoch });
          }
          return;
        }
        p.st = { x, y, z, ry, anim: ANIMS.has(m.anim) ? m.anim : s.anim, t: now };
        p.dirty = true;
        if (this.phase === "playing") this.game.onState(p, p.st, now);
      }
      onAction(p, m) {
        if ((this.phase === "playing" || this.phase === "countdown" && this.game && this.game.early) && this.game && m && typeof m.type === "string") this.game.onAction(p, m.type.slice(0, 16), m.data || {});
      }
      snap() {
        const arr = [];
        for (const p of this.players) if (p.dirty) {
          p.dirty = false;
          const s = p.st;
          arr.push([p.id, +s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), +s.ry.toFixed(2), s.anim]);
        }
        if (arr.length) this.io.to(this.code).volatile.emit("snap", { t: Date.now(), p: arr });
      }
    };
    var clean = (c) => String(c || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    function newCode() {
      for (; ; ) {
        let c = "";
        for (let i = 0; i < 4; i++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
        if (!rooms.has(c)) return c;
      }
    }
    function ctx(socket) {
      const room = rooms.get(socket.data.code), p = room && room.find(socket.data.pid);
      return room && p ? { room, p } : null;
    }
    function create(io2, socket, d) {
      if (socket.data.code) return err("already_in_room");
      const room = new Room(io2, newCode());
      rooms.set(room.code, room);
      const r = room.add(socket, d.nick, d.character);
      if (!r.ok) room.destroy();
      return r;
    }
    function join(io2, socket, d) {
      if (socket.data.code) return err("already_in_room");
      const room = rooms.get(clean(d.code));
      return room ? room.add(socket, d.nick, d.character) : err("room_not_found");
    }
    function rejoin(io2, socket, d) {
      if (socket.data.code) return err("already_in_room");
      const room = rooms.get(clean(d.code));
      return room ? room.rejoin(socket, String(d.token || "")) : err("room_not_found");
    }
    function leave(socket) {
      const c = ctx(socket);
      if (!c) return;
      socket.leave(c.room.code);
      socket.data.code = socket.data.pid = null;
      c.room.remove(c.p);
    }
    function drop(socket) {
      const c = ctx(socket);
      if (c) c.room.drop(socket);
    }
    setInterval(() => {
      const now = Date.now();
      for (const room of [...rooms.values()]) {
        room.players.filter((p) => !p.connected && now - p.disconnectedAt > GRACE_MS).forEach((p) => room.remove(p));
        if (rooms.has(room.code) && !room.live().length && now - room.emptySince > EMPTY_TTL_MS) room.destroy();
      }
    }, 5e3).unref();
    module2.exports = { create, join, rejoin, leave, drop, ctx, count: () => rooms.size };
  }
});

// server.js
var http = require("http");
var fs = require("fs");
    var path = require("path");
var zlib = require("zlib");
var { Server } = require("socket.io");
var Rooms = require_rooms();
var PORT = process.env.PORT || 3e3;
var ORIGIN = process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(",").map((s) => s.trim()) : "*";
var CLIENT_DIR = path.resolve(process.env.CLIENT_DIR || path.join(__dirname, "..", "client"));
var SERVE = fs.existsSync(path.join(CLIENT_DIR, "index.html"));
var MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".txt": "text/plain; charset=utf-8" };
var TEXT = /* @__PURE__ */ new Set([".html", ".js", ".css", ".json", ".webmanifest", ".svg", ".gltf", ".txt"]);
var gzCache = /* @__PURE__ */ new Map();
// No HTML servido, troca cada <script src="x.js"> local e relativo por src="x.js?v=...". O arquivo no disco não muda.
// Comentários e o conteúdo de scripts inline passam sem alteração; endereço externo ou arquivo que não existe também.
function versionarScripts(html, pasta) {
  return html.replace(/<!--[\s\S]*?-->|(<script\b[^>]*>)([\s\S]*?<\/script\s*>)/gi, (trecho, abre, resto) => {
    if (!abre) return trecho;
    return abre.replace(/(\ssrc=")([^"?#]+\.js)(?=")/i, (igual, antes, src) => {
      if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(src)) return igual;
      try {
        const alvo = path.join(pasta, decodeURIComponent(src));
        return alvo.startsWith(CLIENT_DIR + path.sep) ? antes + src + "?v=" + versaoDoArquivo(alvo) : igual;
      } catch (e) {
        return igual;
      }
    }) + resto;
  });
}
function serveStatic(req, res) {
  let p;
  try {
    p = decodeURIComponent(req.url.split("?")[0]);
  } catch (e) {
    res.writeHead(400);
    return res.end();
  }
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(CLIENT_DIR, path.normalize(p));
  if (!file.startsWith(CLIENT_DIR + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("N\xE3o encontrado");
    }
    const ext = path.extname(file).toLowerCase(), h = { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "public, max-age=3600" };
    // ===== SEO: linha de verificacao do Google (inserida no HTML servido) =====
    if (ext === ".html" && GOOGLE_VERIFICATION && GOOGLE_VERIFICATION !== "COLE_AQUI") {
      const hi = buf.indexOf(Buffer.from("<head>"));
      if (hi >= 0) {
        buf = Buffer.concat([buf.slice(0, hi + 6), Buffer.from('\n<meta name="google-site-verification" content="' + GOOGLE_VERIFICATION + '">\n'), buf.slice(hi + 6)]);
      }
    }
    if (ext === ".html") buf = Buffer.from(versionarScripts(buf.toString("utf8"), path.dirname(file)));
    // resumo do que vai mesmo ser enviado (no HTML, já com os ?v=)
    const resumo = TEXT.has(ext) ? resumoDe(buf) : null;
    // ===== CACHE =====
    // A Hyze/Cloudflare troca "no-cache" dos .js por 4 horas sem perguntar; "no-store" e "immutable" ela respeita.
    if (ext === ".js") {
      const q = req.url.indexOf("?"), pedida = q < 0 ? null : new URLSearchParams(req.url.slice(q + 1)).get("v");
      // Só guarda por 1 ano se o ?v= for o deste conteúdo. Durante uma publicação, um ?v= novo pode
      // chegar a um arquivo ainda velho (ou o contrário), e isso não pode ficar preso no celular.
      h["Cache-Control"] = pedida === versaoDe(resumo) ? "public, max-age=31536000, immutable" : "no-store";
    } else if (ext === ".html") h["Cache-Control"] = "no-cache";
    // resposta 304 = "continua igual", sem baixar de novo
    if (ext === ".js" || ext === ".html") {
      h["ETag"] = '"' + resumo.toString("base64") + '"';
      if (String(req.headers["if-none-match"] || "").includes(h["ETag"])) {
        res.writeHead(304, h);
        return res.end();
      }
    }
    if (TEXT.has(ext) && buf.length > 1024 && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      const k = file + ":" + versaoDe(resumo);
      if (!gzCache.has(k)) gzCache.set(k, zlib.gzipSync(buf));
      buf = gzCache.get(k);
      h["Content-Encoding"] = "gzip";
    }
    res.writeHead(200, h);
    res.end(buf);
  });
}
var httpServer = http.createServer((req, res) => {
  if (SERVE && !req.url.startsWith("/health")) return serveStatic(req, res);
  res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify({ name: "lda", ok: true, rooms: Rooms.count(), client: SERVE }));
});
var io = new Server(httpServer, { cors: { origin: ORIGIN }, pingInterval: 1e4, pingTimeout: 8e3, maxHttpBufferSize: 1e4 });
var reply = (ack, r) => {
  if (typeof ack === "function") ack(r);
};
var guard = (fn) => (d, ack) => {
  try {
    fn(d && typeof d === "object" ? d : {}, ack);
  } catch (e) {
    console.error(e);
    reply(ack, { ok: false, error: "server_error" });
  }
};
io.on("connection", (socket) => {
  const flood = () => {
    const n = Date.now();
    socket.data.hits = (socket.data.hits || []).filter((t) => n - t < 1e4);
    socket.data.hits.push(n);
    return socket.data.hits.length > 8;
  };
  const entry = (name, fn) => socket.on(name, guard((d, ack) => reply(ack, flood() ? { ok: false, error: "too_many" } : fn(io, socket, d))));
  const act = (name, fn) => socket.on(name, guard((d, ack) => {
    const c = Rooms.ctx(socket);
    reply(ack, c ? fn(c.room, c.p, d) : { ok: false, error: "no_room" });
  }));
  socket.on("time:sync", (_, ack) => reply(ack, Date.now()));
  entry("room:create", Rooms.create);
  entry("room:join", Rooms.join);
  entry("room:rejoin", Rooms.rejoin);
  socket.on("room:leave", guard((d, ack) => {
    Rooms.leave(socket);
    reply(ack, { ok: true });
  }));
  act("player:character", (room, p, d) => room.setCharacter(p, d.character));
  act("player:nick", (room, p, d) => room.setNick(p, d.nick));
  act("lobby:setup", (room, p, d) => room.setup(p, d));
  act("round:start", (room, p) => room.start(p));
  act("festival:restart", (room, p) => room.restart(p));
  act("match:abort", (room, p) => room.abort(p));
  socket.on("p:state", guard((d) => {
    const c = Rooms.ctx(socket);
    if (c) c.room.onState(c.p, d);
  }));
  socket.on("round:pronto", guard((d) => {
    const c = Rooms.ctx(socket);
    if (c) c.room.pronto(c.p, d);
  }));
  socket.on("g:action", guard((d) => {
    const c = Rooms.ctx(socket);
    if (c) c.room.onAction(c.p, d);
  }));
  socket.on("disconnect", () => Rooms.drop(socket));
});
process.on("uncaughtException", (e) => console.error("uncaught:", e));
httpServer.listen(PORT, () => console.log(`LDA — Liga das Aventuras: servidor na porta ${PORT} (origem: ${ORIGIN}; cliente: ${SERVE ? CLIENT_DIR : "n\xE3o servido"})`));
