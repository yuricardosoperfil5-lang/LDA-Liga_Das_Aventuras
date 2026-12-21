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

// players.js
var require_players = __commonJS({
  "players.js"(exports2, module2) {
    "use strict";
    var crypto = require("crypto");
    var CHARACTERS = ["Barbarian", "Knight", "Mage", "Ranger", "Rogue", "Rogue_Hooded"];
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

// minigames.js
var require_minigames = __commonJS({
  "minigames.js"(exports2, module2) {
    "use strict";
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
    // Cat\xE1logo: somente minijogos implementados (os "em breve" foram removidos).
    [
      ["corrida", "Corrida nas Alturas", "Pule pelas plataformas at\xE9 o topo. Cair leva ao \xFAltimo checkpoint."],
      ["obstaculos", "Corrida de Obst\xE1culos", "Desvie de barras girat\xF3rias, muros e p\xEAndulos at\xE9 a chegada. Quem \xE9 atingido pode cair!"],
      ["cristais", "Ca\xE7a aos Cristais", "Colete mais cristais que todo mundo antes do tempo acabar."],
      ["bola", "Bola Gigante", "Dois times, uma bola gigante. Bata na bola e fa\xE7a mais gols que o outro time."]
    ].forEach(([id, name, desc]) => {
      MINIGAMES[id] = { id, name, desc, implemented: false, durationMs: 6e4 };
    });
    var register = (def) => {
      MINIGAMES[def.id] = { ...MINIGAMES[def.id], implemented: true, ...def, durationMs: Math.round((def.durationMs || 6e4) * TIME_SCALE) };
    };
    var publicList = () => Object.values(MINIGAMES).filter((g) => g.implemented).map(({ id, name, desc, implemented, durationMs }) => ({ id, name, desc, implemented, durationMs }));
    register({
      id: "corrida",
      durationMs: 9e4,
      create({ roster, seed, get, emit, teleport }) {
        const rnd = mulberry32(seed), N = 36, STEP = 3.6, CP_EVERY = 9;
        const plats = Array.from({ length: N }, (_, i) => ({
          x: r1(Math.sin(i * 0.55) * 4 + (rnd() - 0.5) * 1.6),
          y: r1(i * 0.45),
          z: r1(i * STEP),
          r: i === 0 || i === N - 1 ? 3 : 1.7
        }));
        const cps = [];
        for (let i = 0; i < N; i += CP_EVERY) cps.push(i);
        if (cps[cps.length - 1] !== N - 1) cps.push(N - 1);
        // Ponto de respawn: os 4 slots ficam lado a lado, mas o espaçamento encolhe em plataformas pequenas (r=1,7) para
        // nunca nascer fora da borda (antes: slots 0 e 3 em ±1,8 de uma plataforma de r=1,7 => caíam sem parar).
        const spot = (i, slot) => { const k = Math.min(1.2, (plats[i].r - 0.7) / 1.5); return { x: r1(plats[i].x + (slot - 1.5) * k), y: r1(plats[i].y + 1), z: plats[i].z }; };
        const center = (i) => ({ x: plats[i].x, y: r1(plats[i].y + 1), z: plats[i].z });
        const prog = {};
        roster.forEach((r) => {
          prog[r.id] = { cp: 0, t: null, falls: 0 };
        });
        let t0 = 0;
        return {
          blueprint: { type: "race", platforms: plats, checkpoints: cps, killDepth: 8, spawns: [0, 1, 2, 3].map((s) => spot(0, s)) },
          start(now) {
            t0 = now;
          },
          onState(p, st, now) {
            const pr = prog[p.id];
            if (!pr || pr.t !== null) return;
            const nx = cps[pr.cp + 1];
            if (nx !== void 0) {
              const pl = plats[nx];
              if (Math.hypot(st.x - pl.x, st.z - pl.z) <= pl.r + 0.8 && st.y >= pl.y - 1 && st.y <= pl.y + 3) {
                pr.cp++;
                emit("g:cp", { id: p.id, cp: pr.cp });
                if (pr.cp === cps.length - 1) {
                  pr.t = now - t0;
                  emit("g:finish", { id: p.id, t: pr.t });
                  return;
                }
              }
            }
            if (st.y < plats[cps[pr.cp]].y - 8) {
              pr.falls++;
              // Rede de segurança: se caiu de novo logo após o respawn (o ponto não "pegou"), usa o centro da plataforma, que é sempre chão.
              const again = now - (pr.tp || 0) < 5000;
              pr.tp = now;
              teleport(p, again ? center(cps[pr.cp]) : spot(cps[pr.cp], p.slot));
              emit("g:fall", { id: p.id, falls: pr.falls });
            }
          },
          onAction() {
          },
          tick() {
          },
          done() {
            return roster.every((r) => prog[r.id].t !== null || !(get(r.id) && get(r.id).connected));
          },
          ranking() {
            const list = roster.map((r) => ({ id: r.id, ...prog[r.id], z: get(r.id) ? get(r.id).st.z : 0 }));
            list.sort((a, b) => a.t !== null && b.t !== null ? a.t - b.t : a.t !== null ? -1 : b.t !== null ? 1 : b.cp - a.cp || b.z - a.z);
            return list.map((a, i) => ({ id: a.id, rank: i + 1, value: a.t, detail: { cp: a.cp, falls: a.falls } }));
          },
          snapshot() {
            return { progress: prog };
          }
        };
      }
    });
    register({
      id: "obstaculos",
      durationMs: 1e5,
      create({ roster, seed, get, emit, teleport }) {
        const rnd = mulberry32(seed), N = 40, CP_EVERY = 10, GAP = 0.9;
        const cps = [];
        for (let i = 0; i < N; i += CP_EVERY) cps.push(i);
        if (cps[cps.length - 1] !== N - 1) cps.push(N - 1);
        const isCp = new Set(cps);
        // checkpoints = plataformas grandes e seguras; as demais alternam: grande (obstaculo), pendulo, simples
        const radius = (i) => isCp.has(i) ? 3 : [1.6, 2.8, 1.8, 1.7][i % 4];
        const plats = [];
        let z = 0;
        for (let i = 0; i < N; i++) {
          const r = radius(i);
          if (i > 0) z += plats[i - 1].r * 1.155 + r * 1.155 + GAP;
          plats.push({ x: r1(i === 0 || i === N - 1 ? 0 : Math.sin(i * 0.5) * 3 + (rnd() - 0.5) * 1.2), y: r1(i * 0.3), z: r1(z), r });
        }
        // Ponto de respawn: os 4 slots ficam lado a lado, mas o espaçamento encolhe em plataformas pequenas (r=1,7) para
        // nunca nascer fora da borda (antes: slots 0 e 3 em ±1,8 de uma plataforma de r=1,7 => caíam sem parar).
        const spot = (i, slot) => { const k = Math.min(1.2, (plats[i].r - 0.7) / 1.5); return { x: r1(plats[i].x + (slot - 1.5) * k), y: r1(plats[i].y + 1), z: plats[i].z }; };
        const center = (i) => ({ x: plats[i].x, y: r1(plats[i].y + 1), z: plats[i].z });
        const prog = {};
        roster.forEach((r) => {
          prog[r.id] = { cp: 0, t: null, falls: 0 };
        });
        let t0 = 0;
        return {
          // os obstaculos sao desenhados e aplicados no cliente a partir de plataformas + seed (o relogio do servidor sincroniza todos)
          blueprint: { type: "obstacles", seed: Math.abs(seed | 0) % 2147483646 + 1, platforms: plats, checkpoints: cps, killDepth: 8, spawns: [0, 1, 2, 3].map((s) => spot(0, s)) },
          start(now) {
            t0 = now;
          },
          onState(p, st, now) {
            const pr = prog[p.id];
            if (!pr || pr.t !== null) return;
            const nx = cps[pr.cp + 1];
            if (nx !== void 0) {
              const pl = plats[nx];
              if (Math.hypot(st.x - pl.x, st.z - pl.z) <= pl.r + 0.8 && st.y >= pl.y - 1 && st.y <= pl.y + 3) {
                pr.cp++;
                emit("g:cp", { id: p.id, cp: pr.cp });
                if (pr.cp === cps.length - 1) {
                  pr.t = now - t0;
                  emit("g:finish", { id: p.id, t: pr.t });
                  return;
                }
              }
            }
            if (st.y < plats[cps[pr.cp]].y - 8) {
              pr.falls++;
              // Rede de segurança: se caiu de novo logo após o respawn (o ponto não "pegou"), usa o centro da plataforma, que é sempre chão.
              const again = now - (pr.tp || 0) < 5000;
              pr.tp = now;
              teleport(p, again ? center(cps[pr.cp]) : spot(cps[pr.cp], p.slot));
              emit("g:fall", { id: p.id, falls: pr.falls });
            }
          },
          onAction() {
          },
          tick() {
          },
          done() {
            return roster.every((r) => prog[r.id].t !== null || !(get(r.id) && get(r.id).connected));
          },
          ranking() {
            const list = roster.map((r) => ({ id: r.id, ...prog[r.id], z: get(r.id) ? get(r.id).st.z : 0 }));
            list.sort((a, b) => a.t !== null && b.t !== null ? a.t - b.t : a.t !== null ? -1 : b.t !== null ? 1 : b.cp - a.cp || b.z - a.z);
            return list.map((a, i) => ({ id: a.id, rank: i + 1, value: a.t, detail: { cp: a.cp, falls: a.falls } }));
          },
          snapshot() {
            return { progress: prog };
          }
        };
      }
    });
    register({
      id: "cristais",
      durationMs: 6e4,
      create({ roster, seed, emit, teleport }) {
        const rnd = mulberry32(seed), R = 16, MAX = 12;
        let nextId = 1, lastSpawn = 0;
        const crystals = /* @__PURE__ */ new Map(), score = {};
        roster.forEach((r) => {
          score[r.id] = 0;
        });
        const spawn = () => {
          const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (R - 2);
          const c = { id: nextId++, x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), v: rnd() < 0.15 ? 3 : 1 };
          crystals.set(c.id, c);
          return c;
        };
        for (let i = 0; i < MAX; i++) spawn();
        const spot = (s) => ({ x: r1(Math.cos(s * Math.PI / 2) * 3), y: 1, z: r1(Math.sin(s * Math.PI / 2) * 3) });
        return {
          blueprint: { type: "crystals", radius: R, crystals: [...crystals.values()], spawns: [0, 1, 2, 3].map(spot) },
          start(now) {
            lastSpawn = now;
          },
          onState(p, st) {
            if (st.y < -10) teleport(p, spot(p.slot));
          },
          onAction(p, type, d) {
            if (type !== "collect") return;
            const c = crystals.get(d.id);
            if (!c || Math.hypot(p.st.x - c.x, p.st.z - c.z) > 2.2 || p.st.y > 4) return;
            crystals.delete(c.id);
            score[p.id] += c.v;
            emit("g:collect", { id: c.id, by: p.id, v: c.v, score: score[p.id] });
          },
          tick(now) {
            if (crystals.size < MAX && now - lastSpawn > 900) {
              lastSpawn = now;
              emit("g:spawn", spawn());
            }
          },
          done() {
            return false;
          },
          ranking() {
            return rankDesc(roster.map((r) => ({ id: r.id, s: score[r.id] })), "s");
          },
          snapshot() {
            return { crystals: [...crystals.values()], score };
          }
        };
      }
    });
    register({
      id: "bola",
      name: "Bola Gigante",
      desc: "Dois times, uma bola gigante. Bata na bola e fa\xE7a mais gols que o outro time.",
      durationMs: 9e4,
      tickMs: 33,
      // Futebol: a bola e os gols s\xE3o simulados AQUI (servidor); os clientes s\xF3 desenham e mandam posi\xE7\xE3o e chute.
      create({ roster, get, emit, emitV, emitTo, teleport }) {
        const HL = 20, HW = 12.5, GW = 3.8, GH = 2.5, GD = 2, R = 0.75, RP = 0.5, G = 24; // meia-largura/comprimento, gol, raio da bola e do jogador
        const r2 = (v) => Math.round(v * 100) / 100, sgn = Math.sign;
        const team = {}; roster.forEach((r, i) => { team[r.id] = i % 2; }); // times alternados: 0 = vermelho (ataca +z), 1 = azul (ataca -z)
        const mem = [[], []]; roster.forEach((r) => mem[team[r.id]].push(r));
        const spawnFor = (r) => { const t = team[r.id], k = mem[t].indexOf(r); return { x: r1((k - (mem[t].length - 1) / 2) * 4), y: 1, z: t ? 7 : -7 }; };
        const spawns = [0, 1, 2, 3].map((s) => { const r = roster.find((q) => q.slot === s); return r ? spawnFor(r) : { x: 0, y: 1, z: 0 }; });
        const b = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0 };
        const score = [0, 0], pv = {}, pushAt = {}, bumpAt = {}, kickAt = {};
        const lastBall = { x: NaN, y: NaN, z: NaN, vx: NaN, vy: NaN, vz: NaN, t: 0 }; // última bola enviada: não reenvia o que não mudou
        const ZV = { vx: 0, vz: 0 }, vel = (id, now) => { const o = pv[id]; return o && now - o.t < 300 ? o : ZV; }; // velocidade estimada; sem estado há >300 ms vale 0 (jogador parado não "empurra" com velocidade antiga)
        let last = 0, frozenUntil = 0, resetAt = 0, lastTouch = null, state = "play";
        // quiques da bola para o som no cliente: guarda o mais forte do tick (k: 0 chão, 1 parede, 2 trave/travessão, 3 rede)
        let bo = null, boAt = 0;
        const hit = (k, sp) => { if (sp > 2.5 && (!bo || sp > bo.s)) bo = { k, s: r2(sp), x: r2(b.x), z: r2(b.z) }; };
        const mouth = (x, y) => Math.abs(x) < GW - 0.3 && y < GH - 0.2; // a bola s\xF3 passa pela boca do gol
        const step = (dt) => {
          b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          if (b.y < R) { if (b.vy < -2) hit(0, -b.vy); b.y = R; b.vy = b.vy < -2 ? -b.vy * 0.5 : 0; }
          const f = Math.exp(-(b.y <= R + 0.02 ? 0.5 : 0.04) * dt); b.vx *= f; b.vz *= f; // atrito: rolando no ch\xE3o / no ar
          const inGoal = Math.abs(b.z) > HL;
          const sideX = inGoal ? GW - R * 0.5 : HW - R; // dentro do gol a rede lateral fica em x = \xB1GW
          if (Math.abs(b.x) > sideX) { hit(inGoal ? 3 : 1, Math.abs(b.vx)); b.vx = -sgn(b.x) * Math.abs(b.vx) * 0.55; b.x = sgn(b.x) * sideX; }
          if (Math.abs(b.z) > HL - R && Math.abs(b.z) < HL + 0.6 && !mouth(b.x, b.y)) { hit(Math.abs(Math.abs(b.x) - GW) < 0.9 || (Math.abs(b.x) < GW + 0.9 && Math.abs(b.y - GH) < 0.9) ? 2 : 1, Math.abs(b.vz)); b.vz = -sgn(b.z) * Math.abs(b.vz) * 0.55; b.z = sgn(b.z) * (HL - R); } // linha de fundo, trave e travess\xE3o
          if (Math.abs(b.z) > HL + GD - R) { hit(3, Math.abs(b.vz)); b.vz = -sgn(b.z) * Math.abs(b.vz) * 0.2; b.z = sgn(b.z) * (HL + GD - R); } // fundo da rede
          if (inGoal && b.y > GH - R) { hit(3, Math.abs(b.vy)); b.y = GH - R; b.vy = -Math.abs(b.vy) * 0.3; } // teto da rede
        };
        const reset = (p) => { pv[p.id] = null; teleport(p, spawnFor(roster.find((r) => r.id === p.id))); };
        const kickoff = (now) => {
          Object.assign(b, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0 }); state = "play"; frozenUntil = now + 1200; lastTouch = null;
          roster.forEach((r) => { const p = get(r.id); if (p && p.connected) reset(p); });
          emit("g:kickoff", {});
        };
        const contacts = (now) => {
          for (const r of roster) {
            const p = get(r.id); if (!p || !p.connected) continue;
            const v = vel(r.id, now), dx = b.x - p.st.x, dz = b.z - p.st.z, d = Math.hypot(dx, dz), min = R + RP;
            if (d >= min || Math.abs(b.y - (p.st.y + 0.75)) > 1.4) continue;
            const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
            b.x = p.st.x + nx * min; b.z = p.st.z + nz * min; lastTouch = r.id;
            const vn = (b.vx - v.vx) * nx + (b.vz - v.vz) * nz; // velocidade relativa na dire\xE7\xE3o do contato
            if (vn < 0) {
              const j = -(1 + 0.6) * vn; // colis\xE3o quase el\xE1stica (massa do jogador 1, da bola 0,45)
              b.vx += nx * j / 1.45; b.vz += nz * j / 1.45;
              const rec = j * 0.45 / 1.45; // a bola tamb\xE9m empurra o jogador
              if (rec > 1.2 && now - (pushAt[r.id] || 0) > 250) { pushAt[r.id] = now; emitTo(p, "g:push", { vx: r2(-nx * rec), vz: r2(-nz * rec), hit: rec > 4.5 }); }
              if (j > 3) emitV("g:touch", { x: r2(b.x), z: r2(b.z), p: r2(j) });
            }
          }
          const sp = Math.hypot(b.vx, b.vz); if (sp > 24) { b.vx *= 24 / sp; b.vz *= 24 / sp; }
        };
        const bump = (now) => { // jogador contra jogador: empurr\xE3o com troca de momento
          for (let i = 0; i < roster.length; i++) for (let k = i + 1; k < roster.length; k++) {
            const a = get(roster[i].id), c = get(roster[k].id); if (!a || !c || !a.connected || !c.connected) continue;
            const dx = a.st.x - c.st.x, dz = a.st.z - c.st.z, d = Math.hypot(dx, dz); if (d >= 2 * RP || Math.abs(a.st.y - c.st.y) > 1.2) continue;
            const key = a.id < c.id ? a.id + c.id : c.id + a.id; if (now - (bumpAt[key] || 0) < 350) continue; bumpAt[key] = now;
            const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0, va = vel(a.id, now), vc = vel(c.id, now);
            const j = Math.max(2.5, -((va.vx - vc.vx) * nx + (va.vz - vc.vz) * nz) * 0.85);
            emitTo(a, "g:push", { vx: r2(nx * j), vz: r2(nz * j), hit: j > 4.5 }); emitTo(c, "g:push", { vx: r2(-nx * j), vz: r2(-nz * j), hit: j > 4.5 });
          }
        };
        return {
          blueprint: { type: "soccer", hl: HL, hw: HW, gw: GW, gh: GH, gd: GD, r: R, rp: RP, teams: team, ball: { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0 }, spawns },
          start(now) { last = now; frozenUntil = now + 500; },
          onState(p, st, now) { // estima a velocidade do jogador (para colis\xF5es) e recoloca quem cair do campo
            const o = pv[p.id];
            if (!o) pv[p.id] = { x: st.x, z: st.z, t: now, vx: 0, vz: 0 };
            else { const dt = (now - o.t) / 1000; if (dt > 0.01 && dt < 0.5) { o.vx += ((st.x - o.x) / dt - o.vx) * 0.6; o.vz += ((st.z - o.z) / dt - o.vz) * 0.6; } o.x = st.x; o.z = st.z; o.t = now; }
            if (st.y < -8) reset(p);
          },
          onAction(p, type) { // bater na bola (e empurrar advers\xE1rios \xE0 frente)
            if (type !== "kick" || state !== "play") return;
            const t = Date.now(); if (t - (kickAt[p.id] || 0) < 450) return; kickAt[p.id] = t;
            const dx = b.x - p.st.x, dz = b.z - p.st.z, d = Math.hypot(dx, dz) || 1, fx = Math.sin(p.st.ry), fz = Math.cos(p.st.ry);
            const hitBall = t >= frozenUntil && d < R + RP + 0.9 && Math.abs(b.y - (p.st.y + 0.75)) < 1.6;
            let power = 0;
            if (hitBall) {
              let ax = dx / d * 0.6 + fx * 0.4, az = dz / d * 0.6 + fz * 0.4; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
              const v = vel(p.id, t); power = 14 + Math.min(5, Math.hypot(v.vx, v.vz) * 0.6);
              b.vx = ax * power + v.vx * 0.25; b.vz = az * power + v.vz * 0.25; b.vy = 4.5; lastTouch = p.id;
            }
            for (const r of roster) {
              if (r.id === p.id || team[r.id] === team[p.id]) continue; const q = get(r.id); if (!q || !q.connected) continue;
              const ox = q.st.x - p.st.x, oz = q.st.z - p.st.z, od = Math.hypot(ox, oz);
              if (od < 1.6 && (ox * fx + oz * fz) / (od || 1) > 0.3) emitTo(q, "g:push", { vx: r2(ox / od * 7), vz: r2(oz / od * 7), hit: true });
            }
            emit("g:kick", { id: p.id, hit: hitBall, p: r2(power) });
          },
          tick(now) {
            const dt = Math.min(0.1, (now - last) / 1000); last = now; if (dt <= 0) return;
            if (state === "goal") { step(dt / 2); step(dt / 2); if (now >= resetAt) kickoff(now); }
            else if (now >= frozenUntil) {
              step(dt / 2); step(dt / 2); contacts(now);
              if (Math.abs(b.z) > HL + R * 0.5 && Math.abs(b.x) < GW) { // gol!
                const t = b.z > 0 ? 0 : 1; score[t]++; state = "goal"; resetAt = now + 2600;
                emit("g:goal", { team: t, by: lastTouch, red: score[0], blue: score[1] });
              }
            }
            if (bo) { if (now - boAt >= 90) { boAt = now; emitV("g:bounce", bo); } bo = null; } // no máximo ~11 quiques/s por partida
            bump(now);
            // bola: só transmite quando algum valor mudou (bola parada não gera tráfego), com batimento a cada 500 ms para quem entrar/perder pacote
            const bx = r2(b.x), by = r2(b.y), bz = r2(b.z), bvx = r2(b.vx), bvy = r2(b.vy), bvz = r2(b.vz), lb = lastBall;
            if (now - lb.t >= 500 || bx !== lb.x || by !== lb.y || bz !== lb.z || bvx !== lb.vx || bvy !== lb.vy || bvz !== lb.vz) {
              lb.x = bx; lb.y = by; lb.z = bz; lb.vx = bvx; lb.vy = bvy; lb.vz = bvz; lb.t = now;
              emitV("g:ball", { x: bx, y: by, z: bz, vx: bvx, vy: bvy, vz: bvz });
            }
          },
          done() { return false; },
          ranking() { // por time: quem fez mais gols fica em 1\xBA (empate: todos em 1\xBA)
            return roster.map((r) => ({ id: r.id, value: score[team[r.id]], rank: 1 + (score[1 - team[r.id]] > score[team[r.id]] ? 1 : 0), detail: { team: team[r.id], red: score[0], blue: score[1] } })).sort((a, b2) => a.rank - b2.rank);
          },
          snapshot() { return { ball: { x: r2(b.x), y: r2(b.y), z: r2(b.z), vx: r2(b.vx), vy: r2(b.vy), vz: r2(b.vz) }, score, state }; }
        };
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
    var awardPoints = (ranking) => ranking.map((r) => ({ ...r, points: POINTS[r.rank - 1] || 1 }));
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
          round: this.round,
          totalRounds: this.totalRounds,
          pick: this.pick,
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
          game: this.def && { id: this.def.id, name: this.def.name, desc: this.def.desc, durationMs: this.def.durationMs },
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
      }
      destroy() {
        clearInterval(this.snapTimer);
        clearInterval(this.tickTimer);
        this.timers.forEach(clearTimeout);
        rooms.delete(this.code);
      }
      // ----- lobby -----
      setCharacter(p, ch) {
        if (this.phase !== "lobby") return err("not_allowed");
        if (!P.CHARACTERS.includes(ch) || this.players.some((x) => x !== p && x.character === ch)) return err("taken");
        p.character = ch;
        this.push();
        return { ok: true };
      }
      // Troca de apelido pelo perfil do hub (só no lobby, igual ao personagem).
      setNick(p, nick) {
        if (this.phase !== "lobby") return err("not_allowed");
        p.nick = P.sanitizeNick(nick);
        this.push();
        return { ok: true, nick: p.nick };
      }
      setup(p, d) {
        if (p.id !== this.hostId || this.phase !== "lobby") return err("not_allowed");
        const ready = M.readyIds();
        if (Array.isArray(d.games)) {
          const games = ready.filter((id) => d.games.includes(id));
          if (!games.length) return err("need_game");
          this.pick = games;
        } else if (d.game !== void 0) {
          this.pick = ready.includes(d.game) ? [d.game] : ready; // compatibilidade: "random" = todos
        }
        if (Number.isInteger(d.rounds)) this.totalRounds = Math.min(8, Math.max(1, d.rounds));
        this.push();
        return { ok: true };
      }
      // ----- fluxo da partida: countdown -> playing -> results -> lobby | final -----
      start(p) {
        if (p.id !== this.hostId || this.phase !== "lobby") return err("not_allowed");
        if (this.live().length < (process.env.ALLOW_SOLO ? 1 : 2)) return err("need_players");
        // nova partida: a quantidade de rodadas fica travada até o fim e o placar começa do zero
        this.players.forEach((x) => {
          x.total = 0;
        });
        this.round = 0;
        this.history = [];
        this.final = null;
        this.beginRound(M.pickMinigame(this.pick, this.history));
        return { ok: true };
      }
      beginRound(def) {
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
          game: { id: def.id, name: def.name, desc: def.desc, durationMs: def.durationMs },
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
        const ranking = M.awardPoints(this.game.ranking());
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
          last,
          next: next && { id: next.id, name: next.name, desc: next.desc },
          nextAt: this.nextAt,
          serverNow: now,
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
        if (this.phase !== "results") return;
        if (!this.live().length) return this.conclude();
        this.beginRound(this.nextDef || M.pickMinigame(this.pick, this.history));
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
        this.blueprint = null;
        this.results = null;
        this.push();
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
        if (this.phase === "playing" && this.game && m && typeof m.type === "string") this.game.onAction(p, m.type.slice(0, 16), m.data || {});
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
    const ext = path.extname(file).toLowerCase(), h = { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600" };
    // ===== SEO: linha de verificacao do Google (inserida no HTML servido) =====
    if (ext === ".html" && GOOGLE_VERIFICATION && GOOGLE_VERIFICATION !== "COLE_AQUI") {
      const hi = buf.indexOf(Buffer.from("<head>"));
      if (hi >= 0) {
        buf = Buffer.concat([buf.slice(0, hi + 6), Buffer.from('\n<meta name="google-site-verification" content="' + GOOGLE_VERIFICATION + '">\n'), buf.slice(hi + 6)]);
      }
    }
    if (TEXT.has(ext) && buf.length > 1024 && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      const k = file + ":" + buf.length;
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
  socket.on("p:state", guard((d) => {
    const c = Rooms.ctx(socket);
    if (c) c.room.onState(c.p, d);
  }));
  socket.on("g:action", guard((d) => {
    const c = Rooms.ctx(socket);
    if (c) c.room.onAction(c.p, d);
  }));
  socket.on("disconnect", () => Rooms.drop(socket));
});
process.on("uncaughtException", (e) => console.error("uncaught:", e));
httpServer.listen(PORT, () => console.log(`LDA — Liga das Aventuras: servidor na porta ${PORT} (origem: ${ORIGIN}; cliente: ${SERVE ? CLIENT_DIR : "n\xE3o servido"})`));
