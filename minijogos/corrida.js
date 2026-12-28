/* ============================================================================
   minijogos/corrida.js — Corrida nas Alturas

   TUDO deste minijogo está neste arquivo:
     SERVIDOR  -> regras, pontos e vitória (roda no server.js)
     NAVEGADOR -> cenário, controles e o que aparece no celular
     no final  -> arquivos embutidos (texto enorme): modelos 3D
   ============================================================================ */
(function () {
var JOGO = { id: "corrida", ordem: 1, servidor: servidor, navegador: navegador, modelos: modelos };

// ================================ SERVIDOR ================================
function servidor(lda) {
  "use strict";
  var register = lda.register, r1 = lda.r1, mulberry32 = lda.mulberry32;
  register({
      id: "corrida",
      name: "Corrida nas Alturas",
      desc: "Pule pelas plataformas até o topo. Cair leva ao último checkpoint.",
      visual: ["mountain","#74c0fc","Plataformas"], // ícone, cor e rótulo no lobby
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
}

// ================================ NAVEGADOR ================================
function navegador(motor) {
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
    _t = motor.som,
    bp = motor.semSombra,
    dt = motor.SRGB,
    ti = motor.Quaternion,
    wh = motor.hexagono,
    xt = motor.Group,
    yr = motor.placar;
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

  return { montar: RS };
}

// ============================ ARQUIVOS EMBUTIDOS ============================
function modelos() {
  return {
"assets/models/world/flag_green.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_green.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfZ3JlZW4iCiAgICAgICAgfQogICAgXSwKICAgICJtYXRlcmlhbHMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInBick1ldGFsbGljUm91Z2huZXNzIiA6IHsKICAgICAgICAgICAgICAgICJiYXNlQ29sb3JUZXh0dXJlIiA6IHsKICAgICAgICAgICAgICAgICAgICAiaW5kZXgiIDogMAogICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICJtZXRhbGxpY0ZhY3RvciIgOiAwLAogICAgICAgICAgICAgICAgInJvdWdobmVzc0ZhY3RvciIgOiAwLjUKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIF0sCiAgICAibWVzaGVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJmbGFnX2dyZWVuIiwKICAgICAgICAgICAgInByaW1pdGl2ZXMiIDogWwogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICJhdHRyaWJ1dGVzIiA6IHsKICAgICAgICAgICAgICAgICAgICAgICAgIlBPU0lUSU9OIiA6IDAsCiAgICAgICAgICAgICAgICAgICAgICAgICJURVhDT09SRF8wIiA6IDEsCiAgICAgICAgICAgICAgICAgICAgICAgICJOT1JNQUwiIDogMgogICAgICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAgICAgImluZGljZXMiIDogMywKICAgICAgICAgICAgICAgICAgICAibWF0ZXJpYWwiIDogMAogICAgICAgICAgICAgICAgfQogICAgICAgICAgICBdCiAgICAgICAgfQogICAgXSwKICAgICJ0ZXh0dXJlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAic2FtcGxlciIgOiAwLAogICAgICAgICAgICAic291cmNlIiA6IDAKICAgICAgICB9CiAgICBdLAogICAgImltYWdlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibWltZVR5cGUiIDogImltYWdlL3BuZyIsCiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJ1cmkiIDogImhleGFnb25zX21lZGlldmFsLnBuZyIKICAgICAgICB9CiAgICBdLAogICAgImFjY2Vzc29ycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAwLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJtYXgiIDogWwogICAgICAgICAgICAgICAgMC4wMjc4NzU2NjE4NDk5NzU1ODYsCiAgICAgICAgICAgICAgICAwLjI3NzQ3MDU4ODY4NDA4MjAzLAogICAgICAgICAgICAgICAgMC4wMjE5MTAxMTYwNzY0Njk0MgogICAgICAgICAgICBdLAogICAgICAgICAgICAibWluIiA6IFsKICAgICAgICAgICAgICAgIC0wLjAyNzEzMzQ4MzQzOTY4MzkxNCwKICAgICAgICAgICAgICAgIDAsCiAgICAgICAgICAgICAgICAtMC4yNDIwNjc3NTQyNjg2NDYyNAogICAgICAgICAgICBdLAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMyIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMSwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMiIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMiwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMyIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMywKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyMywKICAgICAgICAgICAgImNvdW50IiA6IDE0NCwKICAgICAgICAgICAgInR5cGUiIDogIlNDQUxBUiIKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlclZpZXdzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogODE2LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAwLAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogNTQ0LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiA4MTYsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDEzNjAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiAyODgsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDIxNzYsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjMKICAgICAgICB9CiAgICBdLAogICAgInNhbXBsZXJzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtYWdGaWx0ZXIiIDogOTcyOSwKICAgICAgICAgICAgIm1pbkZpbHRlciIgOiA5OTg3CiAgICAgICAgfQogICAgXSwKICAgICJidWZmZXJzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI0NjQsCiAgICAgICAgICAgICJ1cmkiIDogImZsYWdfZ3JlZW4uYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_yellow.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_yellow.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfeWVsbG93IgogICAgICAgIH0KICAgIF0sCiAgICAibWF0ZXJpYWxzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJwYnJNZXRhbGxpY1JvdWdobmVzcyIgOiB7CiAgICAgICAgICAgICAgICAiYmFzZUNvbG9yVGV4dHVyZSIgOiB7CiAgICAgICAgICAgICAgICAgICAgImluZGV4IiA6IDAKICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAibWV0YWxsaWNGYWN0b3IiIDogMCwKICAgICAgICAgICAgICAgICJyb3VnaG5lc3NGYWN0b3IiIDogMC41CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICBdLAogICAgIm1lc2hlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiZmxhZ195ZWxsb3ciLAogICAgICAgICAgICAicHJpbWl0aXZlcyIgOiBbCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgImF0dHJpYnV0ZXMiIDogewogICAgICAgICAgICAgICAgICAgICAgICAiUE9TSVRJT04iIDogMCwKICAgICAgICAgICAgICAgICAgICAgICAgIlRFWENPT1JEXzAiIDogMSwKICAgICAgICAgICAgICAgICAgICAgICAgIk5PUk1BTCIgOiAyCiAgICAgICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICAgICAiaW5kaWNlcyIgOiAzLAogICAgICAgICAgICAgICAgICAgICJtYXRlcmlhbCIgOiAwCiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIF0KICAgICAgICB9CiAgICBdLAogICAgInRleHR1cmVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJzYW1wbGVyIiA6IDAsCiAgICAgICAgICAgICJzb3VyY2UiIDogMAogICAgICAgIH0KICAgIF0sCiAgICAiaW1hZ2VzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtaW1lVHlwZSIgOiAiaW1hZ2UvcG5nIiwKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInVyaSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwucG5nIgogICAgICAgIH0KICAgIF0sCiAgICAiYWNjZXNzb3JzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDAsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgIm1heCIgOiBbCiAgICAgICAgICAgICAgICAwLjAyNzg3NTY2MTg0OTk3NTU4NiwKICAgICAgICAgICAgICAgIDAuMjc3NDcwNTg4Njg0MDgyMDMsCiAgICAgICAgICAgICAgICAwLjAyMTkxMDExNjA3NjQ2OTQyCiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJtaW4iIDogWwogICAgICAgICAgICAgICAgLTAuMDI3MTMzNDgzNDM5NjgzOTE0LAogICAgICAgICAgICAgICAgMCwKICAgICAgICAgICAgICAgIC0wLjI0MjA2Nzc1NDI2ODY0NjI0CiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAxLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMyIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAyLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAzLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTIzLAogICAgICAgICAgICAiY291bnQiIDogMTQ0LAogICAgICAgICAgICAidHlwZSIgOiAiU0NBTEFSIgogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVyVmlld3MiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA1NDQsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDgxNiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMTM2MCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI4OCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMjE3NiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MwogICAgICAgIH0KICAgIF0sCiAgICAic2FtcGxlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1hZ0ZpbHRlciIgOiA5NzI5LAogICAgICAgICAgICAibWluRmlsdGVyIiA6IDk5ODcKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjQ2NCwKICAgICAgICAgICAgInVyaSIgOiAiZmxhZ195ZWxsb3cuYmluIgogICAgICAgIH0KICAgIF0KfQo="
};
}

if (typeof module === "object" && module.exports) module.exports = JOGO;
else window.LDA.registrarMinijogo(JOGO);
})();
