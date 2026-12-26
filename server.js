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

    // ===================================================================================
    // ESCONDE-ESCONDE (Prop Hunt): um caçador com espingarda contra jogadores disfarçados
    // de bicho numa vila murada cheia de bichos de verdade (NPCs).
    // O servidor manda em tudo: sorteio do caçador, mapa, NPCs, tiros e quem venceu.
    // ===================================================================================

    // Mapa fixo da vila. Cada peça: [modelo, x, y, z, giro, escala ou [ex,ey,ez]].
    // Colisores: caixas [x, z, meiaLargura, meiaProfundidade, altura] e círculos [x, z, raio, altura].
    function huntMap() {
      const HALF = 20, pieces = [], boxes = [], circles = [];
      const PI = Math.PI, r2 = (v) => Math.round(v * 100) / 100;
      const put = (m, x, z, ry, s, y) => pieces.push([m, r2(x), r2(y || 0), r2(z), r2(ry || 0), s === void 0 ? 1 : s]);
      const box = (x, z, hx, hz, h) => boxes.push([r2(x), r2(z), r2(hx), r2(hz), r2(h)]);
      const circ = (x, z, r, h) => circles.push([r2(x), r2(z), r2(r), r2(h)]);
      // peças da cidade (nomes começando com t_) e do pacote que o jogo já tinha (sem t_)
      const barrel = (x, z) => { put("barrel", x, z, 0, 2.6); circ(x, z, 0.42, 1); };
      const crate = (x, z, a) => { put("crate_A_big", x, z, a, 2.4); box(x, z, 0.5, 0.5, 1); };
      const lantern = (x, z) => { put("t_lantern", x, z, 0, 1.7); circ(x, z, 0.2, 2.6); };
      const tree = (kind, x, z, s) => { put("t_" + kind, x, z, (x * 7 + z * 3) % 6.28, s || 1.5); circ(x, z, 0.36, 3.6); };
      const rock = (kind, x, z, a, s) => { s = s || 1.1; put("t_" + kind, x, z, a, s); circ(x, z, 0.55 * s, 0.95 * s); };
      const stall = (kind, x, z, a) => { put("t_" + kind, x, z, a, 2.1); box(x, z, 0.85, 0.85, 0.95); };
      const hedgeRow = (x0, z0, n, alongX) => { // cerca-viva alta: n trechos de 2 m
        for (let i = 0; i < n; i++) {
          const x = alongX ? x0 + i * 2 : x0, z = alongX ? z0 : z0 + i * 2, a = alongX ? PI / 2 : 0;
          put("t_hedge-large", alongX ? x : x - 0.6, alongX ? z + 0.6 : z, a, 2);
        }
        const len = n * 2;
        if (alongX) box(x0 + len / 2 - 1, z0, len / 2, 0.42, 1.2); else box(x0, z0 + len / 2 - 1, 0.42, len / 2, 1.2);
      };
      const fenceRow = (x0, z0, n, alongX, broken) => { // cerca baixa: dá para atirar por cima
        for (let i = 0; i < n; i++) {
          const x = alongX ? x0 + i * 2 : x0, z = alongX ? z0 : z0 + i * 2;
          put(broken === i ? "t_fence-broken" : "t_fence", alongX ? x : x - 0.92, alongX ? z + 0.92 : z, alongX ? PI / 2 : 0, 2);
        }
        const len = n * 2;
        if (alongX) box(x0 + len / 2 - 1, z0, len / 2, 0.12, 0.76); else box(x0, z0 + len / 2 - 1, 0.12, len / 2, 0.76);
      };
      // Casa fechada: `n` módulos de T metros em linha; vertical=true gira a casa 90°.
      const house = (x, z, n, vertical, wall, roof, T) => {
        T = T || 2.8;
        const at = (lx, lz) => (vertical ? [x + lz, z - lx] : [x + lx, z + lz]), turn = vertical ? PI / 2 : 0;
        const w = (m, lx, lz, ry, y) => { const q = at(lx, lz); put(m, q[0], q[1], ry + turn, T, y); };
        for (let i = 0; i < n; i++) {
          const lx = (i - (n - 1) / 2) * T, mid = i === (n - 1) >> 1;
          w(mid ? wall + "-door" : wall + "-window-shutters", lx, 0, -PI / 2); // frente (+z)
          w(i % 2 ? wall : wall + "-window-shutters", lx, 0, PI / 2); // fundos (-z)
          if (i === 0) w(wall, lx, 0, PI);
          if (i === n - 1) w(wall, lx, 0, 0);
          w(roof, lx, 0, 0, T);
        }
        const q = at(-(n - 1) / 2 * T, -0.35);
        put("t_chimney", q[0] - 0.3 * T, q[1], turn, T, T * 1.15);
        if (vertical) box(x, z, T / 2, n * T / 2, T * 1.45); else box(x, z, n * T / 2, T / 2, T * 1.45);
      };

      // ---- chão de pedra: praça central e quatro ruas ----
      for (let x = -19; x <= 19; x += 2) for (let z = -19; z <= 19; z += 2)
        if ((Math.abs(x) <= 5 && Math.abs(z) <= 5) || Math.abs(x) <= 1 || Math.abs(z) <= 1) put("t_road", x, z, 0, 2);

      // ---- muralha fechada em volta de tudo, com ameias, torres e portão ----
      for (let i = -HALF - 1; i <= HALF + 1; i += 2) {
        for (const s of [-1, 1]) {
          if (!(s === 1 && Math.abs(i) <= 1)) {
            put("t_wall-block", i, s * (HALF + 1), 0, [2, 2.6, 2]);
            if ((i + 21) % 4 === 0) put("t_wall-block", i, s * (HALF + 1), 0, [1.1, 0.7, 1.1], 2.6);
          }
          if (Math.abs(i) < HALF) {
            put("t_wall-block", s * (HALF + 1), i, 0, [2, 2.6, 2]);
            if ((i + 21) % 4 === 0) put("t_wall-block", s * (HALF + 1), i, 0, [1.1, 0.7, 1.1], 2.6);
          }
        }
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        put("t_wall-block", sx * 21, sz * 21, 0, [2.8, 4.4, 2.8]);
        put("t_roof-high-point", sx * 21, sz * 21, 0, 3, 4.4);
      }
      put("t_wall-wood-door", 0, 19.3, -PI / 2, [2.6, 2.6, 2.6]); // portão sul (trancado)
      for (const s of [-1, 1]) {
        put("t_wall-block", s * 1.7, 21, 0, [1.2, 3.4, 2]);
        put("t_roof-point", s * 1.7, 21, 0, 1.6, 3.4);
        put("t_banner-red", s * 2.75, 19.55, -PI / 2, 2);
      }
      for (const v of [-13, -5, 5, 13]) {
        put("t_banner-green", v, -19.55, PI / 2, 2);
        put("t_banner-red", -19.55, v, PI, 2);
        put("t_banner-green", 19.55, v, 0, 2);
      }
      box(0, -21, 22, 1, 2.6); box(0, 21, 22, 1, 2.6); box(-21, 0, 1, 22, 2.6); box(21, 0, 1, 22, 2.6);

      // ---- praça: chafariz, lampiões e bancos ----
      put("t_fountain-round-detail", 0, 0, 0, 2.2);
      circ(0, 0, 2.25, 0.62);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        lantern(sx * 5.4, sz * 5.4);
        put("t_stall-bench", sx * 4.2, sz * 2.6, sx * 0.5, 2.6); box(sx * 4.2, sz * 2.6, 0.45, 0.9, 0.55);
      }

      // ---- noroeste: FEIRA ----
      stall("stall-red", -15.5, -15.5, 0); stall("stall-green", -11.5, -15.5, 0); stall("stall-red", -7.5, -15.5, 0);
      stall("stall-green", -16, -9.5, PI / 2); stall("stall-red", -10.5, -9.5, PI); stall("stall-green", -6.5, -9.5, PI);
      put("t_stall", -13.2, -12.4, PI / 2, 2.2); box(-13.2, -12.4, 1.1, 0.72, 0.8);
      put("t_stall-stool", -12.6, -14.2, 0, 2.6); put("t_stall-stool", -9.6, -14.3, 1, 2.6); put("t_stall-stool", -14.6, -8, 2, 2.6);
      put("t_cart", -17.8, -12.6, 0.3, 2); box(-17.8, -12.6, 0.95, 1.15, 1.05);
      put("t_cart-high", -4.6, -12.6, -0.15, 2); box(-4.6, -12.6, 0.95, 1.25, 1.5);
      barrel(-18.6, -18.6); barrel(-17.6, -18.8); barrel(-18.8, -17.5); crate(-4.4, -18.6, 0.2); crate(-3.4, -18.9, -0.3); crate(-4.1, -17.5, 0.5);
      barrel(-9.2, -12); crate(-18.6, -6.4, 0.4); barrel(-17.5, -5.6); crate(-7.2, -5.2, 0); lantern(-13.3, -17.8); lantern(-3.2, -7.4);
      tree("tree-high-round", -18.5, -2.8, 1.4); rock("rock-small", -13.5, -4.2, 1, 0.9);

      // ---- nordeste: CASAS e becos ----
      house(10.2, -15.8, 3, false, "t_wall", "t_roof-high-gable");
      house(16.8, -9.4, 2, true, "t_wall-wood", "t_roof-gable");
      house(8.4, -8.8, 2, false, "t_wall-wood", "t_roof-gable");
      barrel(4, -16.6); barrel(4.2, -15.4); crate(16.4, -16.4, 0.3); crate(17.6, -17, -0.2); crate(16.9, -18.3, 0.6);
      put("t_cart", 12.8, -5, PI / 2, 2); box(12.8, -5, 1.15, 0.95, 1.05);
      barrel(12.6, -12.4); barrel(5, -5.6); crate(18.8, -4.2, 0); crate(18.7, -13.6, 0.4); lantern(13, -18.4); lantern(3.6, -11);
      tree("tree", 18.4, -18.4, 1.5); tree("tree-crooked", 3.8, -18.6, 1.4); fenceRow(14.6, -2.8, 3, true);

      // ---- sudoeste: BOSQUE ----
      const woods = [["tree-high", -17.6, 17.4], ["tree", -14.4, 18.3], ["tree-high-round", -11, 16.6], ["tree-crooked", -18, 13.6],
        ["tree-high-crooked", -14.8, 14.2], ["tree", -7.4, 18.2], ["tree-high", -4.4, 15.4], ["tree-high-round", -17.4, 9.4],
        ["tree", -13, 9.8], ["tree-high", -9, 12], ["tree-crooked", -6, 8.6], ["tree-high-round", -18.4, 4.2], ["tree", -10.6, 4.6]];
      woods.forEach((t) => tree(t[0], t[1], t[2], 1.55));
      rock("rock-large", -12, 13, 0.4, 1.2); rock("rock-wide", -16.6, 6.4, 1.8, 1.1); rock("rock-small", -6.6, 13.4, 0, 1);
      rock("rock-large", -4, 18.4, 2.2, 1); rock("rock-small", -15.5, 3.4, 4, 0.9); rock("rock-wide", -8, 6, 3, 0.8);
      put("tent", -9.4, 15, -0.5, 2.3); box(-9.4, 15, 0.95, 0.95, 1.7);
      put("t_planks", -11.4, 7.6, 0.3, 2.4); put("t_planks", -12.6, 6.9, 0.8, 2);
      crate(-7.8, 16.6, 0.7); barrel(-3.6, 11.6);
      hedgeRow(-15, 11.8, 2, false); hedgeRow(-7, 3.4, 2, true);

      // ---- sudeste: FAZENDA (curral, moinho de vento e roda d'água) ----
      fenceRow(5, 4.4, 2, true); fenceRow(11, 4.4, 2, true, 1);
      fenceRow(4.2, 5.4, 2, false); fenceRow(4.2, 11.4, 1, false);
      fenceRow(13.9, 5.4, 4, false); fenceRow(5, 12.8, 2, true); fenceRow(11, 12.8, 2, true);
      crate(5.4, 5.6, 0.1); barrel(12.8, 11.6); barrel(12.9, 10.5); put("t_cart", 8.4, 9, 1.1, 2); box(8.4, 9, 1.15, 1.15, 1.05);
      put("t_wheel", 12.6, 5.6, 0.3, 2.6); circ(13.6, 5.6, 0.45, 1.2);
      // moinho de vento (torre com pás que giram)
      put("t_wall-block", 16.6, 16.6, 0, [3.2, 2.6, 3.2]); put("t_wall-block", 16.6, 16.6, 0, [2.6, 2.4, 2.6], 2.6);
      put("t_roof-high-point", 16.6, 16.6, 0, 2.8, 5); put("t_wall-wood-door", 16.6, 16.6, PI / 2, [3.45, 2.3, 2.6]);
      pieces.push(["t_windmill", 14.75, 3.9, 16.6, 0, 1.6, "spin"]);
      box(16.6, 16.6, 1.6, 1.6, 5);
      // roda d'água e lago
      house(17.8, 6.6, 1, false, "t_wall", "t_roof-gable", 2.6);
      pieces.push(["t_watermill", 17.8, 1.35, 8.75, PI / 2, 1.5, "roll"]);
      box(17.8, 8.9, 1.5, 0.8, 2.4);
      stall("stall-green", 6.2, 17.6, PI); barrel(4, 18.6); crate(8.6, 18.6, 0.3); crate(9.5, 17.8, -0.5);
      tree("tree", 3.8, 15.2, 1.45); tree("tree-high-round", 11.6, 18, 1.5); tree("tree", 18.6, 12.4, 1.4); tree("tree-high", 18.4, 2.8, 1.3);
      rock("rock-wide", 11, 15.4, 1, 0.9); hedgeRow(9.6, 2.6, 3, true);
      lantern(3.4, 3.4); lantern(14.6, 3); lantern(3.2, 13.8);

      // ---- arbustos e pedras soltas para preencher as ruas ----
      hedgeRow(-9.5, -3.2, 2, true); hedgeRow(3.2, -3.6, 2, false); hedgeRow(8, -2.8, 2, true);
      rock("rock-small", 3.4, 7.8, 2, 0.8); rock("rock-small", -3.2, -15, 5, 0.85); rock("rock-small", 19, 19, 0, 1.2);
      barrel(-2.8, 5.8); crate(2.8, -7.4, 0.25); crate(-2.9, -19, 0.1); barrel(19, -1.6); crate(-19, 1.6, 0.35);


      // ---- ao longo das ruas: bancos, barracas pequenas e vasos de pedra ----
      for (const v of [-15.5, -9.5, 9.5, 15.5]) {
        put("t_stall-bench", -2.35, v, 0, 2.4); box(-2.35, v, 0.32, 1.1, 0.55);
        barrel(2.5, v + 0.9);
        put("t_stall-bench", v, 2.35, PI / 2, 2.4); box(v, 2.35, 1.1, 0.32, 0.55);
        crate(v + 0.9, -2.5, v * 0.3);
      }
      // ---- enchimento: moitas, pedras, caixotes e árvores nos vazios (sempre os mesmos lugares) ----
      let seed = 20261221;
      const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      const roomFor = (x, z, gap) => {
        if (Math.abs(x) > HALF - 1 || Math.abs(z) > HALF - 1 || Math.abs(x) < 2.6 || Math.abs(z) < 2.6 || (Math.abs(x) < 6.5 && Math.abs(z) < 6.5)) return false;
        if (Math.hypot(x, z - 17) < 4) return false;
        for (const b of boxes) { const dx = Math.max(Math.abs(x - b[0]) - b[2], 0), dz = Math.max(Math.abs(z - b[1]) - b[3], 0); if (Math.hypot(dx, dz) < gap) return false; }
        for (const c of circles) if (Math.hypot(x - c[0], z - c[1]) - c[2] < gap) return false;
        return true;
      };
      const fill = [
        () => (x, z, a) => { put("t_hedge", x - 0.75 * Math.cos(a), z + 0.75 * Math.sin(a), a, 2); circ(x, z, 0.55, 0.5); },
        () => (x, z, a) => rock("rock-small", x, z, a, 0.6 + rnd() * 0.3),
        () => (x, z, a) => crate(x, z, a),
        () => (x, z) => barrel(x, z),
        () => (x, z) => tree(rnd() < 0.5 ? "tree" : "tree-high-round", x, z, 1.15),
        () => (x, z, a) => { put("t_stall-stool", x, z, a, 2.8); circ(x, z, 0.35, 0.6); }
      ];
      const weights = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5];
      for (let i = 0, made = 0; i < 2500 && made < 62; i++) {
        const x = r2((rnd() * 2 - 1) * (HALF - 1)), z = r2((rnd() * 2 - 1) * (HALF - 1));
        if (!roomFor(x, z, 1.35)) continue;
        fill[weights[Math.floor(rnd() * weights.length)]]()(x, z, r2(rnd() * 6.28));
        made++;
      }

      return { half: HALF, pieces, boxes, circles, pond: [17.2, 9.9, 2.4, 1.9], hunterSpawn: { x: 0, y: 0, z: 15.5 } };
    }

    // ---- geometria compartilhada pelo servidor (NPCs e linha de tiro) ----
    function huntFree(map, x, z, r) {
      const lim = map.half - r;
      if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
      for (const b of map.boxes) {
        const dx = Math.max(Math.abs(x - b[0]) - b[2], 0), dz = Math.max(Math.abs(z - b[1]) - b[3], 0);
        if (dx * dx + dz * dz < r * r) return false;
      }
      for (const c of map.circles) if ((x - c[0]) * (x - c[0]) + (z - c[1]) * (z - c[1]) < (r + c[2]) * (r + c[2])) return false;
      return true;
    }
    function huntPathFree(map, x0, z0, x1, z1, r) {
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25);
      for (let i = 1; i <= n; i++) if (!huntFree(map, x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r)) return false;
      return true;
    }
    // pontos do mapa que dá para alcançar andando a partir do portão
    function huntReachable(map) {
      const STEP = 0.5, start = [map.hunterSpawn.x, map.hunterSpawn.z];
      const seen = new Set(["0,0"]), queue = [[0, 0]], out = [];
      while (queue.length) {
        const [i, k] = queue.pop(), x = start[0] + i * STEP, z = start[1] + k * STEP;
        if (huntFree(map, x, z, 0.6)) out.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
        for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const key = (i + di) + "," + (k + dk);
          if (!seen.has(key) && huntFree(map, x + di * STEP, z + dk * STEP, 0.45)) { seen.add(key); queue.push([i + di, k + dk]); }
        }
      }
      return out;
    }
    // true se alguma caixa (casa, muro, barraca...) fica entre os dois pontos 3D
    function huntBlocked(map, a, b) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      for (const k of map.boxes) {
        const mn = [k[0] - k[2], 0, k[1] - k[3]], mx = [k[0] + k[2], k[4], k[1] + k[3]];
        let t0 = 0, t1 = 0.96, miss = false;
        for (let i = 0; i < 3 && !miss; i++) {
          if (Math.abs(d[i]) < 1e-9) { if (a[i] < mn[i] || a[i] > mx[i]) miss = true; continue; }
          let p = (mn[i] - a[i]) / d[i], q = (mx[i] - a[i]) / d[i];
          if (p > q) { const s = p; p = q; q = s; }
          if (p > t0) t0 = p;
          if (q < t1) t1 = q;
          if (t0 > t1) miss = true;
        }
        if (!miss) return true;
      }
      return false;
    }

    var HUNT_SPECIES = ["dog", "cat", "bunny", "pig", "cow", "chick", "fox", "panda"];
    register({
      id: "esconde",
      name: "Esconde-Esconde",
      desc: "Um ca\u00E7ador com 5 balas contra jogadores disfar\u00E7ados de bicho. Quem \u00E9 bicho de verdade?",
      durationMs: 133500, // 10 s escondendo + 2 min ca\u00E7ando + 3,5 s mostrando quem venceu
      tickMs: 66,
      early: true, // aceita a escolha do bicho j\u00E1 durante a contagem 3-2-1
      create({ roster, seed, get, emit, emitV, teleport, memo }) {
        const HIDE_MS = Math.round(1e4 * TIME_SCALE), HUNT_MS = Math.round(12e4 * TIME_SCALE), OVER_MS = Math.round(3500 * TIME_SCALE);
        const SHOTS = 5, PER_SPECIES = 3, RAD = 0.42;
        const NOISE_MS = Math.round(15e3 * TIME_SCALE); // tempo máximo de um escondido em silêncio
        const rnd = mulberry32(seed), map = huntMap();
        const r2 = (v) => Math.round(v * 100) / 100;
        const online = (id) => { const p = get(id); return !!(p && p.connected); };

        // Sorteio do caçador entre quem está conectado; quem foi menos vezes caçador tem prioridade.
        const turns = memo.hunters || (memo.hunters = {});
        const cand = roster.filter((r) => online(r.id));
        const least = Math.min(...cand.map((r) => turns[r.id] || 0));
        let pool = cand.filter((r) => (turns[r.id] || 0) === least);
        if (pool.length > 1) pool = pool.filter((r) => r.id !== memo.lastHunter); // não repete em seguida
        const hunter = (pool[Math.floor(rnd() * pool.length)] || roster[0]).id;
        turns[hunter] = (turns[hunter] || 0) + 1;
        memo.lastHunter = hunter;
        const hiders = roster.filter((r) => r.id !== hunter).map((r) => r.id);

        const cells = huntReachable(map); // ninguém nasce num cantinho fechado
        const freeSpot = (away, minDist) => {
          let c = cells[0];
          for (let i = 0; i < 80; i++) {
            c = cells[Math.floor(rnd() * cells.length)];
            if (!away || Math.hypot(c[0] - away.x, c[1] - away.z) >= minDist) break;
          }
          return { x: c[0], z: c[1] };
        };

        const species = {}, dead = {}, voiceAt = {}, noiseAt = {};
        hiders.forEach((id) => { species[id] = null; dead[id] = false; });
        const spawns = [0, 1, 2, 3].map((slot) => {
          const r = roster.find((q) => q.slot === slot);
          if (r && r.id === hunter) return { ...map.hunterSpawn };
          const s = freeSpot(map.hunterSpawn, 14);
          return { x: s.x, y: 0, z: s.z };
        });

        // ---- bichos da vila: três de cada bicho, contando os jogadores disfarçados ----
        let nextNpc = 1;
        const npcs = new Map();
        const addNpc = (s, away, minDist) => {
          const q = freeSpot(away, minDist);
          const n = { id: "n" + nextNpc++, s, x: q.x, z: q.z, y: 0, ry: r2(rnd() * 6.28 - 3.14), st: "idle", left: rnd() * 3, tx: q.x, tz: q.z, speed: 0, hop: -1, dirty: true };
          npcs.set(n.id, n);
          return n;
        };
        HUNT_SPECIES.forEach((s) => { for (let i = 0; i < PER_SPECIES; i++) addNpc(s, map.hunterSpawn, 5); });
        const pack = (n) => [n.id, n.s, r2(n.x), r2(n.z), r2(n.y), r2(n.ry), n.st];

        const walkTo = (n, tx, tz, run) => {
          n.tx = tx; n.tz = tz; n.st = run ? "run" : "walk";
          n.speed = run ? 4.6 : 1.5 + rnd() * 0.5;
          n.left = 12;
        };
        const wander = (n, run) => {
          for (let i = 0; i < 14; i++) {
            const a = rnd() * 6.283, d = 2 + rnd() * 7, x = n.x + Math.sin(a) * d, z = n.z + Math.cos(a) * d;
            if (huntPathFree(map, n.x, n.z, x, z, RAD)) return walkTo(n, x, z, run);
          }
          n.st = "idle"; n.left = 0.5 + rnd();
        };
        const think = (n, dt) => {
          n.left -= dt;
          if (n.hop >= 0) { // pulinho (igual ao dos jogadores)
            n.hop += dt / 0.52;
            n.y = n.hop >= 1 ? 0 : 0.9 * 4 * n.hop * (1 - n.hop);
            if (n.hop >= 1) { n.hop = -1; n.st = "idle"; n.left = 0.4 + rnd() * 2; }
            n.dirty = true;
            return;
          }
          if (n.st === "idle") {
            if (n.left > 0) return;
            const k = rnd();
            if (k < 0.66) wander(n, false);
            else if (k < 0.76) wander(n, true);
            else if (k < 0.83) { n.hop = 0; n.st = "jump"; n.dirty = true; }
            else n.left = 1 + rnd() * 4;
            return;
          }
          const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz), step = n.speed * dt;
          if (d <= step || n.left <= 0) {
            n.st = "idle"; n.left = 0.6 + rnd() * 4; n.dirty = true;
            return;
          }
          const want = Math.atan2(dx, dz), diff = Math.atan2(Math.sin(want - n.ry), Math.cos(want - n.ry));
          n.ry += Math.max(-10 * dt, Math.min(10 * dt, diff));
          n.x += dx / d * step; n.z += dz / d * step; n.dirty = true;
        };

        let phase = "hide", hideEndsAt = 0, huntEndsAt = 0, ammo = SHOTS, over = null, lastShot = 0, last = 0, nextVoice = 0, lastFull = 0;
        const gone = {}; // há quanto tempo cada um está desconectado
        const alive = () => hiders.filter((id) => !dead[id]);
        const decide = (winner, reason) => {
          if (over) return;
          over = { winner, reason, at: Date.now() };
          phase = "over";
          emit("g:over", { winner, reason, species });
        };
        // Quem vira um bicho ocupa o lugar de um bicho da vila: sempre 3 de cada no mapa.
        const stash = {}; // bichos que saíram, para voltarem ao mesmo lugar se o jogador trocar
        const balance = (near) => {
          const gone = [], added = [];
          HUNT_SPECIES.forEach((s) => {
            const want = Math.max(0, PER_SPECIES - hiders.filter((id) => species[id] === s && !dead[id]).length);
            const have = [...npcs.values()].filter((n) => n.s === s);
            const from = near || map.hunterSpawn;
            have.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
            while (have.length > want) { // sai o que está mais longe de quem escolheu
              const n = have.pop();
              npcs.delete(n.id);
              (stash[s] || (stash[s] = [])).push(n);
              gone.push(n.id);
            }
            for (let i = have.length; i < want; i++) {
              const old = (stash[s] || []).pop();
              let n;
              if (old && phase === "hide") { n = { ...old, id: "n" + nextNpc++, st: "idle", left: rnd() * 2, hop: -1, y: 0, dirty: true }; npcs.set(n.id, n); }
              else n = addNpc(s, get(hunter) ? get(hunter).st : map.hunterSpawn, 14);
              added.push(pack(n));
            }
          });
          if (gone.length || added.length) emit("g:swap", { gone, added });
        };
        const setSpecies = (id, s) => {
          species[id] = s;
          emit("g:species", { id, s });
          balance(get(id) && get(id).st);
        };
        // Barulho de um jogador escondido (no botão ou obrigado pelo jogo). Na caçada, todo mundo
        // vê o nome e a distância até o caçador, e a contagem desse jogador recomeça.
        const makeNoise = (id, auto, now) => {
          voiceAt[id] = now;
          const d = { k: "p:" + id, s: species[id] };
          if (phase === "hunt") {
            const a = get(hunter), b = get(id);
            noiseAt[id] = now + NOISE_MS;
            d.id = id;
            d.auto = auto;
            d.next = noiseAt[id];
            if (a && b) d.dist = Math.max(1, Math.round(Math.hypot(a.st.x - b.st.x, a.st.z - b.st.z)));
          }
          emit("g:voice", d);
        };
        const scare = (x, z) => {
          for (const n of npcs.values()) {
            const d = Math.hypot(n.x - x, n.z - z);
            if (d > 7 || n.hop >= 0) continue;
            for (let i = 0; i < 8; i++) {
              const a = Math.atan2(n.x - x, n.z - z) + (rnd() - 0.5) * (0.8 + i * 0.5), l = 3 + rnd() * 3;
              const tx = n.x + Math.sin(a) * l, tz = n.z + Math.cos(a) * l;
              if (huntPathFree(map, n.x, n.z, tx, tz, RAD)) { walkTo(n, tx, tz, true); break; }
            }
          }
        };
        const vec = (v) => (Array.isArray(v) && v.length === 3 && v.every((c) => typeof c === "number" && Math.abs(c) < 200) ? v : null);

        const shoot = (p, d) => {
          const now = Date.now();
          if (p.id !== hunter || phase !== "hunt" || ammo <= 0 || now - lastShot < 850) return;
          const me = [p.st.x, p.st.y + 1.5, p.st.z];
          let o = vec(d.o), dir = vec(d.d);
          const len = dir ? Math.hypot(dir[0], dir[1], dir[2]) : 0;
          if (!dir || len < 0.5) return;
          dir = dir.map((c) => c / len);
          if (!o || Math.hypot(o[0] - me[0], o[2] - me[2]) > 9) o = me;
          lastShot = now; ammo--;
          // quem o cliente disse ter acertado só vale se estiver perto da mira, no alcance e sem parede no meio
          let key = null, pos = null;
          if (typeof d.t === "string") {
            const pid = d.t.startsWith("p:") ? d.t.slice(2) : null;
            let q = null;
            if (pid && hiders.includes(pid) && !dead[pid] && species[pid] && online(pid)) q = get(pid).st;
            else if (npcs.has(d.t)) q = npcs.get(d.t);
            if (q) {
              const c = [q.x, q.y + 0.5, q.z], rel = [c[0] - o[0], c[1] - o[1], c[2] - o[2]];
              const along = rel[0] * dir[0] + rel[1] * dir[1] + rel[2] * dir[2];
              const off = Math.hypot(rel[0] - dir[0] * along, rel[1] - dir[1] * along, rel[2] - dir[2] * along);
              if (along > 0 && off <= 1.5 && Math.hypot(c[0] - me[0], c[2] - me[2]) <= 32 && !huntBlocked(map, me, c)) { key = d.t; pos = c; }
            }
          }
          let end = pos || vec(d.e) || [o[0] + dir[0] * 20, Math.max(0, o[1] + dir[1] * 20), o[2] + dir[2] * 20];
          let found = null, added = null;
          if (key && key.startsWith("p:")) { found = key.slice(2); dead[found] = true; }
          else if (key) { // era um bicho de verdade: outro da mesma espécie aparece longe (sempre há 3 de cada)
            const n = npcs.get(key);
            npcs.delete(key);
            added = pack(addNpc(n.s, p.st, 14));
          }
          scare(end[0], end[2]);
          emit("g:shot", { ammo, end: end.map(r2), key, found, added });
          if (found && alive().length) balance(p.st); // o achado sai de cena: um bicho da vila volta no lugar
          if (found && !alive().length) decide("hunter", "all");
          else if (ammo <= 0) decide("animals", "ammo");
        };

        return {
          early: true,
          blueprint: { type: "hunt", hunter, hiders, species, list: HUNT_SPECIES, map, npcs: [...npcs.values()].map(pack), shots: SHOTS, hideMs: HIDE_MS, huntMs: HUNT_MS, noiseMs: NOISE_MS, spawns },
          start(now) {
            last = now;
            hideEndsAt = now + HIDE_MS;
            huntEndsAt = hideEndsAt + HUNT_MS;
            nextVoice = now + 2000;
            emit("g:timing", { hideEndsAt, huntEndsAt });
          },
          onState() {},
          onAction(p, type, d) {
            if (type === "choose") {
              if (hiders.includes(p.id) && phase === "hide" && HUNT_SPECIES.includes(d.s)) setSpecies(p.id, d.s);
            } else if (type === "shoot") shoot(p, d);
            else if (type === "voice") {
              const now = Date.now();
              if (!hiders.includes(p.id) || dead[p.id] || !species[p.id] || phase === "over" || now - (voiceAt[p.id] || 0) < 1400) return;
              makeNoise(p.id, false, now);
            }
          },
          tick(now) {
            const dt = Math.min(0.2, (now - last) / 1000);
            last = now;
            if (phase === "hide" && now >= hideEndsAt) {
              hiders.forEach((id) => { if (!species[id]) setSpecies(id, HUNT_SPECIES[Math.floor(rnd() * HUNT_SPECIES.length)]); });
              phase = "hunt";
              hiders.forEach((id) => { noiseAt[id] = now + NOISE_MS; });
              emit("g:hunt", { huntEndsAt, noiseAt });
            }
            if (phase === "hunt" && now >= huntEndsAt) decide("animals", "time");
            // quem cai da conexão tem 12 s para voltar antes de a rodada acabar
            const out = (id) => { if (online(id)) { gone[id] = 0; return false; } if (!gone[id]) gone[id] = now; return now - gone[id] > 12e3; };
            const hunterOut = out(hunter), hidersOut = alive().filter(out).length;
            if (hunterOut) decide("animals", "left");
            else if (alive().length && hidersOut === alive().length) decide("hunter", "left");
            else if (!hiders.length) decide("hunter", "left");

            // ficou 15 s calado: o jogo faz o barulho por ele
            if (phase === "hunt") alive().forEach((id) => { if (online(id) && now >= noiseAt[id]) makeNoise(id, true, now); });

            const list = [...npcs.values()];
            list.forEach((n) => think(n, dt));
            for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) { // bichos não se atravessam
              const a = list[i], b = list[k], dx = a.x - b.x, dz = a.z - b.z, q = Math.hypot(dx, dz);
              if (q >= 0.7 || q < 1e-3) continue;
              const push = (0.7 - q) * 0.25, ux = dx / q * push, uz = dz / q * push;
              if (huntFree(map, a.x + ux, a.z + uz, RAD)) { a.x += ux; a.z += uz; a.dirty = true; }
              if (huntFree(map, b.x - ux, b.z - uz, RAD)) { b.x -= ux; b.z -= uz; b.dirty = true; }
            }
            const full = now - lastFull >= 1000;
            if (full) lastFull = now;
            const moved = list.filter((n) => full || n.dirty);
            moved.forEach((n) => { n.dirty = false; });
            if (moved.length) emitV("g:npcs", moved.map(pack));
            if (phase !== "over" && now >= nextVoice) { // um bicho qualquer faz barulho de vez em quando
              nextVoice = now + 1100 + rnd() * 2200;
              const n = list[Math.floor(rnd() * list.length)];
              if (n) emit("g:voice", { k: n.id, s: n.s });
            }
          },
          done() {
            return !!over && Date.now() - over.at >= OVER_MS;
          },
          ranking() {
            const winner = over ? over.winner : "animals";
            const found = hiders.some((id) => dead[id]);
            const row = (id) => {
              const isHunter = id === hunter;
              let rank, points;
              if (winner === "hunter") { rank = isHunter ? 1 : 2; points = isHunter ? 10 : 2; }
              else if (isHunter) { rank = found ? 3 : 2; points = 2; }
              else { rank = dead[id] ? 2 : 1; points = dead[id] ? 4 : 10; }
              return { id, rank, points, value: isHunter ? 1 : 0, detail: { role: isHunter ? "hunter" : "hider", out: !!dead[id] } };
            };
            return roster.map((r) => row(r.id)).sort((a, b) => a.rank - b.rank);
          },
          extra() {
            return { winner: over ? over.winner : "animals", reason: over ? over.reason : "time", hunter };
          },
          snapshot() {
            return { phase, hideEndsAt, huntEndsAt, ammo, species, dead, noiseAt, over, npcs: [...npcs.values()].map(pack) };
          }
        };
      }
    });

    // Campeonato de Cozinha: 4 cozinhas individuais na mesma cena, cada jogador por si.
    register({
      id: "cozinha",
      name: "Campeonato de Cozinha",
      desc: "Cada um na sua cozinha: pegue, lave, corte, cozinhe e entregue. 3 pedidos ao mesmo tempo. Vence quem fizer mais pontos!",
      durationMs: 36e4,
      durationFor: (room) => Math.round((room.kitchenMin || require_cozinha_rules().CFG.matchMinutes) * 6e4 * TIME_SCALE),
      tickMs: 100,
      create: (ctx) => require_cozinha_game().createKitchenGame(ctx)
    });

    module2.exports = { MINIGAMES, register, publicList };
  }
});

// ===== Campeonato de Cozinha (gerado por cozinha/build.py — edite os fontes em cozinha/) =====
var require_cozinha_rules = __commonJS({
  "cozinha/rules.js"(exports2, module) {
/* Campeonato de Cozinha — regras compartilhadas (servidor e cliente).
 * Receitas, ingredientes, estacoes, o que cada botao pode fazer e a formula de pontos.
 * O servidor e a autoridade: o cliente usa as mesmas funcoes apenas para mostrar o botao certo. */
(function (root) {
  "use strict";

  var CFG = {
    matchMinutes: 6,
    matchOptions: [3, 4, 6, 8],
    orders: 3,
    handSlots: 2,
    plates: 3,
    reach: 1.45,          // distancia maxima (m) do cozinheiro ao centro da estacao
    reachSlack: 0.35,     // folga do servidor por causa da rede
    workDrift: 0.65,      // quanto pode se mexer lavando/cortando sem interromper
    actionGapMs: 120,
    speed: 3.6,
    radius: 0.25,
    work: { wash: 2000, washPlate: 3500, chop: 2500, mix: 2500, roll: 2000, fill: 1500 },
    plateReturnMs: 4000,
    deadline: { facil: 75, media: 100, dificil: 125, especial: 150 },
    scoring: { qualityBonus: 0.3, speedBonus: 0.2, expiredPenalty: 30 },
    events: { at: [0.35, 0.7], rushMs: 30000, rushDeadline: 0.8, rushBonus: 0.25, sweetsMs: 30000, sweetsBonus: 0.5, specialBonus: 0.5, blackoutMs: 12000 }
  };

  // [nome, icone(emoji usado como reserva)]
  var ITEMS = {
    pao: "Pão", carne: "Carne crua", hamburguer: "Carne grelhada", alface: "Alface", alface_lavada: "Alface lavada",
    tomate: "Tomate", tomate_lavado: "Tomate lavado", tomate_cortado: "Tomate cortado", queijo: "Queijo",
    massa: "Massa de pizza", molho: "Molho", oregano: "Orégano", pizza_crua: "Pizza crua", pizza: "Pizza assada",
    macarrao: "Macarrão", macarrao_cozido: "Macarrão cozido", molho_pronto: "Molho pronto",
    peixe: "Filé de peixe", peixe_temperado: "Peixe temperado", peixe_grelhado: "Peixe grelhado", peixe_cortado: "Peixe fatiado",
    limao: "Limão", limao_lavado: "Limão lavado", limao_cortado: "Limão cortado",
    vegetais: "Vegetais", vegetais_lavados: "Vegetais lavados", vegetais_cortados: "Vegetais cortados", vegetais_refogados: "Vegetais salteados",
    tempero: "Tempero", farinha: "Farinha", ovo: "Ovo", leite: "Leite", massa_panqueca: "Massa de panqueca", panqueca: "Panquecas",
    morango: "Morango", morango_lavado: "Morango lavado", morango_cortado: "Morango cortado", calda: "Calda",
    arroz: "Arroz", arroz_cozido: "Arroz cozido", alga: "Alga", rolo: "Rolo de sushi", sushi_cortado: "Sushi cortado",
    frango: "Frango", frango_temperado: "Frango temperado", frango_assado: "Frango assado",
    batata: "Batata", batata_lavada: "Batata lavada", batata_cortada: "Batata cortada",
    cenoura: "Cenoura", cenoura_lavada: "Cenoura lavada", cenoura_cortada: "Cenoura cortada", legumes: "Batata e cenoura",
    chocolate: "Chocolate", acucar: "Açúcar", massa_bolo: "Massa de bolo", bolo_assado: "Bolo assado", fatia_bolo: "Fatia de bolo",
    prato: "Prato limpo", prato_sujo: "Prato sujo"
  };

  var FRIDGE = ["carne", "alface", "tomate", "queijo", "molho", "massa", "peixe", "limao", "vegetais", "ovo", "leite", "morango", "frango", "cenoura"];
  var PANTRY = ["pao", "macarrao", "arroz", "alga", "farinha", "acucar", "chocolate", "calda", "oregano", "tempero", "batata"];
  var WASH = { alface: "alface_lavada", tomate: "tomate_lavado", limao: "limao_lavado", vegetais: "vegetais_lavados", batata: "batata_lavada", cenoura: "cenoura_lavada", morango: "morango_lavado", prato_sujo: "prato" };
  var CHOP = { tomate_lavado: "tomate_cortado", limao_lavado: "limao_cortado", vegetais_lavados: "vegetais_cortados", batata_lavada: "batata_cortada", cenoura_lavada: "cenoura_cortada", morango_lavado: "morango_cortado", peixe: "peixe_cortado", rolo: "sushi_cortado", bolo_assado: "fatia_bolo" };

  // Cozimento: [resultado, tempo ate o ponto, janela no ponto, tempo ate queimar depois da janela]
  var COOK = {
    carne: ["hamburguer", 8000, 7000, 6000],
    peixe_temperado: ["peixe_grelhado", 9000, 7000, 6000],
    massa_panqueca: ["panqueca", 5000, 6000, 4000],
    vegetais_cortados: ["vegetais_refogados", 6000, 7000, 6000],
    "molho+tomate_cortado": ["molho_pronto", 6000, 8000, 6000],
    macarrao: ["macarrao_cozido", 10000, 8000, 6000],
    arroz: ["arroz_cozido", 10000, 8000, 6000],
    "batata_cortada+cenoura_cortada": ["legumes", 9000, 8000, 6000],
    pizza_crua: ["pizza", 12000, 8000, 7000],
    frango_temperado: ["frango_assado", 18000, 10000, 8000],
    massa_bolo: ["bolo_assado", 20000, 10000, 8000]
  };
  var PAN = ["carne", "peixe_temperado", "massa_panqueca", "vegetais_cortados", "tomate_cortado", "molho"];
  var POT = ["macarrao", "arroz", "batata_cortada", "cenoura_cortada"];
  var OVEN = ["pizza_crua", "frango_temperado", "massa_bolo"];
  var BOWL = [
    { out: "massa_panqueca", need: ["farinha", "ovo", "leite"] },
    { out: "massa_bolo", need: ["farinha", "ovo", "leite", "chocolate", "acucar"] }
  ];
  var PIZZA = ["molho", "queijo", "tomate_cortado", "oregano"];
  var SUSHI = ["arroz_cozido", "peixe_cortado", "vegetais_cortados"];
  var SEASON = { peixe: "peixe_temperado", frango: "frango_temperado" };

  var FROM = {
    tomate_lavado: ["tomate"], tomate_cortado: ["tomate_lavado"], alface_lavada: ["alface"], limao_lavado: ["limao"], limao_cortado: ["limao_lavado"],
    vegetais_lavados: ["vegetais"], vegetais_cortados: ["vegetais_lavados"], vegetais_refogados: ["vegetais_cortados"],
    morango_lavado: ["morango"], morango_cortado: ["morango_lavado"], batata_lavada: ["batata"], batata_cortada: ["batata_lavada"],
    cenoura_lavada: ["cenoura"], cenoura_cortada: ["cenoura_lavada"], hamburguer: ["carne"], macarrao_cozido: ["macarrao"],
    molho_pronto: ["tomate_cortado", "molho"], pizza_crua: ["massa"].concat(PIZZA), pizza: ["pizza_crua"],
    peixe_temperado: ["peixe", "tempero"], peixe_grelhado: ["peixe_temperado"], peixe_cortado: ["peixe"], arroz_cozido: ["arroz"],
    rolo: ["alga"].concat(SUSHI), sushi_cortado: ["rolo"], frango_temperado: ["frango", "tempero"], frango_assado: ["frango_temperado"],
    legumes: ["batata_cortada", "cenoura_cortada"], massa_panqueca: ["farinha", "ovo", "leite"], panqueca: ["massa_panqueca"],
    massa_bolo: ["farinha", "ovo", "leite", "chocolate", "acucar"], bolo_assado: ["massa_bolo"], fatia_bolo: ["bolo_assado"]
  };

  var RECIPES = {
    burger: {
      name: "Hambúrguer Especial", diff: "facil", pts: 100,
      plate: ["pao", "hamburguer", "queijo", "alface_lavada", "tomate_cortado"],
      steps: [["Lavar a alface", "alface_lavada"], ["Lavar o tomate", "tomate_lavado"], ["Cortar o tomate", "tomate_cortado"], ["Fritar a carne (frigideira)", "hamburguer"], ["Pegar o pão", "pao"], ["Pegar o queijo", "queijo"]]
    },
    panqueca: {
      name: "Panquecas Doces", diff: "facil", pts: 100, dessert: true,
      plate: ["panqueca", "morango_cortado", "calda"],
      steps: [["Farinha na tigela", "farinha"], ["Ovo na tigela", "ovo"], ["Leite na tigela", "leite"], ["Misturar a massa", "massa_panqueca"], ["Fritar e virar", "panqueca"], ["Lavar o morango", "morango_lavado"], ["Cortar o morango", "morango_cortado"], ["Pegar a calda", "calda"]]
    },
    pizza: {
      name: "Pizza de Queijo", diff: "media", pts: 150,
      plate: ["pizza"],
      steps: [["Massa na bancada", "massa"], ["Molho na massa", "molho"], ["Queijo na massa", "queijo"], ["Cortar tomate lavado", "tomate_cortado"], ["Orégano na massa", "oregano"], ["Assar no forno", "pizza"]]
    },
    macarrao: {
      name: "Macarrão ao Molho", diff: "media", pts: 150,
      plate: ["macarrao_cozido", "molho_pronto", "queijo"],
      steps: [["Cozinhar o macarrão (panela)", "macarrao_cozido"], ["Lavar o tomate", "tomate_lavado"], ["Cortar o tomate", "tomate_cortado"], ["Molho na frigideira", "molho_pronto"], ["Pegar o queijo", "queijo"]]
    },
    peixe: {
      name: "Peixe Grelhado", diff: "media", pts: 150,
      plate: ["peixe_grelhado", "vegetais_refogados", "limao_cortado"],
      steps: [["Temperar o peixe (bancada)", "peixe_temperado"], ["Grelhar o peixe", "peixe_grelhado"], ["Lavar os vegetais", "vegetais_lavados"], ["Cortar os vegetais", "vegetais_cortados"], ["Saltear os vegetais", "vegetais_refogados"], ["Lavar o limão", "limao_lavado"], ["Cortar o limão", "limao_cortado"]]
    },
    sushi: {
      name: "Sushi Combinado", diff: "dificil", pts: 200,
      plate: ["sushi_cortado"],
      steps: [["Cozinhar o arroz", "arroz_cozido"], ["Lavar os vegetais", "vegetais_lavados"], ["Cortar os vegetais", "vegetais_cortados"], ["Fatiar o peixe", "peixe_cortado"], ["Alga na bancada", "alga"], ["Enrolar", "rolo"], ["Cortar o rolo", "sushi_cortado"]]
    },
    frango: {
      name: "Frango com Batatas", diff: "dificil", pts: 200,
      plate: ["frango_assado", "legumes"],
      steps: [["Temperar o frango", "frango_temperado"], ["Assar o frango", "frango_assado"], ["Lavar a batata", "batata_lavada"], ["Cortar a batata", "batata_cortada"], ["Lavar a cenoura", "cenoura_lavada"], ["Cortar a cenoura", "cenoura_cortada"], ["Cozinhar na panela", "legumes"]]
    },
    bolo: {
      name: "Bolo de Chocolate", diff: "especial", pts: 250, dessert: true,
      plate: ["fatia_bolo"],
      steps: [["Farinha na tigela", "farinha"], ["Ovo na tigela", "ovo"], ["Leite na tigela", "leite"], ["Chocolate na tigela", "chocolate"], ["Açúcar na tigela", "acucar"], ["Misturar", "massa_bolo"], ["Assar no forno", "bolo_assado"], ["Cortar uma fatia", "fatia_bolo"]]
    }
  };

  // Cozinha 7 x 5 m. Coluna 0..6, linha 0 (fundo) .. 4 (frente, lado da camera). Ilha central: colunas 2..4 da linha 2.
  var ST = [
    ["fridge", "fridge", 1, 0, "Geladeira"], ["pantry", "pantry", 2, 0, "Despensa"], ["pot", "pot", 3, 0, "Panela"], ["pan1", "pan", 4, 0, "Frigideira"], ["pan2", "pan", 5, 0, "Frigideira"],
    ["oven", "oven", 6, 1, "Forno"], ["trash", "trash", 6, 2, "Lixeira"], ["shelf3", "shelf", 6, 3, "Apoio"],
    ["sink", "sink", 0, 1, "Pia"], ["dirty", "dirty", 0, 2, "Pratos sujos"], ["clean", "clean", 0, 3, "Pratos limpos"],
    ["board1", "board", 1, 4, "Tábua"], ["board2", "board", 2, 4, "Tábua"], ["delivery", "delivery", 3, 4, "Entrega"], ["bowl", "bowl", 4, 4, "Tigela"], ["shelf2", "shelf", 5, 4, "Apoio"],
    ["asm1", "asm", 2, 2, "Montagem"], ["shelf1", "shelf", 3, 2, "Apoio"], ["asm2", "asm", 4, 2, "Montagem"]
  ];
  var STATIONS = ST.map(function (s) { return { id: s[0], type: s[1], c: s[2], r: s[3], name: s[4], x: -3 + s[2], z: -2 + s[3] }; });
  var BY_ID = Object.create(null);
  STATIONS.forEach(function (s) { BY_ID[s.id] = s; });

  var ORIGINS = [{ x: -5.3, z: -3.4 }, { x: 5.3, z: -3.4 }, { x: -5.3, z: 3.4 }, { x: 5.3, z: 3.4 }];
  var SPAWN = { x: 0, z: 1 };
  var station = function (id) { return typeof id === "string" && BY_ID[id] ? BY_ID[id] : null; };
  var has = function (o, k) { return typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k); };

  // Colisao dentro da cozinha: retangulo externo e a ilha central.
  function clampLocal(x, z) {
    var R = CFG.radius, mx = 2.5 - R, mz = 1.5 - R, ix = 1.5 + R, iz = 0.5 + R;
    x = Math.max(-mx, Math.min(mx, x));
    z = Math.max(-mz, Math.min(mz, z));
    if (Math.abs(x) < ix && Math.abs(z) < iz) {
      var px = ix - Math.abs(x), pz = iz - Math.abs(z);
      if (pz <= px) z = z < 0 ? -iz : iz;
      else x = x < 0 ? -ix : ix;
    }
    return { x: x, z: z };
  }

  // estado inicial das estacoes de uma cozinha
  function newStations() {
    var st = {};
    STATIONS.forEach(function (s) {
      if (s.type === "sink" || s.type === "board" || s.type === "asm") st[s.id] = { item: null, left: null };
      else if (s.type === "bowl") st[s.id] = { items: [], left: null };
      else if (s.type === "pan" || s.type === "oven") st[s.id] = { items: [], cook: null };
      else if (s.type === "pot") st[s.id] = { items: [], cook: null, water: false, left: null };
      else if (s.type === "shelf") st[s.id] = { item: null };
    });
    return st;
  }

  // Estacao que o botao vai usar: a mais proxima do ponto a frente do cozinheiro, com desvantagem
  // para a que nao tem nada a fazer agora.
  function pickStation(kit, orders, lx, lz, yaw) {
    var fx = lx + Math.sin(yaw) * 0.3, fz = lz + Math.cos(yaw) * 0.3, best = null;
    STATIONS.forEach(function (s) {
      if (Math.hypot(lx - s.x, lz - s.z) > CFG.reach) return;
      var acts = actionsFor(kit, s.id, orders);
      var idle = !acts.length && !(kit.work && kit.work.s === s.id);
      var d = Math.hypot(fx - s.x, fz - s.z) + (idle ? 0.45 : 0);
      if (!best || d < best.d) best = { sid: s.id, acts: acts, d: d };
    });
    return best || { sid: null, acts: [] };
  }

  var phase = function (c) {
    if (!c) return null;
    return c.el < c.ms ? "raw" : c.el < c.ms + c.win ? "ready" : c.el < c.ms + c.win + c.burn ? "over" : "burnt";
  };

  var nameOf = function (it) {
    if (!it) return "";
    if (it.k === "prato" && it.d) return RECIPES[it.d].name;
    if (it.k === "prato" && it.c && it.c.length) return "Prato montando";
    if (it.k === "massa" && it.c && it.c.length) return "Pizza montando";
    if (it.k === "alga" && it.c && it.c.length) return "Sushi montando";
    return ITEMS[it.k] || it.k;
  };
  var cleanPlate = function (it) { return !!it && it.k === "prato" && !(it.c && it.c.length); };

  function subset(list, of) {
    var left = of.slice();
    return list.every(function (k) { var i = left.indexOf(k); if (i < 0) return false; left.splice(i, 1); return true; });
  }
  function dishOf(comps) {
    for (var id in RECIPES) if (RECIPES[id].plate.length === comps.length && subset(comps, RECIPES[id].plate)) return id;
    return null;
  }
  function canPlate(comps, k) {
    var next = comps.concat(k);
    return Object.keys(RECIPES).some(function (id) { return subset(next, RECIPES[id].plate); });
  }
  function bowlCombo(kinds) {
    return BOWL.filter(function (b) { return b.need.length === kinds.length && subset(kinds, b.need); })[0] || null;
  }
  var bowlAccepts = function (kinds, k) { return BOWL.some(function (b) { return subset(kinds.concat(k), b.need); }); };
  var panKey = function (items) { return items.map(function (i) { return i.k; }).sort().join("+"); };

  /* O que o botao pode fazer numa estacao. kit = estado da cozinha; orders = pedidos ativos do dono.
   * A primeira acao e a principal. O servidor so aceita uma acao que esteja nesta lista. */
  function actionsFor(kit, sid, orders) {
    var s = station(sid), out = [];
    if (!s || !kit) return out;
    var hands = kit.hands, free = hands.some(function (h) { return !h; }), st = kit.st[sid] || null;
    var working = kit.work && kit.work.s === sid;
    var add = function (a, l, k) { out.push({ a: a, l: l, k: k }); };
    var each = function (fn) { hands.forEach(function (it, i) { if (it) fn(it, i); }); };
    var take = function (it, verb) { if (free && it) add("take", (verb || "Pegar") + " " + nameOf(it).toLowerCase(), it.k); };
    if (working) return out;

    switch (s.type) {
      case "fridge":
      case "pantry":
        if (free) (s.type === "fridge" ? FRIDGE : PANTRY).forEach(function (k) { add("get:" + k, "Pegar " + ITEMS[k].toLowerCase(), k); });
        break;
      case "trash": {
        var list = [];
        each(function (it, i) { if (!cleanPlate(it) && it.k !== "prato_sujo") list.push([it.k === "prato" ? 1 : 0, it, i]); });
        list.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (e) { add("trash:" + e[2], "Jogar fora " + nameOf(e[1]).toLowerCase(), e[1].k); });
        break;
      }
      case "sink":
      case "board": {
        var map = s.type === "sink" ? WASH : CHOP, verb = s.type === "sink" ? "Lavar " : "Cortar ";
        if (!st.item) each(function (it, i) { if (has(map, it.k)) add("put:" + i, verb + (it.k === "prato_sujo" ? "o prato" : nameOf(it).toLowerCase()), it.k); });
        else if (st.left != null) { add("work", s.type === "sink" ? "Continuar lavando" : "Continuar cortando", st.item.k); take(st.item, "Tirar"); }
        else take(st.item);
        break;
      }
      case "clean":
        // quem chega com um prato limpo na mao quer guardar; pegar outro fica no segundo botao
        each(function (it, i) { if (cleanPlate(it)) add("put:" + i, "Guardar prato", "prato"); });
        if (kit.clean > 0 && free) add("take", "Pegar prato limpo", "prato");
        break;
      case "dirty":
        if (kit.dirty > 0 && free) add("take", "Pegar prato sujo", "prato_sujo");
        each(function (it, i) { if (it.k === "prato_sujo") add("put:" + i, "Deixar prato sujo", "prato_sujo"); });
        break;
      case "shelf":
        if (!st.item) each(function (it, i) { add("put:" + i, "Guardar " + nameOf(it).toLowerCase(), it.k); });
        else take(st.item);
        break;
      case "asm": {
        var b = st.item;
        if (!b) {
          each(function (it, i) { if (it.k === "prato" || it.k === "massa" || it.k === "alga" || has(SEASON, it.k)) add("put:" + i, "Colocar " + nameOf(it).toLowerCase(), it.k); });
          break;
        }
        if (st.left != null) { add("work", "Continuar enrolando", "rolo"); break; }
        var addv = function (it, i) { add("put:" + i, "Adicionar " + nameOf(it).toLowerCase(), it.k); };
        if (b.k === "prato") each(function (it, i) { if (it.k !== "prato" && it.k !== "prato_sujo" && canPlate(b.c || [], it.k)) addv(it, i); });
        else if (b.k === "massa") each(function (it, i) { if (PIZZA.indexOf(it.k) >= 0 && (b.c || []).indexOf(it.k) < 0) addv(it, i); });
        else if (b.k === "alga") {
          each(function (it, i) { if (SUSHI.indexOf(it.k) >= 0 && (b.c || []).indexOf(it.k) < 0) addv(it, i); });
          if ((b.c || []).length === SUSHI.length) add("roll", "Enrolar sushi", "rolo");
        } else if (has(SEASON, b.k)) each(function (it, i) { if (it.k === "tempero") add("put:" + i, "Temperar", "tempero"); });
        take(b);
        break;
      }
      case "bowl": {
        var its = st.items, kinds = its.map(function (i) { return i.k; });
        if (st.left != null) { add("work", "Continuar misturando", "massa_panqueca"); break; }
        if (its.length === 1 && (kinds[0] === "massa_panqueca" || kinds[0] === "massa_bolo")) { take(its[0]); break; }
        each(function (it, i) { if (bowlAccepts(kinds, it.k)) add("put:" + i, "Colocar " + nameOf(it).toLowerCase(), it.k); });
        var combo = bowlCombo(kinds);
        if (combo) add("mix", "Misturar " + ITEMS[combo.out].toLowerCase(), combo.out);
        if (its.length && free) add("takeback", "Tirar " + nameOf(its[its.length - 1]).toLowerCase(), its[its.length - 1].k);
        break;
      }
      case "pan":
      case "pot":
      case "oven": {
        var items = st.items, c = st.cook, ph = phase(c);
        if (ph === "burnt") { add("discard", "Jogar fora o queimado", "queimado"); break; }
        if (s.type === "pot") {
          if (st.left != null) { add("work", "Continuar enchendo", "agua"); break; }
          if (!st.water && !items.length) { add("fill", "Encher de água", "agua"); break; }
        }
        var accepts = s.type === "pan" ? PAN : s.type === "pot" ? POT : OVEN;
        if (!items.length) each(function (it, i) { if (accepts.indexOf(it.k) >= 0) add("put:" + i, (s.type === "oven" ? "Assar " : s.type === "pot" ? "Cozinhar " : "Fritar ") + nameOf(it).toLowerCase(), it.k); });
        else if (!c) {
          // esperando o segundo ingrediente (molho da frigideira ou batata+cenoura)
          var pair = s.type === "pan" ? ["tomate_cortado", "molho"] : ["batata_cortada", "cenoura_cortada"];
          var missing = pair[0] === items[0].k ? pair[1] : pair[0];
          each(function (it, i) { if (it.k === missing) add("put:" + i, "Juntar " + nameOf(it).toLowerCase(), it.k); });
          take(items[0], "Tirar");
        } else {
          var res = c.out;
          if (c.side === 1 && (ph === "ready" || ph === "over")) add("flip", "Virar a panqueca", "panqueca");
          else if (ph === "raw") {
            if (items.length === 1 && c.side !== 2 && free) add("take", "Tirar " + nameOf(items[0]).toLowerCase() + " (cru)", items[0].k);
          } else if (free) add("take", "Retirar " + ITEMS[res].toLowerCase(), res);
        }
        break;
      }
      case "delivery":
        each(function (it, i) {
          if (it.k === "prato" && it.d && (orders || []).some(function (o) { return o.r === it.d; })) add("deliver:" + i, "Entregar " + RECIPES[it.d].name, "prato");
        });
        break;
    }
    return out;
  }

  // Tudo que um item ja representa (ex.: tomate cortado tambem conta como "lavado").
  function implied(kind, into) {
    if (into[kind]) return into;
    into[kind] = true;
    (FROM[kind] || []).forEach(function (k) { implied(k, into); });
    return into;
  }
  function itemKinds(it) {
    var o = {};
    if (!it) return o;
    if (it.k !== "prato") implied(it.k, o);
    (it.c || []).forEach(function (k) { implied(k, o); });
    return o;
  }
  function kitchenItems(kit) {
    var list = kit.hands.filter(Boolean);
    Object.keys(kit.st).forEach(function (id) {
      var s = kit.st[id];
      if (s.item) list.push(s.item);
      if (s.items) list = list.concat(s.items);
    });
    return list;
  }
  // Progresso de cada pedido: cada item da cozinha conta para um pedido so (o mais urgente que precisa dele).
  function progress(orders, kit) {
    var items = kit ? kitchenItems(kit) : [], used = items.map(function () { return false; }), out = {};
    orders.slice().sort(function (a, b) { return a.due - b.due; }).forEach(function (o) {
      var rec = RECIPES[o.r], done = rec.steps.map(function () { return false; }), ready = false;
      items.forEach(function (it, i) {
        if (used[i]) return;
        if (it.k === "prato" && it.d === o.r && !ready) { ready = true; used[i] = true; done = done.map(function () { return true; }); }
      });
      items.forEach(function (it, i) {
        if (used[i] || ready || (it.k === "prato" && it.d)) return;
        var kinds = itemKinds(it), gave = false;
        rec.steps.forEach(function (s, n) { if (!done[n] && kinds[s[1]]) { done[n] = true; gave = true; } });
        if (gave) used[i] = true;
      });
      out[o.id] = { done: done, ready: ready };
    });
    return out;
  }

  function score(base, q, timeLeft, deadline) {
    var m = Math.max(0, Math.min(1, (q - 0.5) / 0.5)), t = Math.max(0, Math.min(1, deadline ? timeLeft / deadline : 0)), S = CFG.scoring;
    return Math.round(base * (0.5 + 0.5 * q)) + Math.round(S.qualityBonus * base * m) + Math.round(S.speedBonus * base * t * m);
  }

  // Desempate: pontos, pratos perfeitos, menos pedidos vencidos.
  function rank(rows) {
    var cmp = function (a, b) { return b.score - a.score || b.perfect - a.perfect || a.lost - b.lost; };
    return rows.slice().sort(cmp).map(function (r, i, l) {
      var first = i;
      while (first > 0 && cmp(l[first - 1], r) === 0) first--;
      return Object.assign({}, r, { rank: first + 1 });
    });
  }

  var api = {
    CFG: CFG, ITEMS: ITEMS, RECIPES: RECIPES, STATIONS: STATIONS, ORIGINS: ORIGINS, SPAWN: SPAWN, FRIDGE: FRIDGE, PANTRY: PANTRY,
    WASH: WASH, CHOP: CHOP, COOK: COOK, BOWL: BOWL, SEASON: SEASON, SUSHI: SUSHI, PIZZA: PIZZA,
    station: station, clampLocal: clampLocal, phase: phase, nameOf: nameOf, cleanPlate: cleanPlate, dishOf: dishOf, bowlCombo: bowlCombo, panKey: panKey,
    actionsFor: actionsFor, pickStation: pickStation, newStations: newStations, itemKinds: itemKinds, kitchenItems: kitchenItems, progress: progress, score: score, rank: rank
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PRCozinhaRules = api;
})(typeof window !== "undefined" ? window : this);

  }
});
var require_cozinha_game = __commonJS({
  "cozinha/game.js"(exports2, module) {
/* Campeonato de Cozinha — logica autoritativa da partida.
 * Segue a interface dos minigames do servidor: create(ctx) -> { blueprint, start, onState, onAction, tick, done, ranking, extra, snapshot }.
 * O cliente so pede acoes; ingredientes, equipamentos, tempos, pedidos, pontos e vitoria sao decididos aqui. */
"use strict";
var R = require_cozinha_rules();

var copy = function (v) { return JSON.parse(JSON.stringify(v)); };
function rng(a) {
  return function () {
    a |= 0; a = a + 1831565813 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function createKitchenGame(ctx) {
  var CFG = R.CFG, clock = ctx.now || Date.now, rnd = rng(ctx.seed | 0), opts = ctx.options || {};
  var durationMs = ctx.durationMs || CFG.matchMinutes * 60000;
  var startAt = 0, endAt = 0, last = 0, over = false, ev = null, plan = [];
  var kitchens = {}, players = {}, seq = [], dirtyK = {}, dirtyO = {};
  var ids = ctx.roster.map(function (r) { return r.id; });

  // ----- sequencia de pedidos (a mesma para todos) -----
  var shuffle = function (a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  var ALL = Object.keys(R.RECIPES);
  var byDiff = function (d) { return ALL.filter(function (id) { return R.RECIPES[id].diff === d; }); };
  var easy = shuffle(byDiff("facil")), medium = shuffle(byDiff("media"));
  seq.push(easy[0], medium[0], easy[1]);
  Array.prototype.push.apply(seq, shuffle(ALL.filter(function (id) { return seq.indexOf(id) < 0; })));
  function extend(n) {
    while (seq.length < n) {
      var bag;
      for (var tries = 0; tries < 30; tries++) {
        bag = shuffle(ALL.slice());
        if (seq.slice(-3).indexOf(bag[0]) < 0 && seq.slice(-2).indexOf(bag[1]) < 0 && seq.slice(-1).indexOf(bag[2]) < 0) break;
      }
      Array.prototype.push.apply(seq, bag);
    }
  }
  function nextRecipe(p, exclude) {
    var i = p.ptr;
    for (;; i++) { extend(i + 1); if (!p.used[i] && exclude.indexOf(seq[i]) < 0) break; }
    p.used[i] = true;
    while (p.used[p.ptr]) p.ptr++;
    return seq[i];
  }

  function newKitchen(slot) {
    return { slot: slot, hands: [null, null], st: R.newStations(), clean: CFG.plates, dirty: 0, returning: [], work: null, lastAct: -1e9 };
  }
  ctx.roster.forEach(function (r) {
    kitchens[r.id] = newKitchen(r.slot);
    players[r.id] = { orders: [], score: 0, done: 0, lost: 0, perfect: 0, used: [], ptr: 0, golden: null };
  });

  var orderUid = 1;
  function addOrder(pid, exclude, t) {
    var p = players[pid], active = p.orders.map(function (o) { return o.r; }).concat(exclude || []), r, sp = 0;
    if (p.golden && active.indexOf(p.golden) < 0) { r = p.golden; p.golden = null; sp = 1; }
    else r = nextRecipe(p, active);
    var rec = R.RECIPES[r], ms = CFG.deadline[rec.diff] * 1000;
    if (ev && ev.name === "rush") ms = Math.round(ms * CFG.events.rushDeadline);
    p.orders.push({ id: orderUid++, r: r, born: t, due: t + ms, pts: rec.pts, sp: sp });
    dirtyO[pid] = true;
  }

  // ----- envio -----
  function kitchenState(pid) {
    var k = kitchens[pid], dark = !!(ev && ev.name === "apagao"), st = copy(k.st);
    Object.keys(st).forEach(function (id) { if (st[id].cook) st[id].cook.run = !dark; });
    return { slot: k.slot, hands: copy(k.hands), st: st, clean: k.clean, dirty: k.dirty, work: k.work ? { s: k.work.s, left: Math.round(k.work.left), total: k.work.total } : null };
  }
  function playerState(pid) {
    var p = players[pid];
    return { orders: copy(p.orders), score: p.score, done: p.done, lost: p.lost, perfect: p.perfect };
  }
  function flush() {
    Object.keys(dirtyK).forEach(function (id) { ctx.emit("ck:k", { id: id, k: kitchenState(id), t: last }); });
    Object.keys(dirtyO).forEach(function (id) { ctx.emit("ck:o", { id: id, p: playerState(id), t: last }); });
    dirtyK = {}; dirtyO = {};
  }
  var fx = function (id, t, extra) { ctx.emit("ck:fx", Object.assign({ id: id, t: t }, extra || {})); };

  function localPos(pid) {
    var p = ctx.get(pid), o = R.ORIGINS[kitchens[pid].slot];
    return p ? { x: p.st.x - o.x, z: p.st.z - o.z, p: p } : null;
  }

  // ----- trabalho manual (lavar, cortar, misturar, enrolar, encher) -----
  function startWork(pid, sid, ms) {
    var k = kitchens[pid], at = localPos(pid);
    k.st[sid].left = ms;
    k.work = { s: sid, left: ms, total: ms, x: at.x, z: at.z };
  }
  function stopWork(pid) {
    var k = kitchens[pid];
    if (!k.work) return;
    k.st[k.work.s].left = Math.round(k.work.left);
    k.work = null;
    dirtyK[pid] = true;
  }
  var meanQ = function (list) { return list && list.length ? list.reduce(function (a, b) { return a + b; }, 0) / list.length : null; };
  function finishWork(pid) {
    var k = kitchens[pid], sid = k.work.s, s = R.station(sid), st = k.st[sid];
    k.work = null;
    st.left = null;
    if (s.type === "sink") {
      if (st.item.k === "prato_sujo") st.item = { k: "prato", c: [] };
      else st.item.k = R.WASH[st.item.k];
    } else if (s.type === "board") st.item.k = R.CHOP[st.item.k];
    else if (s.type === "bowl") st.items = [{ k: R.bowlCombo(st.items.map(function (i) { return i.k; })).out }];
    else if (s.type === "asm") {
      var q = meanQ(st.item.qs);
      st.item = q === null ? { k: "rolo" } : { k: "rolo", q: q };
    } else if (s.type === "pot") st.water = true;
    fx(pid, "feito", { s: sid });
    dirtyK[pid] = true;
  }

  function startCook(st) {
    var def = R.COOK[R.panKey(st.items)];
    if (!def) return;
    st.cook = { el: st.items.length === 1 && st.items[0].el || 0, ms: def[1], win: def[2], burn: def[3], out: def[0], side: def[0] === "panqueca" ? 1 : 0, q: 1 };
  }

  // ----- avanco do tempo -----
  function step(t) {
    if (over || !startAt || t <= last) return;
    var now = Math.min(t, endAt), dt = now - last;
    var dark = !!(ev && ev.name === "apagao");
    last = now;
    ids.forEach(function (pid) {
      var k = kitchens[pid], p = players[pid];
      if (k.work) {
        var at = localPos(pid);
        if (!at || !at.p.connected || Math.hypot(at.x - k.work.x, at.z - k.work.z) > CFG.workDrift) stopWork(pid);
        else {
          k.work.left -= dt;
          k.st[k.work.s].left = Math.max(1, Math.round(k.work.left));
          if (k.work.left <= 0) finishWork(pid);
        }
      }
      if (!dark) Object.keys(k.st).forEach(function (sid) {
        var c = k.st[sid].cook;
        if (!c) return;
        var before = R.phase(c);
        c.el += dt;
        var after = R.phase(c);
        if (before !== after) {
          fx(pid, after === "ready" ? "pronto" : after === "over" ? "passando" : "queimou", { s: sid });
          dirtyK[pid] = true;
        }
      });
      while (k.returning.length && k.returning[0] <= now) {
        k.returning.shift();
        k.dirty++;
        fx(pid, "prato_sujo");
        dirtyK[pid] = true;
      }
      var gone = p.orders.filter(function (o) { return o.due <= now; });
      if (gone.length) {
        var recipes = gone.map(function (o) { return o.r; });
        p.orders = p.orders.filter(function (o) { return gone.indexOf(o) < 0; });
        gone.forEach(function (o) {
          p.lost++;
          p.score = Math.max(0, p.score - CFG.scoring.expiredPenalty);
          fx(pid, "expirou", { r: o.r, pts: -CFG.scoring.expiredPenalty });
          if (now < endAt) addOrder(pid, recipes, now);
        });
        dirtyO[pid] = true;
      }
    });
    if (now >= endAt) { over = true; return; }
    if (ev && now >= ev.until) {
      ev = null;
      ctx.emit("ck:ev", { name: null });
      ids.forEach(function (id) { dirtyK[id] = true; });
    }
    if (plan.length && now >= plan[0].at) startEvent(plan.shift().name);
  }

  function startEvent(name) {
    var E = CFG.events, ms = name === "rush" ? E.rushMs : name === "sweets" ? E.sweetsMs : name === "apagao" ? E.blackoutMs : 8000;
    ev = { name: name, until: last + ms };
    if (name === "especial") {
      ev.r = ALL[Math.floor(rnd() * ALL.length)];
      ids.forEach(function (id) { players[id].golden = ev.r; });
    }
    ctx.emit("ck:ev", { name: name, ms: ms, r: ev.r || null });
    ids.forEach(function (id) { dirtyK[id] = true; });
    flush();
  }

  // ----- entrega -----
  function deliver(pid, i, now) {
    var k = kitchens[pid], p = players[pid], dish = k.hands[i];
    var order = p.orders.filter(function (o) { return o.r === dish.d; }).sort(function (a, b) { return a.due - b.due; })[0];
    var q = meanQ(dish.qs);
    if (q === null) q = 1;
    var pts = R.score(order.pts, q, order.due - now, order.due - order.born), E = CFG.events;
    var bonus = 0;
    if (order.sp) bonus += E.specialBonus;
    if (ev && ev.name === "rush") bonus += E.rushBonus;
    if (ev && ev.name === "sweets" && R.RECIPES[order.r].dessert) bonus += E.sweetsBonus;
    // o bonus de evento tambem depende da qualidade: comida ruim nao rende mais por causa do evento
    pts += Math.round(order.pts * bonus * Math.max(0, (q - 0.5) / 0.5));
    p.score += pts;
    p.done++;
    if (q === 1) p.perfect++;
    p.orders.splice(p.orders.indexOf(order), 1);
    k.hands[i] = null;
    k.returning.push(now + CFG.plateReturnMs);
    addOrder(pid, [order.r], now);
    fx(pid, "entregue", { r: order.r, pts: pts, perfect: q === 1 });
  }

  // ----- acoes do jogador -----
  function apply(pid, sid, a, now) {
    var k = kitchens[pid], s = R.station(sid), st = k.st[sid];
    var sep = a.indexOf(":"), verb = sep < 0 ? a : a.slice(0, sep), arg = sep < 0 ? "" : a.slice(sep + 1);
    var free = k.hands[0] ? 1 : 0, i = +arg, it = k.hands[i];
    stopWork(pid);
    if (verb === "get") k.hands[free] = { k: arg };
    else if (verb === "put") {
      k.hands[i] = null;
      switch (s.type) {
        case "sink": st.item = it; startWork(pid, sid, it.k === "prato_sujo" ? CFG.work.washPlate : CFG.work.wash); break;
        case "board": st.item = it; startWork(pid, sid, CFG.work.chop); break;
        case "clean": k.clean++; break;
        case "dirty": k.dirty++; break;
        case "shelf": st.item = it; break;
        case "bowl": st.items.push(it); break;
        case "pan":
        case "pot":
        case "oven": st.items.push(it); startCook(st); break;
        case "asm": {
          var base = st.item;
          if (!base) {
            st.item = it;
            if (it.k === "massa" || it.k === "alga") it.c = it.c || [];
          } else if (R.SEASON[base.k]) st.item = { k: R.SEASON[base.k] };
          else {
            base.c.push(it.k);
            if (it.q !== undefined) (base.qs || (base.qs = [])).push(it.q);
            if (base.k === "prato") {
              var d = R.dishOf(base.c);
              if (d) base.d = d;
            } else if (base.k === "massa" && base.c.length === R.PIZZA.length) st.item = { k: "pizza_crua" };
          }
          break;
        }
      }
    } else if (verb === "take") {
      if (s.type === "clean") { k.clean--; k.hands[free] = { k: "prato", c: [] }; }
      else if (s.type === "dirty") { k.dirty--; k.hands[free] = { k: "prato_sujo" }; }
      else if (st.items) {
        var c = st.cook, ph = R.phase(c);
        if (c && (ph === "ready" || ph === "over")) {
          k.hands[free] = { k: c.out, q: Math.min(c.q, ph === "ready" ? 1 : 0.5) };
          st.items = []; st.cook = null;
          if (s.type === "pot") st.water = false;
        } else {
          var raw = st.items.pop();
          if (c) { raw.el = c.el; st.cook = null; }
          k.hands[free] = raw;
        }
      } else { k.hands[free] = st.item; st.item = null; if (st.left !== undefined) st.left = null; }
    } else if (verb === "flip") {
      st.cook.q = R.phase(st.cook) === "ready" ? 1 : 0.5;
      st.cook.side = 2;
      st.cook.el = 0;
    } else if (verb === "mix") startWork(pid, sid, CFG.work.mix);
    else if (verb === "roll") startWork(pid, sid, CFG.work.roll);
    else if (verb === "fill") startWork(pid, sid, CFG.work.fill);
    else if (verb === "work") startWork(pid, sid, st.left);
    else if (verb === "takeback") k.hands[free] = st.items.pop();
    else if (verb === "trash") k.hands[i] = it.k === "prato" ? { k: "prato_sujo" } : null;
    else if (verb === "discard") { st.items = []; st.cook = null; if (s.type === "pot") st.water = false; }
    else if (verb === "deliver") deliver(pid, i, now);
    dirtyK[pid] = true;
  }

  var spawns = [0, 1, 2, 3].map(function (slot) { return { x: R.ORIGINS[slot].x + R.SPAWN.x, y: 0, z: R.ORIGINS[slot].z + R.SPAWN.z }; });

  return {
    blueprint: { type: "kitchen", durationMs: durationMs, kitchens: ctx.roster.map(function (r) { return { id: r.id, slot: r.slot }; }), spawns: spawns },
    start: function (now) {
      startAt = last = now;
      endAt = now + durationMs;
      ids.forEach(function (id) {
        for (var n = 0; n < CFG.orders; n++) addOrder(id, [], now);
        dirtyK[id] = true;
      });
      if (opts.events !== false && durationMs >= 90000) {
        var names = shuffle(["rush", "sweets", "especial", "apagao"]);
        plan = CFG.events.at.map(function (f, i) { return { at: now + Math.round(durationMs * f), name: names[i] }; });
      }
      flush();
      // a tela so sabe quando a partida acaba por este aviso: na contagem regressiva o fim ainda nao existe
      ctx.emit("ck:s", this.snapshot());
    },
    onState: function (p) {
      var k = kitchens[p.id];
      if (!k) return;
      var o = R.ORIGINS[k.slot], x = p.st.x - o.x, z = p.st.z - o.z, c = R.clampLocal(x, z);
      if (Math.hypot(c.x - x, c.z - z) > 0.35) ctx.teleport(p, { x: o.x + c.x, y: 0, z: o.z + c.z });
    },
    onAction: function (p, type, d) {
      if (!p || !kitchens[p.id]) return;
      var now = clock(), kit = kitchens[p.id];
      if (type === "sync") {
        if (startAt && now - (kit.lastSync || 0) >= 1000) { kit.lastSync = now; step(now); flush(); ctx.emitTo(p, "ck:s", this.snapshot()); }
        return;
      }
      if (type !== "do" || !d || typeof d.s !== "string" || typeof d.a !== "string") return;
      if (!startAt || now >= endAt) return;
      step(now);
      var k = kitchens[p.id], s = R.station(d.s);
      if (!s || over || now - k.lastAct < CFG.actionGapMs) return flush();
      var at = localPos(p.id);
      if (!at || Math.hypot(at.x - s.x, at.z - s.z) > CFG.reach + CFG.reachSlack) return flush();
      var allowed = R.actionsFor(k, d.s, players[p.id].orders).some(function (x) { return x.a === d.a; });
      if (allowed) {
        k.lastAct = now;
        apply(p.id, d.s, d.a, now);
      }
      flush();
    },
    tick: function (now) { step(now); flush(); },
    startEvent: startEvent,
    done: function () {
      return ids.every(function (id) { var p = ctx.get(id); return !(p && p.connected); });
    },
    ranking: function () {
      return R.rank(ids.map(function (id) {
        var p = players[id];
        return { id: id, score: p.score, perfect: p.perfect, lost: p.lost, done: p.done };
      })).map(function (r) { return { id: r.id, rank: r.rank, value: r.score, detail: { done: r.done, lost: r.lost, perfect: r.perfect } }; });
    },
    extra: function () { return { cozinha: true }; },
    snapshot: function () {
      var out = { t: last, endAt: endAt, kitchens: {}, players: {}, ev: ev ? { name: ev.name, ms: Math.max(0, ev.until - last), r: ev.r || null } : null };
      ids.forEach(function (id) { out.kitchens[id] = kitchenState(id); out.players[id] = playerState(id); });
      return out;
    }
  };
}

module.exports = { createKitchenGame: createKitchenGame };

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
          canAbort: true,
          round: this.round,
          totalRounds: this.totalRounds,
          pick: this.pick,
          kitchenMin: this.kitchenMin || require_cozinha_rules().CFG.matchMinutes,
          kitchenEvents: this.kitchenEvents !== false,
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
        if (require_cozinha_rules().CFG.matchOptions.includes(d.kitchenMin)) this.kitchenMin = d.kitchenMin;
        if (typeof d.kitchenEvents === "boolean") this.kitchenEvents = d.kitchenEvents;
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
          options: { events: this.kitchenEvents !== false },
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
          last,
          next: next && { id: next.id, name: next.name, desc: next.desc },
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
  act("match:abort", (room, p) => room.abort(p));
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
