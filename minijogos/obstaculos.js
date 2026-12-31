/* ============================================================================
   minijogos/obstaculos.js — Corrida de Obstáculos (dois mapas)

   TUDO deste minijogo está neste arquivo:
     PISTA       -> medidas do mapa novo (servidor e celular)
     SERVIDOR    -> escolha do mapa, empurrão, e as regras de cada mapa
     NAVEGADOR   -> MAPA NOVO e MAPA ANTIGO: cenário, obstáculos e colisões
     no final    -> arquivos embutidos (texto enorme): bandeiras 3D

   O anfitrião escolhe o mapa no painel "Modo de jogo" (opção Mapa). A escolha
   fica na sala e vai para todos os jogadores junto com a partida.

   MAPA NOVO (padrão), 120 s:
     largada -> barras giratórias -> buracos -> muros que deslizam
     -> ponte dos martelos -> esteira e batedores -> chegada
   MAPA ANTIGO, 100 s:
     40 plataformas redondas com barras, muros e pêndulos; checkpoint a cada 10
   ============================================================================ */
(function () {
var JOGO = { id: "obstaculos", ordem: 2, servidor: servidor, navegador: navegador, modelos: modelos };

// ================================= PISTA =================================
var MEIA = 7;                          // metade da largura (a pista tem 14 m)
var CHECKPOINTS = [50, 86, 122, 160];  // distância de cada checkpoint
var CHEGADA = 206;                     // distância da linha de chegada
var QUEDA_Y = -5;                      // abaixo disso o jogador caiu na gosma
var DURACAO_S = 120;                   // duração da rodada
var RECARGA_MS = 900;                  // tempo entre dois empurrões
var FORCA_EMPURRAO = 11;               // velocidade que o empurrão dá no rival

// mapa antigo
var DURACAO_ANTIGO_S = 100;            // duração da rodada
var DESC_ANTIGO = "Desvie de barras giratórias, muros e pêndulos até a chegada. Quem é atingido pode cair!";

// ================================ SERVIDOR ================================
function servidor(lda) {
  "use strict";
  var r1 = lda.r1, mulberry32 = lda.mulberry32;

  // mapa escolhido pelo anfitrião nesta sala ("novo" é o padrão)
  function mapaDaSala(room) { return room.obstaculosMapa === "antigo" ? "antigo" : "novo"; }

  // ---------- empurrão e trombada (valem nos dois mapas) ----------
  function acoesDeEmpurrao(ctx, prog) {
    function empurrar(p, dados) {
      var eu = prog[p.id], agora = Date.now();
      if (!eu || eu.t !== null || agora - eu.empurrou < RECARGA_MS - 100) return;
      eu.empurrou = agora;
      var ry = typeof dados.ry === "number" && isFinite(dados.ry) ? dados.ry : p.st.ry;
      var ids = Array.isArray(dados.ids) ? dados.ids.slice(0, 3) : [];
      ids.filter(function (id, i) { return ids.indexOf(id) === i; }).forEach(function (id) {
        var alvo = ctx.get(id), pr = prog[id];
        if (!alvo || !pr || id === p.id || pr.t !== null || !alvo.connected || agora - pr.renasceu < 1800) return;
        var dx = alvo.st.x - p.st.x, dz = alvo.st.z - p.st.z, dist = Math.hypot(dx, dz);
        if (dist > 4.5 || Math.abs(alvo.st.y - p.st.y) > 2.5) return; // folga para o atraso da internet
        var fx = Math.sin(ry) + (dist > 0.1 ? dx / dist : 0), fz = Math.cos(ry) + (dist > 0.1 ? dz / dist : 0), f = Math.hypot(fx, fz) || 1;
        ctx.emit("g:push", { to: id, by: p.id, vx: lda.r1(fx / f * FORCA_EMPURRAO), vz: lda.r1(fz / f * FORCA_EMPURRAO) });
      });
    }

    // trombada: quem vem correndo avisa; o rival sai do lugar (mais fraco que o botão)
    var trombadas = {};
    function trombada(p, dados) {
      var alvo = ctx.get(dados.id), eu = prog[p.id], pr = prog[dados.id], agora = Date.now(), par = p.id + ">" + dados.id;
      if (!alvo || !pr || !eu || dados.id === p.id || eu.t !== null || pr.t !== null || !alvo.connected) return;
      if (agora - (trombadas[par] || 0) < 400 || agora - pr.renasceu < 1800) return;
      if (Math.hypot(alvo.st.x - p.st.x, alvo.st.z - p.st.z) > 3.5 || Math.abs(alvo.st.y - p.st.y) > 2) return;
      var x = Number(dados.x) || 0, z = Number(dados.z) || 0, n = Math.hypot(x, z), f = Math.min(7.5, Math.max(3, Number(dados.f) || 0));
      if (!n) return;
      trombadas[par] = agora;
      ctx.emit("g:push", { to: alvo.id, by: p.id, vx: lda.r1(x / n * f), vz: lda.r1(z / n * f), leve: true });
    }

    return function (p, tipo, dados) {
      if (tipo === "push") empurrar(p, dados || {});
      else if (tipo === "bump") trombada(p, dados || {});
    };
  }

  // ---------- regras do mapa novo ----------
  function partidaNova(ctx) {
    var prog = {}, t0 = 0, total = CHECKPOINTS.length + 1;
    ctx.roster.forEach(function (r) { prog[r.id] = { cp: 0, t: null, falls: 0, empurrou: 0, renasceu: 0 }; });

    // onde cada um nasce (cp 0 = largada): os 4 lado a lado, bem no chão
    function lugar(cp, slot) {
      return { x: lda.r1((slot - 1.5) * 1.9), y: 0.1, z: cp ? CHECKPOINTS[cp - 1] + 1.6 : 0 };
    }

    return {
      blueprint: { type: "obstacles", mapa: "novo", checkpoints: CHECKPOINTS, finish: CHEGADA, spawns: [0, 1, 2, 3].map(function (s) { return lugar(0, s); }) },
      start: function (agora) { t0 = agora; },
      onState: function (p, st, agora) {
        var pr = prog[p.id];
        if (!pr || pr.t !== null) return;
        if (st.y < QUEDA_Y) {
          pr.falls++;
          pr.renasceu = agora;
          ctx.teleport(p, lugar(pr.cp, p.slot));
          ctx.emit("g:fall", { id: p.id, falls: pr.falls });
          return;
        }
        if (st.y < -1 || Math.abs(st.x) > MEIA + 1) return; // caindo não conta progresso
        while (pr.cp < CHECKPOINTS.length && st.z >= CHECKPOINTS[pr.cp]) {
          pr.cp++;
          ctx.emit("g:cp", { id: p.id, cp: pr.cp });
        }
        if (st.z >= CHEGADA) {
          pr.cp = total;
          pr.t = agora - t0;
          ctx.emit("g:finish", { id: p.id, t: pr.t });
        }
      },
      onAction: acoesDeEmpurrao(ctx, prog),
      tick: function () {},
      done: function () {
        return ctx.roster.every(function (r) { return prog[r.id].t !== null || !(ctx.get(r.id) && ctx.get(r.id).connected); });
      },
      ranking: function () {
        var lista = ctx.roster.map(function (r) {
          var j = ctx.get(r.id), pr = prog[r.id];
          return { id: r.id, t: pr.t, cp: pr.cp, falls: pr.falls, z: j ? j.st.z : 0 };
        });
        lista.sort(function (a, b) {
          if (a.t !== null && b.t !== null) return a.t - b.t;
          if (a.t !== null) return -1;
          if (b.t !== null) return 1;
          return b.cp - a.cp || b.z - a.z;
        });
        return lista.map(function (a, i) { return { id: a.id, rank: i + 1, value: a.t, detail: { cp: a.cp, falls: a.falls } }; });
      },
      snapshot: function () { return { progress: prog }; },
    };
  }

  // ---------- regras do mapa antigo ----------
  function partidaAntiga(ctx) {
    const { roster, seed, get, emit, teleport } = ctx;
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
      prog[r.id] = { cp: 0, t: null, falls: 0, empurrou: 0, renasceu: 0 };
    });
    let t0 = 0;
    return {
      // os obstaculos sao desenhados e aplicados no cliente a partir de plataformas + seed (o relogio do servidor sincroniza todos)
      blueprint: { type: "obstacles", mapa: "antigo", seed: Math.abs(seed | 0) % 2147483646 + 1, platforms: plats, checkpoints: cps, killDepth: 8, spawns: [0, 1, 2, 3].map((s) => spot(0, s)) },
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
          pr.renasceu = now;
          // Rede de segurança: se caiu de novo logo após o respawn (o ponto não "pegou"), usa o centro da plataforma, que é sempre chão.
          const again = now - (pr.tp || 0) < 5000;
          pr.tp = now;
          teleport(p, again ? center(cps[pr.cp]) : spot(cps[pr.cp], p.slot));
          emit("g:fall", { id: p.id, falls: pr.falls });
        }
      },
      onAction: acoesDeEmpurrao(ctx, prog),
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

  lda.register({
    id: "obstaculos",
    name: "Corrida de Obstáculos",
    desc: "Corra pela pista maluca até a chegada. Empurre os rivais e não caia na gosma!",
    visual: ["spinner", "#ffa94d", "Obstáculos"], // ícone, cor e rótulo no lobby
    durationMs: DURACAO_S * 1000,
    durationFor: function (room) {
      var s = mapaDaSala(room) === "antigo" ? DURACAO_ANTIGO_S : DURACAO_S;
      return Math.round(s * 1000 * lda.TIME_SCALE);
    },
    create: function (ctx) { return ctx.options.mapa === "antigo" ? partidaAntiga(ctx) : partidaNova(ctx); },
    // ----- opção "Mapa" no painel Modo de jogo (só o anfitrião muda) -----
    estado: function (room) { return { obstaculosMapa: mapaDaSala(room) }; },
    ajustar: function (room, d) {
      if (d.obstaculosMapa === "novo" || d.obstaculosMapa === "antigo") room.obstaculosMapa = d.obstaculosMapa;
    },
    opcoesDaRodada: function (room) { return { mapa: mapaDaSala(room) }; },
    opcoes: {
      grupos: [{ titulo: "Mapa", botoes: [
        { chave: "obstaculosMapa", valor: "novo", rotulo: "Novo" },
        { chave: "obstaculosMapa", valor: "antigo", rotulo: "Antigo" },
      ] }],
    },
  });
}

// ================================ NAVEGADOR ================================
// O celular monta o mapa que veio do servidor junto com a partida (o mesmo para todos).
function navegador(motor) {
  var novo = mapaNovo(motor), antigo = mapaAntigo(motor);
  return {
    montar: function (ctx) { return (ctx.blueprint.mapa === "antigo" ? antigo : novo).montar(ctx); },
  };
}

// =========================== MAPA NOVO (celular) ===========================
function mapaNovo(motor) {
  // ---------- montagem de formas 3D (juntam muitas peças num desenho só) ----------
  function Malha() { this.p = []; this.n = []; this.u = []; this.i = []; }
  Malha.prototype.ponto = function (x, y, z, nx, ny, nz, u, v) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v);
    return this.p.length / 3 - 1;
  };
  var FACES = [ // nome, direção para fora, eixo "direita", eixo "cima"
    ["+x", [1, 0, 0], [0, 0, -1], [0, 1, 0]], ["-x", [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    ["+y", [0, 1, 0], [1, 0, 0], [0, 0, -1]], ["-y", [0, -1, 0], [1, 0, 0], [0, 0, 1]],
    ["+z", [0, 0, 1], [1, 0, 0], [0, 1, 0]], ["-z", [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  // caixa com textura medida em metros (tam = quantos metros cada repetição ocupa)
  function caixa(m, cx, cy, cz, w, h, d, tam, faces) {
    var tu = tam.length ? tam[0] : tam, tv = tam.length ? tam[1] : tam, c = [cx, cy, cz], meio = [w / 2, h / 2, d / 2];
    FACES.forEach(function (f) {
      if (faces && faces.indexOf(f[0]) < 0) return;
      var n = f[1], a = f[2], b = f[3], base = m.p.length / 3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) {
        var q = [0, 1, 2].map(function (k) { return c[k] + (n[k] + a[k] * s[0] + b[k] * s[1]) * meio[k]; });
        m.ponto(q[0], q[1], q[2], n[0], n[1], n[2], (q[0] * a[0] + q[1] * a[1] + q[2] * a[2]) / tu, (q[0] * b[0] + q[1] * b[1] + q[2] * b[2]) / tv);
      });
      m.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
  }
  function girar(eixo, x, y, z) { return eixo === "x" ? [y, -x, z] : eixo === "z" ? [x, -z, y] : [x, y, z]; }
  // cilindro deitado ("x" ou "z") ou em pé ("y"); voltas = repetições da textura ao redor
  function cilindro(m, cx, cy, cz, r, comp, eixo, voltas, tam, lados) {
    lados = lados || 16;
    function p(x, y, z, nx, ny, nz, u, v) {
      var q = girar(eixo, x, y, z), k = girar(eixo, nx, ny, nz);
      return m.ponto(cx + q[0], cy + q[1], cz + q[2], k[0], k[1], k[2], u, v);
    }
    var base = m.p.length / 3, i, a, c, s;
    for (i = 0; i <= lados; i++) {
      a = i / lados * Math.PI * 2; c = Math.cos(a); s = -Math.sin(a);
      p(r * c, -comp / 2, r * s, c, 0, s, i / lados * voltas, 0);
      p(r * c, comp / 2, r * s, c, 0, s, i / lados * voltas, comp / tam);
    }
    for (i = 0; i < lados; i++) { var k = base + i * 2; m.i.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    [1, -1].forEach(function (lado) { // tampas
      var centro = p(0, lado * comp / 2, 0, 0, lado, 0, 0.5, 0.5), ini = m.p.length / 3;
      for (var j = 0; j <= lados; j++) {
        var t = j / lados * Math.PI * 2;
        p(r * Math.cos(t), lado * comp / 2, -r * Math.sin(t), 0, lado, 0, 0.5 + Math.cos(t) / 2, 0.5 + Math.sin(t) / 2);
      }
      for (j = 0; j < lados; j++) lado > 0 ? m.i.push(centro, ini + j, ini + j + 1) : m.i.push(centro, ini + j + 1, ini + j);
    });
  }
  function esfera(m, cx, cy, cz, r) {
    var S = 14, A = 9, base = m.p.length / 3, a, s;
    for (a = 0; a <= A; a++) {
      var f = a / A * Math.PI;
      for (s = 0; s <= S; s++) {
        var t = s / S * Math.PI * 2, nx = Math.sin(f) * Math.cos(t), ny = Math.cos(f), nz = -Math.sin(f) * Math.sin(t);
        m.ponto(cx + nx * r, cy + ny * r, cz + nz * r, nx, ny, nz, s / S * 2, 1 - a / A);
      }
    }
    for (a = 0; a < A; a++) for (s = 0; s < S; s++) {
      var i0 = base + a * (S + 1) + s, j0 = i0 + S + 1;
      m.i.push(j0, j0 + 1, i0 + 1, j0, i0 + 1, i0);
    }
  }

  async function montar(ctx) {
    var bp = ctx.blueprint, P = ctx.P, meuId = ctx.me, net = ctx.net, jogadores = ctx.players;
    var Perf = window.PRPerf, TOTAL = CHECKPOINTS.length + 1;
    var celular = !!(Perf && Perf.device && Perf.device.mobile);
    var mundo = new motor.Group(); ctx.root.add(mundo);
    var texturas = [], materiais = [], geometrias = [], desligar = [];

    // ------------------------------ texturas ------------------------------
    function textura(w, h, desenhar) {
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      desenhar(c.getContext("2d"), w, h);
      var t = new motor.CanvasTexture(c);
      t.colorSpace = motor.SRGB; t.wrapS = t.wrapT = 1000; /* repetir */ t.anisotropy = 4;
      texturas.push(t);
      return t;
    }
    function arredondado(x, a, b, w, h, r) {
      x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
      x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
    }
    function piso(c1, c2) {
      return textura(256, 256, function (x) {
        for (var i = 0; i < 4; i++) {
          var px = (i % 2) * 128, py = (i >> 1) * 128;
          x.fillStyle = i === 0 || i === 3 ? c1 : c2; x.fillRect(px, py, 128, 128);
          x.strokeStyle = "rgba(255,255,255,.28)"; x.lineWidth = 5; arredondado(x, px + 9, py + 9, 110, 110, 22); x.stroke();
          x.fillStyle = "rgba(255,255,255,.2)"; x.beginPath(); x.arc(px + 64, py + 64, 11, 0, 7); x.fill();
        }
      });
    }
    function listras(c1, c2) {
      return textura(128, 128, function (x) {
        x.fillStyle = c1; x.fillRect(0, 0, 128, 128); x.fillStyle = c2;
        for (var k = 0; k <= 256; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 32, 0); x.lineTo(k - 96, 128); x.lineTo(k - 128, 128); x.fill(); }
      });
    }
    function almofada(cor, claro) {
      return textura(256, 256, function (x) {
        x.fillStyle = cor; x.fillRect(0, 0, 256, 256);
        x.strokeStyle = claro; x.lineWidth = 12; arredondado(x, 14, 14, 228, 228, 40); x.stroke();
        x.lineWidth = 22; x.lineCap = "round"; x.lineJoin = "round";
        [96, 160].forEach(function (y) { x.beginPath(); x.moveTo(60, y + 20); x.lineTo(128, y - 24); x.lineTo(196, y + 20); x.stroke(); });
      });
    }
    function faixa(texto, fundo) {
      var t = textura(512, 128, function (x) {
        x.fillStyle = fundo; x.fillRect(0, 0, 512, 128); x.fillStyle = "#fff";
        for (var i = 0; i < 16; i++) { x.fillRect(i * 32, 0, 16, 14); x.fillRect(i * 32 + 16, 114, 16, 14); }
        x.font = '900 60px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
        x.textAlign = "center"; x.textBaseline = "middle"; x.lineWidth = 12; x.strokeStyle = "rgba(0,0,0,.45)";
        x.strokeText(texto, 256, 66, 480); x.fillText(texto, 256, 66, 480);
      });
      t.wrapS = t.wrapT = 1001; /* sem repetir */
      return t;
    }
    var TEX = {
      p0: piso("#5fd06f", "#4fbe60"), p1: piso("#62a4ff", "#4f92ee"), p2: piso("#ffcd4f", "#f4b934"),
      p3: piso("#46d1bf", "#36bdac"), p4: piso("#ab8cff", "#9774f0"), p5: piso("#ff9a57", "#f28540"),
      lado: listras("#3f4c92", "#35407d"),
      grade: listras("#ffffff", "#ff4d6d"),
      barra: listras("#ffffff", "#ff3b57"),
      perigo: listras("#ffd21f", "#2b2640"),
      poste: listras("#ffffff", "#3d8bff"),
      muro: almofada("#ff5c8a", "#ffd9e4"),
      muro2: almofada("#3d8bff", "#d6e8ff"),
      bola: listras("#ffd21f", "#ff8a1f"),
      chegada: textura(128, 128, function (x) { x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 128); x.fillStyle = "#222"; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64); }),
      esteira: textura(128, 128, function (x) {
        x.fillStyle = "#3c3a52"; x.fillRect(0, 0, 128, 128);
        x.strokeStyle = "#ffd21f"; x.lineWidth = 18; x.lineJoin = "miter";
        x.beginPath(); x.moveTo(24, 92); x.lineTo(64, 40); x.lineTo(104, 92); x.stroke();
      }),
      gosma: textura(256, 256, function (x) {
        x.fillStyle = "#ff5fa8"; x.fillRect(0, 0, 256, 256);
        [[40, 50, 26], [150, 30, 14], [200, 120, 32], [90, 150, 18], [40, 215, 20], [170, 215, 24], [115, 80, 10]].forEach(function (b) {
          x.fillStyle = "#ff86bf"; x.beginPath(); x.arc(b[0], b[1], b[2], 0, 7); x.fill();
          x.fillStyle = "#ffb3d6"; x.beginPath(); x.arc(b[0] - b[2] * 0.3, b[1] - b[2] * 0.3, b[2] * 0.3, 0, 7); x.fill();
        });
      }),
    };
    var MAT = {};
    function material(nome) {
      if (!MAT[nome]) { MAT[nome] = new motor.MeshStandardMaterial({ map: TEX[nome], roughness: 0.75, metalness: 0 }); materiais.push(MAT[nome]); }
      return MAT[nome];
    }
    function malhaPronta(m, mat, pai, sombra, recebe) {
      var g = new motor.BufferGeometry();
      g.setAttribute("position", new motor.BufferAttribute(new Float32Array(m.p), 3));
      g.setAttribute("normal", new motor.BufferAttribute(new Float32Array(m.n), 3));
      g.setAttribute("uv", new motor.BufferAttribute(new Float32Array(m.u), 2));
      g.setIndex(new motor.BufferAttribute(new Uint16Array(m.i), 1));
      g.computeBoundingSphere();
      geometrias.push(g);
      var o = new motor.Mesh(g, mat);
      o.castShadow = !!sombra; o.receiveShadow = recebe !== false;
      (pai || mundo).add(o);
      return o;
    }
    // peças paradas: juntadas por textura e por trecho de 40 m (o que está longe nem é desenhado)
    var fixos = {};
    function fixo(nome, z, sombra) {
      var k = nome + "|" + Math.floor(z / 40) + "|" + (sombra ? 1 : 0);
      return (fixos[k] || (fixos[k] = { m: new Malha(), nome: nome, sombra: sombra })).m;
    }
    // peças que se movem: cada obstáculo é um grupo próprio
    function movel(partes) {
      var g = new motor.Group(); mundo.add(g);
      var m = {};
      partes(function (nome) { return m[nome] || (m[nome] = new Malha()); });
      Object.keys(m).forEach(function (nome) { malhaPronta(m[nome], material(nome), g, true, false); });
      return g;
    }

    // ------------------------------ chão e grades ------------------------------
    var chao = [], grades = [[-7, 75], [82, 126], [158, 222]], muros = [], barras = [], martelos = [], batedores = [], faixas = [];
    function plataforma(x0, x1, z0, z1, tex) {
      chao.push({ x0: x0, x1: x1, z0: z0, z1: z1, y: 0 });
      // em pedaços de 10 m, para o recorte de cena funcionar
      for (var z = z0; z < z1 - 0.01; z += 10) {
        var f = Math.min(z1, z + 10), cz = (z + f) / 2, faces = ["+x", "-x", "-y"];
        if (z === z0) faces.push("-z");
        if (f === z1) faces.push("+z");
        caixa(fixo(tex, cz, false), (x0 + x1) / 2, -0.6, cz, x1 - x0, 1.2, f - z, 4, ["+y"]);
        caixa(fixo("lado", cz, false), (x0 + x1) / 2, -0.6, cz, x1 - x0, 1.2, f - z, 2, faces);
      }
    }
    function grade(z0, z1) { // boia comprida nas duas bordas
      for (var z = z0; z < z1 - 0.01; z += 10) {
        var f = Math.min(z1, z + 10);
        [-MEIA, MEIA].forEach(function (x) { cilindro(fixo("grade", (z + f) / 2, true), x, 0.3, (z + f) / 2, 0.4, f - z, "z", 1, 1.6, 10); });
      }
    }
    // trechos: largada, barras, buracos, muros, martelos, esteira/batedores, chegada
    plataforma(-7, 7, -7, 14, "p0"); grade(-7, 14);
    plataforma(-7, 7, 14, 48, "p1"); grade(14, 48);
    plataforma(-7, 7, 48, 62, "p2"); grade(48, 62);
    plataforma(-7, 7, 64.2, 69.4, "p2"); grade(64.2, 69.4);
    plataforma(-7, 7, 71.8, 75, "p2"); grade(71.8, 75);
    plataforma(-6.8, -2.6, 76.7, 80.3, "p3"); plataforma(-2.1, 2.1, 76.7, 80.3, "p5"); plataforma(2.6, 6.8, 76.7, 80.3, "p3");
    plataforma(-7, 7, 82, 126, "p3"); grade(82, 126);
    plataforma(-5, 5, 126, 158, "p4");
    plataforma(-7, 7, 158, 204.8, "p5"); grade(158, 222);
    plataforma(-7, 7, 204.8, 207.2, "chegada");
    plataforma(-7, 7, 207.2, 222, "p0");
    cilindro(fixo("grade", -7, true), 0, 0.3, -7, 0.4, 2 * MEIA, "x", 1, 1.6, 10);
    cilindro(fixo("grade", 222, true), 0, 0.3, 222, 0.4, 2 * MEIA, "x", 1, 1.6, 10);

    // bloco baixo: pode pular por cima ou ficar em cima
    function obstaculoBaixo(z, x0, x1, alto, fundo) {
      muros.push({ x: (x0 + x1) / 2, z: z, mx: (x1 - x0) / 2, mz: fundo / 2, topo: alto });
      chao.push({ x0: x0, x1: x1, z0: z - fundo / 2, z1: z + fundo / 2, y: alto, sobe: 0.3 });
      caixa(fixo("perigo", z, true), (x0 + x1) / 2, alto / 2, z, x1 - x0, alto, fundo, 1.5);
    }
    obstaculoBaixo(101.5, -6.6, 6.6, 0.7, 0.6);
    obstaculoBaixo(112.5, -6.6, 6.6, 0.7, 0.6);
    obstaculoBaixo(125.7, -7, -5.2, 0.9, 0.6); // proteções na entrada da ponte
    obstaculoBaixo(125.7, 5.2, 7, 0.9, 0.6);

    // ------------------------------ arcos (largada, checkpoints, chegada) ------------------------------
    function arco(z, texto, cor) {
      [-MEIA - 0.2, MEIA + 0.2].forEach(function (x) {
        cilindro(fixo("poste", z, true), x, 1.9, z, 0.32, 3.8, "y", 1, 1, 12);
        esfera(fixo("bola", z, true), x, 4.05, z, 0.45);
      });
      cilindro(fixo("poste", z, true), 0, 3.6, z, 0.13, 2 * MEIA + 0.4, "x", 1, 1, 8);
      var m = new Malha();
      caixa(m, 0, 0, 0, 7.2, 1.15, 0.02, 1, ["-z"]);
      // o texto usa a textura inteira uma vez só (de 0 a 1)
      for (var i = 0; i < m.u.length; i += 2) { m.u[i] = m.u[i] + 3.6; m.u[i] /= 7.2; m.u[i + 1] = m.u[i + 1] / 1.15 + 0.5; }
      var mat = new motor.MeshBasicMaterial({ map: faixa(texto, cor), transparent: true });
      materiais.push(mat);
      var o = malhaPronta(m, mat, mundo, false, false);
      o.position.set(0, 2.85, z);
      faixas.push({ z: z, mat: mat });
    }
    arco(5, "LARGADA", "#2f9e44");
    CHECKPOINTS.forEach(function (z, i) { arco(z, "CHECKPOINT " + (i + 1), "#f08c00"); });
    arco(CHEGADA, "CHEGADA", "#d6336c");

    // ------------------------------ trecho 1: barras giratórias ------------------------------
    [[23, 1.15, 0.4], [34.5, -1.35, 2.1], [44.8, 1.55, 4.0]].forEach(function (d) {
      var b = { z: d[0], w: d[1], fase: d[2], L: 5, cd: 0 };
      cilindro(fixo("poste", b.z, true), 0, 0.65, b.z, 0.7, 1.3, "y", 4, 1.3, 16);
      esfera(fixo("bola", b.z, true), 0, 1.45, b.z, 0.5);
      b.g = movel(function (m) {
        cilindro(m("barra"), 0, 0.48, 0, 0.3, 2 * b.L, "x", 1, 1.3, 10);
        esfera(m("bola"), b.L, 0.48, 0, 0.42); esfera(m("bola"), -b.L, 0.48, 0, 0.42);
      });
      b.g.position.z = b.z;
      barras.push(b);
    });

    // ------------------------------ trecho 3: muros que deslizam ------------------------------
    function muroMovel(z, base, meia, amp, om, fase, tex) {
      var w = { x: base, z: z, mx: meia, mz: 0.45, topo: 2.6, base: base, amp: amp, om: om, fase: fase };
      w.g = movel(function (m) {
        caixa(m(tex), 0, 1.3, 0, 2 * meia, 2.6, 0.9, [2 * meia / Math.round(meia), 2.6], ["+z", "-z"]);
        caixa(m("grade"), 0, 1.3, 0, 2 * meia, 2.6, 0.9, 1.3, ["+x", "-x", "+y"]);
      });
      w.g.position.set(base, 0, z);
      muros.push(w);
    }
    muroMovel(95, 0, 2.6, 3.2, 1.1, 0, "muro");
    muroMovel(107, -3.3, 1.6, 1.6, 1.4, 0, "muro2");
    muroMovel(107, 3.3, 1.6, 1.6, 1.4, Math.PI, "muro2");
    muroMovel(117, 0, 2.6, 3.2, 1.3, Math.PI, "muro");

    // ------------------------------ trecho 4: ponte dos martelos ------------------------------
    [[133, 1.7, 0], [142, 1.9, 2.2], [151, 2.1, 4.1]].forEach(function (d) {
      var h = { z: d[0], om: d[1], fase: d[2], alto: 5.9, L: 4.7, A: 1.05, cd: 0 };
      [-6.3, 6.3].forEach(function (x) { cilindro(fixo("poste", h.z, true), x, 0.2, h.z, 0.34, 12, "y", 2, 2, 10); });
      cilindro(fixo("perigo", h.z, true), 0, h.alto + 0.2, h.z, 0.26, 13.2, "x", 1, 1.5, 10);
      h.g = movel(function (m) {
        cilindro(m("poste"), 0, -h.L / 2, 0, 0.15, h.L, "y", 1, 1, 8);
        cilindro(m("muro"), 0, -h.L, 0, 0.8, 1.7, "x", 3, 1.7, 18);
        cilindro(m("perigo"), 0, -h.L, 0, 0.86, 0.34, "x", 4, 0.7, 18);
      });
      h.g.position.set(0, h.alto, h.z);
      martelos.push(h);
    });

    // ------------------------------ trecho 5: esteira e batedores ------------------------------
    var esteira = { x0: -4.2, x1: 4.2, z0: 164.5, z1: 177.5, v: -2.8 };
    var mEsteira = new Malha();
    caixa(mEsteira, 0, 0, (esteira.z0 + esteira.z1) / 2, esteira.x1 - esteira.x0, 0.04, esteira.z1 - esteira.z0, 2.1, ["+y"]);
    malhaPronta(mEsteira, material("esteira"), mundo, false, true).position.y = 0.005;
    [[-3.4, 182], [3.4, 182], [0, 187], [-4.6, 191.5], [4.6, 191.5], [-2, 196.5], [2.4, 196.5]].forEach(function (d) {
      var b = { x: d[0], z: d[1], r: 0.8, pulo: 0, cd: 0 };
      b.g = movel(function (m) {
        cilindro(m("grade"), 0, 0.7, 0, b.r, 1.4, "y", 5, 1.4, 18);
        cilindro(m("bola"), 0, 1.5, 0, b.r + 0.12, 0.22, "y", 4, 0.5, 18);
        esfera(m("barra"), 0, 1.7, 0, 0.34);
      });
      b.g.position.set(b.x, 0, b.z);
      batedores.push(b);
    });

    Object.keys(fixos).forEach(function (k) { var f = fixos[k]; malhaPronta(f.m, material(f.nome), mundo, f.sombra, true); });

    // ------------------------------ gosma lá embaixo ------------------------------
    var mGosma = new Malha();
    caixa(mGosma, 0, -0.01, 105, 170, 0.02, 340, 12, ["+y"]);
    var matGosma = new motor.MeshBasicMaterial({ map: TEX.gosma });
    materiais.push(matGosma);
    malhaPronta(mGosma, matGosma, mundo, false, false).position.y = -5.8;

    // ------------------------------ paisagem (modelos 3D do jogo) ------------------------------
    var enfeites = new motor.Group(); mundo.add(enfeites);
    var pendentes = [];
    var NOMES = ["trees_A_medium", "tree_single_A", "trees_B_small", "tree_single_B", "rock_single_A", "trees_A_small", "tent"];
    for (var i = 0; i < 22; i++) {
      var lado = i % 2 ? -1 : 1, ex = lado * (15 + (i * 7) % 9), ez = i * 11.5 - 8, ey = -1.6 - (i * 5) % 3;
      pendentes.push(motor.peca(enfeites, "hex_grass", ex, ez, 3.2 + (i % 3) * 0.6, 0, false, ey));
      pendentes.push(motor.peca(enfeites, NOMES[i % NOMES.length], ex + lado * 0.4, ez, 2.8, i * 1.7, false, ey));
    }
    // bandeirinhas nos checkpoints e na chegada
    CHECKPOINTS.concat(CHEGADA).forEach(function (z, i) {
      var nome = i < CHECKPOINTS.length ? "flag_yellow" : "flag_green";
      [-5.9, 5.9].forEach(function (x) { pendentes.push(motor.peca(enfeites, nome, x, z + 0.3, 6, Math.PI / 2, true, 0)); });
    });
    pendentes.push(motor.peca(enfeites, "flag_red", -5.9, 5, 6, Math.PI / 2, true, 0));
    pendentes.push(motor.peca(enfeites, "flag_blue", 5.9, 5, 6, Math.PI / 2, true, 0));
    for (i = 0; i < 18; i++) {
      pendentes.push(motor.peca(mundo, i % 2 ? "cloud_small" : "cloud_big", (i % 2 ? -1 : 1) * (20 + (i * 7) % 14), i * 15 - 15, 3.5, 0, false, -1 + (i * 5) % 11)
        .then(function (nuvem) { nuvem && motor.semSombra(nuvem); }));
    }
    await Promise.all(pendentes);
    Perf.batch(enfeites, { cell: 40 });

    // ------------------------------ chão que o motor enxerga ------------------------------
    ctx.setGround(function (x, z, y) {
      var alto = -Infinity;
      for (var i = 0; i < chao.length; i++) {
        var c = chao[i];
        if (c.y <= alto || c.y > y + (c.sobe || 0.55)) continue;
        if (x >= c.x0 - 0.15 && x <= c.x1 + 0.15 && z >= c.z0 - 0.15 && z <= c.z1 + 0.15) alto = c.y;
      }
      return alto;
    });

    // ------------------------------ câmera um pouco mais aberta ------------------------------
    var orbita = motor.cameraOrbita, pitchAntes = orbita.pitch;
    orbita.pitch = 0.46;

    // ------------------------------ estado do meu jogador ------------------------------
    var emp = { x: 0, z: 0 };       // embalo de pancada/empurrão (vai freando sozinho)
    var tonto = 0, escudo = 0, recarga = 0, gesto = 0, avisou = false, vivo = true;
    var rivais = {}, fora = {}, chegou = {};

    function som(nome) { if (window.PartyRushAudio) window.PartyRushAudio.play(nome); }
    function vibrar(ms) { try { window.PRC && window.PRC.vibrate && navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }
    function apelido(id) { var j = jogadores.filter(function (p) { return p.id === id; })[0]; return j ? j.nick : "Rival"; }

    function atingir(dx, dz, forca, sobe, trava) {
      var eu = motor.jogadorLocal;
      emp.x = dx * forca; emp.z = dz * forca;
      P.vx = P.vz = 0; P.vy = sobe; P.grounded = false; P.coyote = 0; P.buf = 0;
      tonto = trava; P.lock = Math.max(P.lock, trava); gesto = 0;
      if (eu) eu.set("hit", true);
      motor.efeitos.emit("collect", { x: P.x, y: P.y + 0.9, z: P.z }, { color: "#ff6b6b" });
      som("hit"); vibrar(45);
    }

    // botão de ação (E / F no PC): empurra quem estiver na frente
    function empurrar() {
      if (recarga > 0 || tonto > 0) return;
      var eu = motor.jogadorLocal, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), ids = [];
      recarga = RECARGA_MS / 1000; gesto = 0.35; P.actT = 0.35;
      emp.x += fx * 3; emp.z += fz * 3; // pequena investida
      if (eu) eu.set("interact", true);
      motor.jogadoresRemotos.forEach(function (o, id) {
        if (chegou[id] || fora[id]) return;
        var q = o.ch.group.position, dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz);
        if (d < 2.3 && Math.abs(q.y - P.y) < 1.4 && (d < 0.8 || (dx * fx + dz * fz) / d > 0.25)) ids.push(id);
      });
      som("punch"); vibrar(15);
      motor.efeitos.emit("dust", { x: P.x + fx, y: P.y + 0.6, z: P.z + fz });
      if (ids.length) net.emit("g:action", { type: "push", data: { ids: ids, ry: Math.round(Math.atan2(fx, fz) * 100) / 100 } });
    }

    desligar.push(net.on("g:push", function (d) {
      if (!vivo) return;
      if (d.to === meuId) {
        if (escudo > 0 || P.fin) return;
        if (d.leve) { // trombada: só desliza um pouco, sem ficar tonto
          emp.x = d.vx; emp.z = d.vz; som("punch"); vibrar(20);
          motor.efeitos.emit("dust", { x: P.x, y: P.y + 0.7, z: P.z });
          return;
        }
        var v = Math.hypot(d.vx, d.vz) || 1;
        atingir(d.vx / v, d.vz / v, v, 4.5, 0.35);
        motor.aviso(apelido(d.by) + " te empurrou!");
      } else {
        var alvo = motor.jogadoresRemotos.get(d.to);
        if (alvo) { motor.efeitos.emit("dust", alvo.ch.group.position); som("punch"); }
      }
    }));
    desligar.push(net.on("g:respawn", function () { emp.x = emp.z = 0; tonto = 0; escudo = 1.8; gesto = 0; }));
    desligar.push(net.on("room:state", function (s) {
      (s.players || []).forEach(function (p) { fora[p.id] = p.connected === false; });
    }));

    // parede/bloco: empurra para fora pelo lado mais curto
    function solido(x, z, mx, mz) {
      var ox = P.x - x, oz = P.z - z, px = mx + 0.4 - Math.abs(ox), pz = mz + 0.4 - Math.abs(oz);
      if (px <= 0 || pz <= 0) return;
      if (px < pz) { P.x += (ox < 0 ? -px : px); P.vx = 0; emp.x = 0; }
      else { P.z += (oz < 0 ? -pz : pz); P.vz = 0; emp.z = 0; }
    }

    // outros jogadores: corpo sólido; quem vem com velocidade avisa o servidor para empurrar o outro
    function trombar(dt) {
      motor.jogadoresRemotos.forEach(function (o, id) {
        rivais[id] = Math.max(0, (rivais[id] || 0) - dt);
        if (chegou[id] || fora[id] || escudo > 0) return;
        var q = o.ch.group.position, dx = P.x - q.x, dz = P.z - q.z, d = Math.hypot(dx, dz);
        if (d >= 0.95 || Math.abs(P.y - q.y) > 1.3) return;
        var nx = d > 0.001 ? dx / d : (meuId < id ? 1 : -1), nz = d > 0.001 ? dz / d : 0;
        P.x += nx * (0.95 - d) * 0.6; P.z += nz * (0.95 - d) * 0.6;
        var impacto = -((P.vx + emp.x) * nx + (P.vz + emp.z) * nz); // velocidade com que fui para cima dele
        if (impacto > 3 && !rivais[id]) {
          rivais[id] = 0.45;
          net.emit("g:action", { type: "bump", data: { id: id, x: Math.round(-nx * 100) / 100, z: Math.round(-nz * 100) / 100, f: Math.round(impacto * 10) / 10 } });
          emp.x = nx * 1.5; emp.z = nz * 1.5; // um tranco para trás em quem bateu
          som("punch"); motor.efeitos.emit("dust", { x: (P.x + q.x) / 2, y: P.y + 0.7, z: (P.z + q.z) / 2 });
        }
        var vn = P.vx * nx + P.vz * nz;
        if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; }
      });
    }

    // ------------------------------ placar e eventos ------------------------------
    var E = {}, chegadas = 0;
    jogadores.forEach(function (p) {
      var s = ctx.snapshot && ctx.snapshot.progress && ctx.snapshot.progress[p.id];
      E[p.id] = { cp: s ? s.cp : 0, t: s ? s.t : null };
      if (E[p.id].t !== null) { chegadas++; chegou[p.id] = true; }
    });
    function nota(id) { return E[id].t !== null ? 1000 - E[id].t / 1000 : E[id].cp; }
    function placar() {
      motor.placar.rows(jogadores.slice().sort(function (a, b) { return nota(b.id) - nota(a.id); }).map(function (p) {
        return { nick: p.nick, color: p.color, val: E[p.id].t !== null ? '<s class="ic ic-flag"></s>' : E[p.id].cp + "/" + TOTAL };
      }));
    }
    placar();
    if (E[meuId] && E[meuId].t !== null) ctx.lockLocal("win");

    function evento(nome, d) {
      if (!E[d.id]) return;
      var meu = d.id === meuId;
      if (nome === "g:cp") {
        E[d.id].cp = d.cp; placar();
        if (meu) { motor.aviso("Checkpoint " + d.cp + " salvo!"); som("checkpoint"); motor.efeitos.emit("checkpoint", P); }
      } else if (nome === "g:fall") {
        if (meu) { motor.aviso("Caiu na gosma! Voltando ao checkpoint"); som("fall"); }
      } else if (nome === "g:finish") {
        E[d.id].cp = TOTAL; E[d.id].t = d.t; chegou[d.id] = true; chegadas++; placar();
        if (meu) {
          motor.aviso(chegadas + "º lugar! " + (d.t / 1000).toFixed(1) + " s", "flag");
          som("finish"); ctx.lockLocal("win"); emp.x = emp.z = 0;
          motor.efeitos.emit("checkpoint", P);
          motor.efeitos.emit("confetti", null, { count: 70 });
        }
      }
    }

    // ------------------------------ a cada quadro ------------------------------
    function atualizar(dt) {
      var t = net.serverNow() / 1000; // mesmo relógio para todos: obstáculos iguais em todo aparelho
      var cam = motor.camera, fov = ((window.PRC && window.PRC.fov) || 38) + 8;
      if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }

      TEX.esteira.offset.y = -((t * -esteira.v / 2.1) % 1);
      TEX.gosma.offset.x = (t * 0.02) % 1; TEX.gosma.offset.y = (t * 0.013) % 1;
      barras.forEach(function (b) { b.ang = b.w * t + b.fase; b.g.rotation.y = -b.ang; });
      martelos.forEach(function (h) { h.ang = h.A * Math.sin(h.om * t + h.fase); h.g.rotation.z = h.ang; });
      muros.forEach(function (w) { if (w.g) { w.x = w.base + w.amp * Math.sin(w.om * t + w.fase); w.g.position.x = w.x; } });
      batedores.forEach(function (b) {
        if (b.pulo > 0) { b.pulo = Math.max(0, b.pulo - dt * 4); b.g.scale.set(1 + b.pulo * 0.25, 1 - b.pulo * 0.15, 1 + b.pulo * 0.25); }
      });
      faixas.forEach(function (f) { f.mat.opacity = P.z > f.z - 1 && P.z < f.z + 7 ? 0.18 : 1; }); // não tapa a visão

      var eu = motor.jogadorLocal;
      if (!eu) return;
      P.onAct = empurrar;
      var valendo = ctx.isActive() && !P.fin;
      if (valendo && !avisou) {
        avisou = true;
        motor.aviso(celular ? "Botão de ação empurra os rivais!" : "Espaço pula · E empurra os rivais");
      }
      recarga = Math.max(0, recarga - dt); escudo = Math.max(0, escudo - dt);
      if (gesto > 0) { gesto -= dt; if (gesto <= 0) P.want = ""; }
      if (tonto > 0) {
        tonto -= dt;
        if (tonto > 0) { P.lock = Math.max(P.lock, tonto); if (eu.state !== "hit") eu.set("hit"); }
        else P.want = "";
      }

      if (valendo) {
        if (P.grounded && P.y < 0.3 && P.x > esteira.x0 && P.x < esteira.x1 && P.z > esteira.z0 && P.z < esteira.z1) P.z += esteira.v * dt;
        if (emp.x || emp.z) {
          P.x += emp.x * dt; P.z += emp.z * dt;
          var freio = Math.exp(-4.5 * dt); emp.x *= freio; emp.z *= freio;
          if (Math.hypot(emp.x, emp.z) < 0.2) emp.x = emp.z = 0;
        }
        trombar(dt);

        barras.forEach(function (b) {
          b.cd = Math.max(0, b.cd - dt);
          if (Math.abs(P.z - b.z) > 7) return;
          var ux = Math.cos(b.ang), uz = Math.sin(b.ang), rx = P.x, rz = P.z - b.z, ao = rx * ux + rz * uz, fora2 = -rx * uz + rz * ux;
          if (b.cd <= 0 && P.y < 0.75 && P.y > -0.5 && Math.abs(ao) < b.L + 0.35 && Math.abs(fora2) < 0.62) {
            var s = (b.w * ao < 0 ? -1 : 1);
            b.cd = 0.8;
            atingir(-uz * s, ux * s, Math.min(9, 5.5 + Math.abs(b.w * ao) * 0.6), 6, 0.35);
          }
          var d = Math.hypot(rx, rz); // o miolo é sólido
          if (d < 1.1 && d > 0.001 && P.y < 1.2) { P.x += rx / d * (1.1 - d); P.z += rz / d * (1.1 - d); }
        });

        muros.forEach(function (w) { if (P.y < w.topo - 0.25 && P.y > -0.8) solido(w.x, w.z, w.mx, w.mz); });

        martelos.forEach(function (h) {
          h.cd = Math.max(0, h.cd - dt);
          var hx = h.L * Math.sin(h.ang), hy = h.alto - h.L * Math.cos(h.ang);
          if (h.cd <= 0 && Math.abs(P.z - h.z) < 1.1 && Math.abs(P.x - hx) < 1.15 && P.y < hy + 0.75 && P.y + 1.4 > hy - 0.75) {
            h.cd = 1;
            atingir(Math.cos(h.om * t + h.fase) < 0 ? -1 : 1, 0, 9, 5.5, 0.4);
          }
        });

        batedores.forEach(function (b) {
          b.cd = Math.max(0, b.cd - dt);
          var dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), mn = b.r + 0.4;
          if (d >= mn || d < 0.001 || P.y > 1.6) return;
          P.x = b.x + dx / d * mn; P.z = b.z + dz / d * mn;
          if (b.cd <= 0) { // joga para o lado, para ninguém ficar quicando de frente no mesmo batedor
            var lx = dx / d + (dx < 0 ? -0.8 : 0.8), lz = dz / d * 0.6, n = Math.hypot(lx, lz) || 1;
            b.cd = 0.4; b.pulo = 1; atingir(lx / n, lz / n, 7.5, 4, 0.2);
          }
        });
      }

      // bordas: boias dos lados e nas pontas da pista
      if (P.y > -0.5) {
        for (var i = 0; i < grades.length; i++) {
          if (P.z < grades[i][0] || P.z > grades[i][1]) continue;
          var lim = MEIA - 0.65;
          if (P.x > lim) { P.x = lim; if (P.vx > 0) P.vx = 0; if (emp.x > 0) emp.x = 0; }
          else if (P.x < -lim) { P.x = -lim; if (P.vx < 0) P.vx = 0; if (emp.x < 0) emp.x = 0; }
          break;
        }
        if (P.z < -6.3) { P.z = -6.3; if (P.vz < 0) P.vz = 0; }
        if (P.z > 221.3) { P.z = 221.3; if (P.vz > 0) P.vz = 0; }
      }
      eu.group.position.set(P.x, P.y, P.z);
    }

    return {
      info: { checkpoints: bp.checkpoints, finish: bp.finish },
      update: atualizar,
      event: evento,
      dispose: function () {
        vivo = false;
        desligar.forEach(function (f) { f(); });
        delete P.onAct;
        P.want = "";
        orbita.pitch = pitchAntes;
        var cam = motor.camera;
        cam.fov = (window.PRC && window.PRC.fov) || 38;
        cam.updateProjectionMatrix();
        ctx.root.remove(mundo);
        Perf.disposeTree(mundo);
        geometrias.forEach(function (g) { g.dispose(); });
        materiais.forEach(function (m) { m.dispose(); });
        texturas.forEach(function (x) { x.dispose(); });
        motor.placar.clear();
      },
    };
  }

  return { montar: montar };
}

// ========================== MAPA ANTIGO (celular) ==========================
function mapaAntigo(motor) {
  // Peças do motor 3D e dos personagens usadas aqui (os nomes curtos são os do código original)
  var $t = motor.aviso,
    Be = motor.Matrix4,
    En = motor.InstancedMesh,
    Et = motor.efeitos,
    It = motor.Mesh,
    Os = motor.PlaneGeometry,
    Qt = motor.MeshBasicMaterial,
    Ri = motor.peca,
    U = motor.Vector3,
    Us = motor.CanvasTexture,
    Wd = motor.OctahedronGeometry,
    _t = motor.som,
    ba = motor.MeshStandardMaterial,
    bp = motor.semSombra,
    ch = motor.BoxGeometry,
    dt = motor.SRGB,
    ti = motor.Quaternion,
    wh = motor.hexagono,
    xt = motor.Group,
    yr = motor.placar;
// ---------- base de pista (a mesma ideia da Corrida nas Alturas) ----------
function wS() {
  let e = document.createElement("canvas");
  ((e.width = 128), (e.height = 32));
  let t = e.getContext("2d");
  for (let r = 0; r < 16; r++) for (let a = 0; a < 4; a++) ((t.fillStyle = (r + a) % 2 ? "#222" : "#fff"), t.fillRect(r * 8, a * 8, 8, 8));
  let i = new Us(e);
  return ((i.colorSpace = dt), new It(new Os(5.2, 1.3).rotateX(-Math.PI / 2), new Qt({ map: i })));
}
async function RS({ root: e, blueprint: t, snapshot: i, players: r, me: a, P: n, setGround: s, lockLocal: o }) {
  let l = t.platforms,
    h = t.checkpoints,
    c = h.length - 1,
    d = new xt();
  e.add(d);
  let u = await wh(),
    p = PRPerf.inst(new En(u.geometry, u.material, l.length)),
    _ = new Be(),
    M = new ti(),
    g = new U(),
    f = new U();
  (l.forEach((m, T) => p.setMatrixAt(T, _.compose(g.set(m.x, m.y, m.z), M, f.set(m.r, 1.4, m.r)).multiply(u.matrixWorld))),
    (p.castShadow = p.receiveShadow = !0),
    (p.frustumCulled = !1),
    d.add(p));
  for (let [m, T] of h.entries()) {
    let A = l[T];
    if ((Ri(d, m === c ? "flag_green" : "flag_yellow", A.x + A.r * 0.6, A.z, 1.8, 0, !0, A.y), m === c)) {
      Ri(d, "flag_green", A.x - A.r * 0.6, A.z, 1.8, 0, !0, A.y);
      let F = wS();
      ((F.userData.own = 1), F.position.set(A.x, A.y + 0.03, A.z - 0.6), d.add(F));
    }
  }
  let y = l[l.length - 1];
  for (let m = 0; m < 16; m++) {
    let T = await Ri(
      d,
      m % 2 ? "cloud_small" : "cloud_big",
      (m % 2 ? -1 : 1) * (9 + ((m * 7) % 14)),
      (m / 16) * (y.z + 30) - 10,
      3,
      0,
      !1,
      -6 + ((m * 5) % 22),
    );
    T && bp(T);
  }
  (PRPerf.batch(d, { cell: 32 }),
    s((m, T, A) => {
      let F = -1 / 0;
      for (let q = 0, n = l.length; q < n; q++) {
        let P = l[q];
        P.y <= A + 0.5 && P.y > F && Math.abs(T - P.z) <= P.r * 1.16 && bS(m - P.x, T - P.z, P.r) && (F = P.y);
      }
      return F;
    }));
  let E = {},
    S = 0;
  r.forEach((m) => {
    ((E[m.id] = (i && i.progress && i.progress[m.id]) || { cp: 0, t: null, falls: 0 }), E[m.id].t !== null && S++);
  });
  let b = (m) => (E[m].t !== null ? 1e3 - E[m].t / 1e3 : 0) + E[m].cp * 10,
    R = () =>
      yr.rows(
        r
          .map((m) => ({ ...m, val: E[m.id].t !== null ? '<s class="ic ic-flag"></s>' : `${E[m.id].cp}/${c}` }))
          .sort((m, T) => b(T.id) - b(m.id)),
      );
  return (
    R(),
    {
      info: { platforms: l, cps: h },
      update() {},
      event(m, T) {
        E[T.id] &&
          (m === "g:cp"
            ? ((E[T.id].cp = T.cp), R(), T.id === a && ($t(`Checkpoint ${T.cp}/${c}`), _t.play("checkpoint"), Et.emit("checkpoint", n)))
            : m === "g:fall"
              ? T.id === a && ($t("Caiu! Voltando ao checkpoint"), _t.play("fall"))
              : m === "g:finish" &&
                ((E[T.id].t = T.t),
                S++,
                R(),
                T.id === a &&
                  ($t(`${S}º lugar! ${(T.t / 1e3).toFixed(1)} s`, "flag"), _t.play("finish"), o("win"), Et.emit("checkpoint", n))));
      },
      dispose() {
        (e.remove(d), PRPerf.disposeTree(d), yr.clear());
      },
    }
  );
}
var bS;
bS = (e, t, i) => {
  let r = Math.abs(e),
    a = Math.abs(t);
  return r <= i && r * 0.5 + a * 0.866 <= i;
};

/* ===== Minigame: Corrida de Obstaculos (estilo Fall Guys) ===== */
var OBM={build:OBbuild};
function OBrng(s){return()=>(s=s*16807%2147483647)/2147483647}
function OBmat(c){return new ba({color:c,flatShading:!0,roughness:.5})}
function OBtex(txt,bg){
  let c=document.createElement("canvas");c.width=512;c.height=128;let x=c.getContext("2d");
  x.fillStyle=bg;x.fillRect(0,0,512,128);
  x.fillStyle="#fff";for(let i=0;i<16;i++){x.fillRect(i*32,0,16,12);x.fillRect(i*32+16,116,16,12)}
  x.font='900 62px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';x.textAlign="center";x.textBaseline="middle";
  x.lineWidth=10;x.strokeStyle="rgba(0,0,0,.45)";x.strokeText(txt,256,68);x.fillStyle="#fff";x.fillText(txt,256,68);
  let t=new Us(c);t.colorSpace=dt;return t}
async function OBbuild(a){
  let base=await RS(a),root=a.root,bp=a.blueprint,net=a.net,act=a.isActive;
  let pl=bp.platforms,cps=new Set(bp.checkpoints),n=pl.length,rnd=OBrng(bp.seed||n*97+13);
  let g=new xt;root.add(g);let dg=new xt;g.add(dg);
  let geos=[],extra=[],M={red:OBmat(0xff4d5e),white:OBmat(0xf6f1e7),yellow:OBmat(0xffc83d),blue:OBmat(0x3d8bff),dark:OBmat(0x3a3550)};
  let box=(w,h,d,m,x,y,z,par)=>{let k=new ch(w,h,d);geos.push(k);let o=new It(k,M[m]);o.position.set(x,y,z);o.castShadow=o.receiveShadow=!0;(par||g).add(o);return o};
  let ballG=new Wd(.5,2);geos.push(ballG);
  let obs=[],decor=[],big=0;
  for(let i=1;i<n-1;i++){
    let P=pl[i];if(cps.has(i))continue;
    let N=pl[i+1],dx=N.x-P.x,dz=N.z-P.z,dl=Math.hypot(dx,dz)||1;dx/=dl;dz/=dl;
    let p={x:dz,z:-dx},d={x:dx,z:dz},ry=Math.atan2(dx,dz);
    let kind=P.r>=2.4?["s","w","p"][big++%3]:(P.r>=1.7&&i%8===2?"p":null);
    if(!kind)continue;
    let o={k:kind,P,p,d,y0:P.y,ph:rnd()*6.283};
    if(kind==="s"){
      let L=Math.min(P.r*.9,3.4),h=new xt,sg=6,sl=2*L/sg;h.position.set(P.x,P.y,P.z);g.add(h);
      for(let s=0;s<sg;s++)box(sl,.5,.32,s%2?"white":"red",-L+sl*(s+.5),.5,0,h);
      box(.7,.9,.7,"dark",0,.45,0,h);box(.5,.25,.5,"yellow",0,1,0,h);
      PRPerf.mergeGroup(h,geos);Object.assign(o,{h,L,w:(i%2?1:-1)*(1.15+.3*(i%3))});
    }else if(kind==="w"){
      let gr=new xt,A=Math.min(P.r-1.1,3);gr.position.set(P.x,P.y,P.z);gr.rotation.y=ry;g.add(gr);
      box(2*A+2.2,.1,.9,"dark",0,.05,0,gr);
      let wl=new xt;gr.add(wl);
      box(2,1.1,.5,"red",0,.55,0,wl);box(2.04,.22,.54,"white",0,1.05,0,wl);box(2.04,.22,.54,"white",0,.3,0,wl);box(.5,1.3,.6,"yellow",0,.65,0,wl);PRPerf.mergeGroup(wl,geos);
      Object.assign(o,{wl,A,om:1.5+.2*(i%3)});
    }else{
      let gr=new xt,Lr=2.8,hb=Lr+.7,pw=Math.min(P.r*.95,3.4);gr.position.set(P.x,P.y,P.z);gr.rotation.y=ry;g.add(gr);
      box(.34,hb+.35,.34,"dark",-pw,(hb+.35)/2,0,gr);box(.34,hb+.35,.34,"dark",pw,(hb+.35)/2,0,gr);
      box(2*pw+.4,.3,.3,"blue",0,hb,0,gr);PRPerf.mergeGroup(gr,geos);
      let pv=new xt;pv.position.y=hb;gr.add(pv);
      box(.14,Lr,.14,"dark",0,-Lr/2,0,pv);
      let b=new It(ballG,M.yellow);b.position.y=-Lr;b.castShadow=!0;pv.add(b);
      Object.assign(o,{pv,Lr,hb,A:.95,om:1.7+.15*(i%3)});
    }
    obs.push(o);
    if(P.r>=2.4)decor.push(Ri(dg,rnd()<.5?"barrel":"crate_A_big",P.x+p.x*P.r*.78*(i%2?1:-1),P.z+p.z*P.r*.78*(i%2?1:-1),1.25,rnd()*6.283,!0,P.y));
  }
  // arco de chegada
  let F=pl[n-1],aw=Math.min(F.r*.85,3.2),ah=4.2,arch=new xt;arch.position.set(F.x,F.y,F.z+.4);g.add(arch);
  box(.38,ah,.38,"red",-aw,ah/2,0,arch);box(.38,ah,.38,"red",aw,ah/2,0,arch);box(2*aw+.8,.5,.5,"yellow",0,ah,0,arch);PRPerf.mergeGroup(arch,geos);
  let bt=OBtex("CHEGADA","#d6336c"),bm=new Qt({map:bt,side:2}),bg=new Os(2*aw,.9);geos.push(bg);extra.push(bt,bm);
  let bn=new It(bg,bm);bn.position.set(0,ah-.7,0);bn.rotation.y=Math.PI;arch.add(bn);
  decor.push(Ri(dg,"flag_red",F.x-aw-.9,F.z+.4,1.8,0,!0,F.y),Ri(dg,"flag_blue",F.x+aw+.9,F.z+.4,1.8,0,!0,F.y));
  await Promise.all(decor);PRPerf.batch(dg,{cell:32});
  let cd=0,clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
  return{
    info:base.info,event:base.event,
    update(dt,Pl){
      base.update(dt,Pl);
      let t=net.serverNow()/1000,can=act()&&!Pl.fin&&Pl.lock<=0;cd=Math.max(0,cd-dt);can=can&&cd<=0;
      let hit=(hx,hz,sp,vy)=>{let l=Math.hypot(hx,hz)||1;Pl.vx=hx/l*sp;Pl.vz=hz/l*sp;Pl.vy=vy;Pl.grounded=!1;Pl.coyote=0;Pl.buf=0;Pl.lock=.5;cd=.9;
        Et.emit("collect",{x:Pl.x,y:Pl.y+.9,z:Pl.z},{color:"#ff6b6b"});_t.play("hit")};
      for(let oi=0,on=obs.length;oi<on;oi++){let o=obs[oi];
        let P=o.P,ddx=P.x-Pl.x,ddz=P.z-Pl.z;if(ddx*ddx+ddz*ddz>8100)continue;   // além de 90 m (fora da neblina e da câmera): sem animação nem colisão

        if(o.k==="s"){
          let th=o.w*t+o.ph;o.h.rotation.y=-th;if(!can)continue;
          let rx=Pl.x-P.x,rz=Pl.z-P.z,ux=Math.cos(th),uz=Math.sin(th),al=rx*ux+rz*uz,ac=-rx*uz+rz*ux;
          if(Math.abs(al)<o.L+.15&&Math.abs(ac)<.58&&Pl.y<o.y0+.85&&Pl.y+1.5>o.y0+.2){let sg=Math.sign(o.w*(al||1));hit(-uz*sg,ux*sg,clamp(6+Math.abs(o.w*al)*1.6,6.5,10.5),6.8)}
        }else if(o.k==="w"){
          let q=o.om*t+o.ph,off=o.A*Math.sin(q);o.wl.position.x=off;if(!can)continue;
          let rx=Pl.x-(P.x+o.p.x*off),rz=Pl.z-(P.z+o.p.z*off),aa=rx*o.p.x+rz*o.p.z,bb=rx*o.d.x+rz*o.d.z;
          if(Math.abs(aa)<1.36&&Math.abs(bb)<.61&&Pl.y<o.y0+1.15&&Pl.y+1.5>o.y0){let s=Math.sign(Math.cos(q))||1;hit(o.p.x*s,o.p.z*s,8.5,5.2)}
        }else{
          let q=o.om*t+o.ph,ph=o.A*Math.sin(q);o.pv.rotation.z=ph;if(!can)continue;
          let lx=o.Lr*Math.sin(ph),by=P.y+o.hb-o.Lr*Math.cos(ph),bx=P.x+o.p.x*lx,bz=P.z+o.p.z*lx;
          let s0=Pl.y+.25,s1=Pl.y+1.35,dy=by<s0?by-s0:by>s1?by-s1:0;
          if(Math.hypot(Pl.x-bx,Pl.z-bz,dy)<.86){let s=Math.sign(Math.cos(q))||1;hit(o.p.x*s,o.p.z*s,9,5.5)}
        }
      }
    },
    dispose(){base.dispose();root.remove(g);PRPerf.disposeTree(g);geos.forEach(k=>k.dispose());Object.values(M).forEach(k=>k.dispose());extra.forEach(k=>k.dispose())}
  }
}

  // mapa como era + o empurrão do mapa novo
  async function montar(ctx) {
    var desc = document.getElementById("gdesc"); // texto da contagem: o deste mapa (não tem gosma)
    if (desc) desc.textContent = DESC_ANTIGO;
    var mapa = await OBbuild(ctx), emp = empurraoNoAntigo(motor, ctx);
    return {
      info: mapa.info,
      update: function (dt, P) { mapa.update(dt, P); emp.update(dt); },
      event: function (nome, d) { mapa.event(nome, d); emp.event(nome, d); },
      dispose: function () { emp.dispose(); mapa.dispose(); },
    };
  }

  return { montar: montar };
}

// ---------- empurrão e trombada no mapa antigo (as mesmas regras do mapa novo) ----------
function empurraoNoAntigo(motor, ctx) {
  var P = ctx.P, meuId = ctx.me, net = ctx.net, jogadores = ctx.players, desligar = [];
  var celular = !!(window.PRPerf && window.PRPerf.device && window.PRPerf.device.mobile);
  var emp = { x: 0, z: 0 };       // embalo do empurrão (vai freando sozinho)
  var tonto = 0, escudo = 0, recarga = 0, gesto = 0, avisou = false, vivo = true;
  var rivais = {}, fora = {}, chegou = {};
  var antes = ctx.snapshot && ctx.snapshot.progress; // quem voltou para a partida
  jogadores.forEach(function (p) { if (antes && antes[p.id] && antes[p.id].t !== null) chegou[p.id] = true; });

  function som(nome) { if (window.PartyRushAudio) window.PartyRushAudio.play(nome); }
  function vibrar(ms) { try { window.PRC && window.PRC.vibrate && navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }
  function apelido(id) { var j = jogadores.filter(function (p) { return p.id === id; })[0]; return j ? j.nick : "Rival"; }

  function atingir(dx, dz, forca, sobe, trava) {
    var eu = motor.jogadorLocal;
    emp.x = dx * forca; emp.z = dz * forca;
    P.vx = P.vz = 0; P.vy = sobe; P.grounded = false; P.coyote = 0; P.buf = 0;
    tonto = trava; P.lock = Math.max(P.lock, trava); gesto = 0;
    if (eu) eu.set("hit", true);
    motor.efeitos.emit("collect", { x: P.x, y: P.y + 0.9, z: P.z }, { color: "#ff6b6b" });
    som("hit"); vibrar(45);
  }

  // botão de ação (E / F no PC): empurra quem estiver na frente
  function empurrar() {
    if (recarga > 0 || tonto > 0) return;
    var eu = motor.jogadorLocal, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), ids = [];
    recarga = RECARGA_MS / 1000; gesto = 0.35; P.actT = 0.35;
    emp.x += fx * 3; emp.z += fz * 3; // pequena investida
    if (eu) eu.set("interact", true);
    motor.jogadoresRemotos.forEach(function (o, id) {
      if (chegou[id] || fora[id]) return;
      var q = o.ch.group.position, dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz);
      if (d < 2.3 && Math.abs(q.y - P.y) < 1.4 && (d < 0.8 || (dx * fx + dz * fz) / d > 0.25)) ids.push(id);
    });
    som("punch"); vibrar(15);
    motor.efeitos.emit("dust", { x: P.x + fx, y: P.y + 0.6, z: P.z + fz });
    if (ids.length) net.emit("g:action", { type: "push", data: { ids: ids, ry: Math.round(Math.atan2(fx, fz) * 100) / 100 } });
  }

  desligar.push(net.on("g:push", function (d) {
    if (!vivo) return;
    if (d.to === meuId) {
      if (escudo > 0 || P.fin) return;
      if (d.leve) { // trombada: só desliza um pouco, sem ficar tonto
        emp.x = d.vx; emp.z = d.vz; som("punch"); vibrar(20);
        motor.efeitos.emit("dust", { x: P.x, y: P.y + 0.7, z: P.z });
        return;
      }
      var v = Math.hypot(d.vx, d.vz) || 1;
      atingir(d.vx / v, d.vz / v, v, 4.5, 0.35);
      motor.aviso(apelido(d.by) + " te empurrou!");
    } else {
      var alvo = motor.jogadoresRemotos.get(d.to);
      if (alvo) { motor.efeitos.emit("dust", alvo.ch.group.position); som("punch"); }
    }
  }));
  desligar.push(net.on("g:respawn", function () { emp.x = emp.z = 0; tonto = 0; escudo = 1.8; gesto = 0; }));
  desligar.push(net.on("room:state", function (s) {
    (s.players || []).forEach(function (p) { fora[p.id] = p.connected === false; });
  }));

  // outros jogadores: corpo sólido; quem vem com velocidade avisa o servidor para empurrar o outro
  function trombar(dt) {
    motor.jogadoresRemotos.forEach(function (o, id) {
      rivais[id] = Math.max(0, (rivais[id] || 0) - dt);
      if (chegou[id] || fora[id] || escudo > 0) return;
      var q = o.ch.group.position, dx = P.x - q.x, dz = P.z - q.z, d = Math.hypot(dx, dz);
      if (d >= 0.95 || Math.abs(P.y - q.y) > 1.3) return;
      var nx = d > 0.001 ? dx / d : (meuId < id ? 1 : -1), nz = d > 0.001 ? dz / d : 0;
      P.x += nx * (0.95 - d) * 0.6; P.z += nz * (0.95 - d) * 0.6;
      var impacto = -((P.vx + emp.x) * nx + (P.vz + emp.z) * nz); // velocidade com que fui para cima dele
      if (impacto > 3 && !rivais[id]) {
        rivais[id] = 0.45;
        net.emit("g:action", { type: "bump", data: { id: id, x: Math.round(-nx * 100) / 100, z: Math.round(-nz * 100) / 100, f: Math.round(impacto * 10) / 10 } });
        emp.x = nx * 1.5; emp.z = nz * 1.5; // um tranco para trás em quem bateu
        som("punch"); motor.efeitos.emit("dust", { x: (P.x + q.x) / 2, y: P.y + 0.7, z: (P.z + q.z) / 2 });
      }
      var vn = P.vx * nx + P.vz * nz;
      if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; }
    });
  }

  return {
    update: function (dt) {
      var eu = motor.jogadorLocal;
      if (!eu) return;
      P.onAct = empurrar;
      var valendo = ctx.isActive() && !P.fin;
      if (valendo && !avisou) {
        avisou = true;
        motor.aviso(celular ? "Botão de ação empurra os rivais!" : "Espaço pula · E empurra os rivais");
      }
      recarga = Math.max(0, recarga - dt); escudo = Math.max(0, escudo - dt);
      if (gesto > 0) { gesto -= dt; if (gesto <= 0) P.want = ""; }
      if (tonto > 0) {
        tonto -= dt;
        if (tonto > 0) { P.lock = Math.max(P.lock, tonto); if (eu.state !== "hit") eu.set("hit"); }
        else P.want = "";
      }
      if (!valendo) return;
      if (emp.x || emp.z) {
        P.x += emp.x * dt; P.z += emp.z * dt;
        var freio = Math.exp(-4.5 * dt); emp.x *= freio; emp.z *= freio;
        if (Math.hypot(emp.x, emp.z) < 0.2) emp.x = emp.z = 0;
      }
      trombar(dt);
      eu.group.position.set(P.x, P.y, P.z);
    },
    event: function (nome, d) {
      if (nome !== "g:finish") return;
      chegou[d.id] = true;
      if (d.id === meuId) emp.x = emp.z = 0;
    },
    dispose: function () {
      vivo = false;
      desligar.forEach(function (f) { f(); });
      delete P.onAct;
      P.want = "";
    },
  };
}

// ============================ ARQUIVOS EMBUTIDOS ============================
function modelos() {
  return {
"assets/models/world/flag_green.bin": "2XyzPAAAAADYfLO82XyzPAAAAADYfLO82XyzPAAAAADYfLO82XyzPAAAAADWfLM82XyzPAAAAADWfLM82XyzPAAAAADWfLM813yzvAAAAADYfLM813yzvAAAAADYfLM813yzvAAAAADYfLM82nyzvAAAAADWfLO82nyzvAAAAADWfLO82nyzvAAAAADWfLO8zWiTPKAQjj7OaJO8zWiTPKAQjj7OaJO8zWiTPKAQjj7OaJO8zWiTPKAQjj7IaJM8zWiTPKAQjj7IaJM8zWiTPKAQjj7IaJM8y2iTvKAQjj7MaJM8y2iTvKAQjj7MaJM8y2iTvKAQjj7MaJM8z2iTvKAQjj7MaJO8z2iTvKAQjj7MaJO8z2iTvKAQjj7MaJO8aE8RvIDSGT6akIK8aE8RvIDSGT6akIK8aE8RvLS7hT6akIK8aE8RvLS7hT6akIK8AFCrtfikUj6c4He+AFCrtfikUj6c4He+AFCrtfikUj6c4He+AFCrtfikUj6c4He+skQRPIDSGT6akIK8skQRPIDSGT6akIK8skQRPLS7hT6akIK8skQRPLS7hT6akIK86iImPDDMgD6bWLW96iImPDDMgD6bWLW9gFvkPDDMgD6cWLW9gFvkPDDMgD6cWLW9clvkPJCxIz6bWLW9clvkPJCxIz6bWLW9yiImPJCxIz6cWLW9yiImPJCxIz6cWLW9EtokPARzgz5CKGa9EtokPARzgz5CKGa9FrfjPARzgz5EKGa9FrfjPARzgz5EKGa9B7fjPOhjHj5CKGa9B7fjPOhjHj5CKGa99NkkPOhjHj5FKGa99NkkPOhjHj5FKGa9CUfevDihbj50XC2+CUfevDihbj50XC2+BJo1vDihbj50XC2+BJo1vDihbj50XC2+Apo1vLioNj50XC2+Apo1vLioNj50XC2+CkfevLioNj50XC2+CkfevLioNj50XC2+R9jOvADpYz6K702+R9jOvADpYz6K702+guNcvADpYz6K702+guNcvADpYz6K702+gONcvPhgQT6K702+gONcvPhgQT6K702+SNjOvPhgQT6K702+SNjOvPhgQT6K702+ezhPP7w5MT57OE8/vDkxPns4Tz+8OTE+ezhPP7w5MT57OE8/vDkxPns4Tz+8OTE+MzhOP7w5MT4zOE4/vDkxPjM4Tj+8OTE+MzhOP7w5MT4zOE4/vDkxPjM4Tj+8OTE+ezhPPyCOtDx7OE8/EEdaPXs4Tz8QR1o9ezhPPyCOtDx7OE8/EEdaPXs4Tz8QR1o9MzhOPyCOtDwzOE4/EEdaPTM4Tj8QR1o9MzhOPyCOtDwzOE4/EEdaPTM4Tj8QR1o9e7nTPuStaT97udM+5K11P3u50z4WC0w/e7nTPhYLWD9cZ/Q+fdxUP1xn9D593GA/XGf0Pn3cYD9cZ/Q+fdxsP3u50z7krWk/e7nTPuStdT97udM+FgtMP3u50z4WC1g/wDfePj+TTT/AN94+P5NdP8A33j4/k00/wDfePj+TUT/AN94+uiVgP8A33j66JXQ/wDfeProlbD/AN94+uiV0P6qK2T6QwEw/qorZPpDAYD+qitk+kMBMP6qK2T6QwFQ/qorZPmv4ZD+qitk+a/h0P6qK2T5r+HA/qorZPmv4dD8s4+k+tIRQPyzj6T60hFQ/LOPpPrSEUD8s4+k+tIRkPyzj6T5ING0/LOPpPkg0cT8s4+k+SDRdPyzj6T5INHE/DnzuPpIuUj8OfO4+ki5aPw587j6SLlI/DnzuPpIuYj8OfO4+aIpnPw587j5oim8/DnzuPmiKXz8OfO4+aIpvP4Awy7NAMmc8efl/vwAAAAAAAIC/AAAAgHn5fz9MMmc8AAAAgAAAAAAAAIC/AAAAgGJkGDRUMmc8efl/P3n5fz9MMmc8AAAAgHn5f79KMmc8rXUHNAAAAAAAAIC/AAAAgGJkGDRUMmc8efl/P3n5f79KMmc8rXUHNIAwy7NAMmc8efl/vwAAAAAAAIC/AAAAgMitKbQAAIA/AAAAgIAwy7NAMmc8efl/v3n5fz9MMmc8AAAAgMitKbQAAIA/AAAAgGJkGDRUMmc8efl/P3n5fz9MMmc8AAAAgMitKbQAAIA/AAAAgHn5f79KMmc8rXUHNGJkGDRUMmc8efl/P8itKbQAAIA/AAAAgHn5f79KMmc8rXUHNIAwy7NAMmc8efl/v86oZ7/NGBE0+OXZvmEHLjU4cX6/wJXhvQAAAAA9cX4/P5Thvc6oZ7/NGBE0+OXZvgAAAADsuWw/3ObCvhzsWb8AAAAAvVUGv/kqcz8AAAAARhGgPgAAAAD9uWy/iebCvs6oZz8A6AO09uXZPmEHLjU4cX6/wJXhvQAAAAA9cX4/P5Thvc6oZz8A6AO09uXZPgAAAADuGHs/lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_green.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfZ3JlZW4iCiAgICAgICAgfQogICAgXSwKICAgICJtYXRlcmlhbHMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInBick1ldGFsbGljUm91Z2huZXNzIiA6IHsKICAgICAgICAgICAgICAgICJiYXNlQ29sb3JUZXh0dXJlIiA6IHsKICAgICAgICAgICAgICAgICAgICAiaW5kZXgiIDogMAogICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICJtZXRhbGxpY0ZhY3RvciIgOiAwLAogICAgICAgICAgICAgICAgInJvdWdobmVzc0ZhY3RvciIgOiAwLjUKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIF0sCiAgICAibWVzaGVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJmbGFnX2dyZWVuIiwKICAgICAgICAgICAgInByaW1pdGl2ZXMiIDogWwogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICJhdHRyaWJ1dGVzIiA6IHsKICAgICAgICAgICAgICAgICAgICAgICAgIlBPU0lUSU9OIiA6IDAsCiAgICAgICAgICAgICAgICAgICAgICAgICJURVhDT09SRF8wIiA6IDEsCiAgICAgICAgICAgICAgICAgICAgICAgICJOT1JNQUwiIDogMgogICAgICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAgICAgImluZGljZXMiIDogMywKICAgICAgICAgICAgICAgICAgICAibWF0ZXJpYWwiIDogMAogICAgICAgICAgICAgICAgfQogICAgICAgICAgICBdCiAgICAgICAgfQogICAgXSwKICAgICJ0ZXh0dXJlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAic2FtcGxlciIgOiAwLAogICAgICAgICAgICAic291cmNlIiA6IDAKICAgICAgICB9CiAgICBdLAogICAgImltYWdlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibWltZVR5cGUiIDogImltYWdlL3BuZyIsCiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJ1cmkiIDogImhleGFnb25zX21lZGlldmFsLnBuZyIKICAgICAgICB9CiAgICBdLAogICAgImFjY2Vzc29ycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAwLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJtYXgiIDogWwogICAgICAgICAgICAgICAgMC4wMjc4NzU2NjE4NDk5NzU1ODYsCiAgICAgICAgICAgICAgICAwLjI3NzQ3MDU4ODY4NDA4MjAzLAogICAgICAgICAgICAgICAgMC4wMjE5MTAxMTYwNzY0Njk0MgogICAgICAgICAgICBdLAogICAgICAgICAgICAibWluIiA6IFsKICAgICAgICAgICAgICAgIC0wLjAyNzEzMzQ4MzQzOTY4MzkxNCwKICAgICAgICAgICAgICAgIDAsCiAgICAgICAgICAgICAgICAtMC4yNDIwNjc3NTQyNjg2NDYyNAogICAgICAgICAgICBdLAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMyIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMSwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMiIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMiwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMyIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMywKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyMywKICAgICAgICAgICAgImNvdW50IiA6IDE0NCwKICAgICAgICAgICAgInR5cGUiIDogIlNDQUxBUiIKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlclZpZXdzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogODE2LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAwLAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogNTQ0LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiA4MTYsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDEzNjAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiAyODgsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDIxNzYsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjMKICAgICAgICB9CiAgICBdLAogICAgInNhbXBsZXJzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtYWdGaWx0ZXIiIDogOTcyOSwKICAgICAgICAgICAgIm1pbkZpbHRlciIgOiA5OTg3CiAgICAgICAgfQogICAgXSwKICAgICJidWZmZXJzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI0NjQsCiAgICAgICAgICAgICJ1cmkiIDogImZsYWdfZ3JlZW4uYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_yellow.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_yellow.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfeWVsbG93IgogICAgICAgIH0KICAgIF0sCiAgICAibWF0ZXJpYWxzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJwYnJNZXRhbGxpY1JvdWdobmVzcyIgOiB7CiAgICAgICAgICAgICAgICAiYmFzZUNvbG9yVGV4dHVyZSIgOiB7CiAgICAgICAgICAgICAgICAgICAgImluZGV4IiA6IDAKICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAibWV0YWxsaWNGYWN0b3IiIDogMCwKICAgICAgICAgICAgICAgICJyb3VnaG5lc3NGYWN0b3IiIDogMC41CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICBdLAogICAgIm1lc2hlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiZmxhZ195ZWxsb3ciLAogICAgICAgICAgICAicHJpbWl0aXZlcyIgOiBbCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgImF0dHJpYnV0ZXMiIDogewogICAgICAgICAgICAgICAgICAgICAgICAiUE9TSVRJT04iIDogMCwKICAgICAgICAgICAgICAgICAgICAgICAgIlRFWENPT1JEXzAiIDogMSwKICAgICAgICAgICAgICAgICAgICAgICAgIk5PUk1BTCIgOiAyCiAgICAgICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICAgICAiaW5kaWNlcyIgOiAzLAogICAgICAgICAgICAgICAgICAgICJtYXRlcmlhbCIgOiAwCiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIF0KICAgICAgICB9CiAgICBdLAogICAgInRleHR1cmVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJzYW1wbGVyIiA6IDAsCiAgICAgICAgICAgICJzb3VyY2UiIDogMAogICAgICAgIH0KICAgIF0sCiAgICAiaW1hZ2VzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtaW1lVHlwZSIgOiAiaW1hZ2UvcG5nIiwKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInVyaSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwucG5nIgogICAgICAgIH0KICAgIF0sCiAgICAiYWNjZXNzb3JzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDAsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgIm1heCIgOiBbCiAgICAgICAgICAgICAgICAwLjAyNzg3NTY2MTg0OTk3NTU4NiwKICAgICAgICAgICAgICAgIDAuMjc3NDcwNTg4Njg0MDgyMDMsCiAgICAgICAgICAgICAgICAwLjAyMTkxMDExNjA3NjQ2OTQyCiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJtaW4iIDogWwogICAgICAgICAgICAgICAgLTAuMDI3MTMzNDgzNDM5NjgzOTE0LAogICAgICAgICAgICAgICAgMCwKICAgICAgICAgICAgICAgIC0wLjI0MjA2Nzc1NDI2ODY0NjI0CiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAxLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMyIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAyLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAzLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTIzLAogICAgICAgICAgICAiY291bnQiIDogMTQ0LAogICAgICAgICAgICAidHlwZSIgOiAiU0NBTEFSIgogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVyVmlld3MiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA1NDQsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDgxNiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMTM2MCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI4OCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMjE3NiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MwogICAgICAgIH0KICAgIF0sCiAgICAic2FtcGxlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1hZ0ZpbHRlciIgOiA5NzI5LAogICAgICAgICAgICAibWluRmlsdGVyIiA6IDk5ODcKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjQ2NCwKICAgICAgICAgICAgInVyaSIgOiAiZmxhZ195ZWxsb3cuYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_blue.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_blue.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfYmx1ZSIKICAgICAgICB9CiAgICBdLAogICAgIm1hdGVyaWFscyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwiLAogICAgICAgICAgICAicGJyTWV0YWxsaWNSb3VnaG5lc3MiIDogewogICAgICAgICAgICAgICAgImJhc2VDb2xvclRleHR1cmUiIDogewogICAgICAgICAgICAgICAgICAgICJpbmRleCIgOiAwCiAgICAgICAgICAgICAgICB9LAogICAgICAgICAgICAgICAgIm1ldGFsbGljRmFjdG9yIiA6IDAsCiAgICAgICAgICAgICAgICAicm91Z2huZXNzRmFjdG9yIiA6IDAuNQogICAgICAgICAgICB9CiAgICAgICAgfQogICAgXSwKICAgICJtZXNoZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfYmx1ZSIsCiAgICAgICAgICAgICJwcmltaXRpdmVzIiA6IFsKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAiYXR0cmlidXRlcyIgOiB7CiAgICAgICAgICAgICAgICAgICAgICAgICJQT1NJVElPTiIgOiAwLAogICAgICAgICAgICAgICAgICAgICAgICAiVEVYQ09PUkRfMCIgOiAxLAogICAgICAgICAgICAgICAgICAgICAgICAiTk9STUFMIiA6IDIKICAgICAgICAgICAgICAgICAgICB9LAogICAgICAgICAgICAgICAgICAgICJpbmRpY2VzIiA6IDMsCiAgICAgICAgICAgICAgICAgICAgIm1hdGVyaWFsIiA6IDAKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAidGV4dHVyZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgInNhbXBsZXIiIDogMCwKICAgICAgICAgICAgInNvdXJjZSIgOiAwCiAgICAgICAgfQogICAgXSwKICAgICJpbWFnZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1pbWVUeXBlIiA6ICJpbWFnZS9wbmciLAogICAgICAgICAgICAibmFtZSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwiLAogICAgICAgICAgICAidXJpIiA6ICJoZXhhZ29uc19tZWRpZXZhbC5wbmciCiAgICAgICAgfQogICAgXSwKICAgICJhY2Nlc3NvcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMCwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAibWF4IiA6IFsKICAgICAgICAgICAgICAgIDAuMDI3ODc1NjYxODQ5OTc1NTg2LAogICAgICAgICAgICAgICAgMC4yNzc0NzA1ODg2ODQwODIwMywKICAgICAgICAgICAgICAgIDAuMDIxOTEwMTE2MDc2NDY5NDIKICAgICAgICAgICAgXSwKICAgICAgICAgICAgIm1pbiIgOiBbCiAgICAgICAgICAgICAgICAtMC4wMjcxMzM0ODM0Mzk2ODM5MTQsCiAgICAgICAgICAgICAgICAwLAogICAgICAgICAgICAgICAgLTAuMjQyMDY3NzU0MjY4NjQ2MjQKICAgICAgICAgICAgXSwKICAgICAgICAgICAgInR5cGUiIDogIlZFQzMiCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDEsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgInR5cGUiIDogIlZFQzIiCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDIsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgInR5cGUiIDogIlZFQzMiCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDMsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjMsCiAgICAgICAgICAgICJjb3VudCIgOiAxNDQsCiAgICAgICAgICAgICJ0eXBlIiA6ICJTQ0FMQVIiCiAgICAgICAgfQogICAgXSwKICAgICJidWZmZXJWaWV3cyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDU0NCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogODE2LAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogODE2LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAxMzYwLAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjg4LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAyMTc2LAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYzCiAgICAgICAgfQogICAgXSwKICAgICJzYW1wbGVycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibWFnRmlsdGVyIiA6IDk3MjksCiAgICAgICAgICAgICJtaW5GaWx0ZXIiIDogOTk4NwogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiAyNDY0LAogICAgICAgICAgICAidXJpIiA6ICJmbGFnX2JsdWUuYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_red.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_red.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfcmVkIgogICAgICAgIH0KICAgIF0sCiAgICAibWF0ZXJpYWxzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJwYnJNZXRhbGxpY1JvdWdobmVzcyIgOiB7CiAgICAgICAgICAgICAgICAiYmFzZUNvbG9yVGV4dHVyZSIgOiB7CiAgICAgICAgICAgICAgICAgICAgImluZGV4IiA6IDAKICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAibWV0YWxsaWNGYWN0b3IiIDogMCwKICAgICAgICAgICAgICAgICJyb3VnaG5lc3NGYWN0b3IiIDogMC41CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICBdLAogICAgIm1lc2hlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiZmxhZ19yZWQiLAogICAgICAgICAgICAicHJpbWl0aXZlcyIgOiBbCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgImF0dHJpYnV0ZXMiIDogewogICAgICAgICAgICAgICAgICAgICAgICAiUE9TSVRJT04iIDogMCwKICAgICAgICAgICAgICAgICAgICAgICAgIlRFWENPT1JEXzAiIDogMSwKICAgICAgICAgICAgICAgICAgICAgICAgIk5PUk1BTCIgOiAyCiAgICAgICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICAgICAiaW5kaWNlcyIgOiAzLAogICAgICAgICAgICAgICAgICAgICJtYXRlcmlhbCIgOiAwCiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIF0KICAgICAgICB9CiAgICBdLAogICAgInRleHR1cmVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJzYW1wbGVyIiA6IDAsCiAgICAgICAgICAgICJzb3VyY2UiIDogMAogICAgICAgIH0KICAgIF0sCiAgICAiaW1hZ2VzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtaW1lVHlwZSIgOiAiaW1hZ2UvcG5nIiwKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInVyaSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwucG5nIgogICAgICAgIH0KICAgIF0sCiAgICAiYWNjZXNzb3JzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDAsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgIm1heCIgOiBbCiAgICAgICAgICAgICAgICAwLjAyNzg3NTY2MTg0OTk3NTU4NiwKICAgICAgICAgICAgICAgIDAuMjc3NDcwNTg4Njg0MDgyMDMsCiAgICAgICAgICAgICAgICAwLjAyMTkxMDExNjA3NjQ2OTQyCiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJtaW4iIDogWwogICAgICAgICAgICAgICAgLTAuMDI3MTMzNDgzNDM5NjgzOTE0LAogICAgICAgICAgICAgICAgMCwKICAgICAgICAgICAgICAgIC0wLjI0MjA2Nzc1NDI2ODY0NjI0CiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAxLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMyIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAyLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAzLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTIzLAogICAgICAgICAgICAiY291bnQiIDogMTQ0LAogICAgICAgICAgICAidHlwZSIgOiAiU0NBTEFSIgogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVyVmlld3MiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA1NDQsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDgxNiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMTM2MCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI4OCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMjE3NiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MwogICAgICAgIH0KICAgIF0sCiAgICAic2FtcGxlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1hZ0ZpbHRlciIgOiA5NzI5LAogICAgICAgICAgICAibWluRmlsdGVyIiA6IDk5ODcKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjQ2NCwKICAgICAgICAgICAgInVyaSIgOiAiZmxhZ19yZWQuYmluIgogICAgICAgIH0KICAgIF0KfQo="
};
}

if (typeof module === "object" && module.exports) module.exports = JOGO;
else window.LDA.registrarMinijogo(JOGO);
})();
