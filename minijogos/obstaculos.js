/* ============================================================================
   minijogos/obstaculos.js — Corrida de Obstáculos

   TUDO deste minijogo está neste arquivo:
     SERVIDOR  -> regras, pontos e vitória (roda no server.js)
     NAVEGADOR -> cenário, controles e o que aparece no celular
     no final  -> arquivos embutidos (texto enorme): modelos 3D
   ============================================================================ */
(function () {
var JOGO = { id: "obstaculos", ordem: 2, servidor: servidor, navegador: navegador, modelos: modelos };

// ================================ SERVIDOR ================================
function servidor(lda) {
  "use strict";
  var register = lda.register, r1 = lda.r1, mulberry32 = lda.mulberry32;
  register({
      id: "obstaculos",
      name: "Corrida de Obstáculos",
      desc: "Desvie de barras giratórias, muros e pêndulos até a chegada. Quem é atingido pode cair!",
      visual: ["spinner","#ffa94d","Obstáculos"], // ícone, cor e rótulo no lobby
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

  return { montar: OBbuild };
}

// ============================ ARQUIVOS EMBUTIDOS ============================
function modelos() {
  return {
"assets/models/world/flag_green.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_green.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfZ3JlZW4iCiAgICAgICAgfQogICAgXSwKICAgICJtYXRlcmlhbHMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInBick1ldGFsbGljUm91Z2huZXNzIiA6IHsKICAgICAgICAgICAgICAgICJiYXNlQ29sb3JUZXh0dXJlIiA6IHsKICAgICAgICAgICAgICAgICAgICAiaW5kZXgiIDogMAogICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICJtZXRhbGxpY0ZhY3RvciIgOiAwLAogICAgICAgICAgICAgICAgInJvdWdobmVzc0ZhY3RvciIgOiAwLjUKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIF0sCiAgICAibWVzaGVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJmbGFnX2dyZWVuIiwKICAgICAgICAgICAgInByaW1pdGl2ZXMiIDogWwogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICJhdHRyaWJ1dGVzIiA6IHsKICAgICAgICAgICAgICAgICAgICAgICAgIlBPU0lUSU9OIiA6IDAsCiAgICAgICAgICAgICAgICAgICAgICAgICJURVhDT09SRF8wIiA6IDEsCiAgICAgICAgICAgICAgICAgICAgICAgICJOT1JNQUwiIDogMgogICAgICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAgICAgImluZGljZXMiIDogMywKICAgICAgICAgICAgICAgICAgICAibWF0ZXJpYWwiIDogMAogICAgICAgICAgICAgICAgfQogICAgICAgICAgICBdCiAgICAgICAgfQogICAgXSwKICAgICJ0ZXh0dXJlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAic2FtcGxlciIgOiAwLAogICAgICAgICAgICAic291cmNlIiA6IDAKICAgICAgICB9CiAgICBdLAogICAgImltYWdlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibWltZVR5cGUiIDogImltYWdlL3BuZyIsCiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJ1cmkiIDogImhleGFnb25zX21lZGlldmFsLnBuZyIKICAgICAgICB9CiAgICBdLAogICAgImFjY2Vzc29ycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAwLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJtYXgiIDogWwogICAgICAgICAgICAgICAgMC4wMjc4NzU2NjE4NDk5NzU1ODYsCiAgICAgICAgICAgICAgICAwLjI3NzQ3MDU4ODY4NDA4MjAzLAogICAgICAgICAgICAgICAgMC4wMjE5MTAxMTYwNzY0Njk0MgogICAgICAgICAgICBdLAogICAgICAgICAgICAibWluIiA6IFsKICAgICAgICAgICAgICAgIC0wLjAyNzEzMzQ4MzQzOTY4MzkxNCwKICAgICAgICAgICAgICAgIDAsCiAgICAgICAgICAgICAgICAtMC4yNDIwNjc3NTQyNjg2NDYyNAogICAgICAgICAgICBdLAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMyIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMSwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMiIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMiwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAidHlwZSIgOiAiVkVDMyIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMywKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyMywKICAgICAgICAgICAgImNvdW50IiA6IDE0NCwKICAgICAgICAgICAgInR5cGUiIDogIlNDQUxBUiIKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlclZpZXdzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogODE2LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAwLAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogNTQ0LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiA4MTYsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDEzNjAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiAyODgsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDIxNzYsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjMKICAgICAgICB9CiAgICBdLAogICAgInNhbXBsZXJzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtYWdGaWx0ZXIiIDogOTcyOSwKICAgICAgICAgICAgIm1pbkZpbHRlciIgOiA5OTg3CiAgICAgICAgfQogICAgXSwKICAgICJidWZmZXJzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI0NjQsCiAgICAgICAgICAgICJ1cmkiIDogImZsYWdfZ3JlZW4uYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_yellow.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_yellow.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfeWVsbG93IgogICAgICAgIH0KICAgIF0sCiAgICAibWF0ZXJpYWxzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJwYnJNZXRhbGxpY1JvdWdobmVzcyIgOiB7CiAgICAgICAgICAgICAgICAiYmFzZUNvbG9yVGV4dHVyZSIgOiB7CiAgICAgICAgICAgICAgICAgICAgImluZGV4IiA6IDAKICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAibWV0YWxsaWNGYWN0b3IiIDogMCwKICAgICAgICAgICAgICAgICJyb3VnaG5lc3NGYWN0b3IiIDogMC41CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICBdLAogICAgIm1lc2hlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiZmxhZ195ZWxsb3ciLAogICAgICAgICAgICAicHJpbWl0aXZlcyIgOiBbCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgImF0dHJpYnV0ZXMiIDogewogICAgICAgICAgICAgICAgICAgICAgICAiUE9TSVRJT04iIDogMCwKICAgICAgICAgICAgICAgICAgICAgICAgIlRFWENPT1JEXzAiIDogMSwKICAgICAgICAgICAgICAgICAgICAgICAgIk5PUk1BTCIgOiAyCiAgICAgICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICAgICAiaW5kaWNlcyIgOiAzLAogICAgICAgICAgICAgICAgICAgICJtYXRlcmlhbCIgOiAwCiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIF0KICAgICAgICB9CiAgICBdLAogICAgInRleHR1cmVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJzYW1wbGVyIiA6IDAsCiAgICAgICAgICAgICJzb3VyY2UiIDogMAogICAgICAgIH0KICAgIF0sCiAgICAiaW1hZ2VzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtaW1lVHlwZSIgOiAiaW1hZ2UvcG5nIiwKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInVyaSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwucG5nIgogICAgICAgIH0KICAgIF0sCiAgICAiYWNjZXNzb3JzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDAsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgIm1heCIgOiBbCiAgICAgICAgICAgICAgICAwLjAyNzg3NTY2MTg0OTk3NTU4NiwKICAgICAgICAgICAgICAgIDAuMjc3NDcwNTg4Njg0MDgyMDMsCiAgICAgICAgICAgICAgICAwLjAyMTkxMDExNjA3NjQ2OTQyCiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJtaW4iIDogWwogICAgICAgICAgICAgICAgLTAuMDI3MTMzNDgzNDM5NjgzOTE0LAogICAgICAgICAgICAgICAgMCwKICAgICAgICAgICAgICAgIC0wLjI0MjA2Nzc1NDI2ODY0NjI0CiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAxLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMyIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAyLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAzLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTIzLAogICAgICAgICAgICAiY291bnQiIDogMTQ0LAogICAgICAgICAgICAidHlwZSIgOiAiU0NBTEFSIgogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVyVmlld3MiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA1NDQsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDgxNiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMTM2MCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI4OCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMjE3NiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MwogICAgICAgIH0KICAgIF0sCiAgICAic2FtcGxlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1hZ0ZpbHRlciIgOiA5NzI5LAogICAgICAgICAgICAibWluRmlsdGVyIiA6IDk5ODcKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjQ2NCwKICAgICAgICAgICAgInVyaSIgOiAiZmxhZ195ZWxsb3cuYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_blue.bin": "2XyzPAAAAADYfLO82XyzPAAAAADYfLO82XyzPAAAAADYfLO82XyzPAAAAADWfLM82XyzPAAAAADWfLM82XyzPAAAAADWfLM813yzvAAAAADYfLM813yzvAAAAADYfLM813yzvAAAAADYfLM82nyzvAAAAADWfLO82nyzvAAAAADWfLO82nyzvAAAAADWfLO8zWiTPKAQjj7OaJO8zWiTPKAQjj7OaJO8zWiTPKAQjj7OaJO8zWiTPKAQjj7IaJM8zWiTPKAQjj7IaJM8zWiTPKAQjj7IaJM8y2iTvKAQjj7MaJM8y2iTvKAQjj7MaJM8y2iTvKAQjj7MaJM8z2iTvKAQjj7MaJO8z2iTvKAQjj7MaJO8z2iTvKAQjj7MaJO8aE8RvIDSGT6akIK8aE8RvIDSGT6akIK8aE8RvLS7hT6akIK8aE8RvLS7hT6akIK8AFCrtfikUj6c4He+AFCrtfikUj6c4He+AFCrtfikUj6c4He+AFCrtfikUj6c4He+skQRPIDSGT6akIK8skQRPIDSGT6akIK8skQRPLS7hT6akIK8skQRPLS7hT6akIK86iImPDDMgD6bWLW96iImPDDMgD6bWLW9gFvkPDDMgD6cWLW9gFvkPDDMgD6cWLW9clvkPJCxIz6bWLW9clvkPJCxIz6bWLW9yiImPJCxIz6cWLW9yiImPJCxIz6cWLW9EtokPARzgz5CKGa9EtokPARzgz5CKGa9FrfjPARzgz5EKGa9FrfjPARzgz5EKGa9B7fjPOhjHj5CKGa9B7fjPOhjHj5CKGa99NkkPOhjHj5FKGa99NkkPOhjHj5FKGa9CUfevDihbj50XC2+CUfevDihbj50XC2+BJo1vDihbj50XC2+BJo1vDihbj50XC2+Apo1vLioNj50XC2+Apo1vLioNj50XC2+CkfevLioNj50XC2+CkfevLioNj50XC2+R9jOvADpYz6K702+R9jOvADpYz6K702+guNcvADpYz6K702+guNcvADpYz6K702+gONcvPhgQT6K702+gONcvPhgQT6K702+SNjOvPhgQT6K702+SNjOvPhgQT6K702+ezhPP7w5MT57OE8/vDkxPns4Tz+8OTE+ezhPP7w5MT57OE8/vDkxPns4Tz+8OTE+MzhOP7w5MT4zOE4/vDkxPjM4Tj+8OTE+MzhOP7w5MT4zOE4/vDkxPjM4Tj+8OTE+ezhPPyCOtDx7OE8/EEdaPXs4Tz8QR1o9ezhPPyCOtDx7OE8/EEdaPXs4Tz8QR1o9MzhOPyCOtDwzOE4/EEdaPTM4Tj8QR1o9MzhOPyCOtDwzOE4/EEdaPTM4Tj8QR1o92MsdPeStaT/Yyx095K11P9jLHT0WC0w/2MsdPRYLWD9undE9fdxUP26d0T193GA/bp3RPX3cYD9undE9fdxsP9jLHT3krWk/2MsdPeStdT/Yyx09FgtMP9jLHT0WC1g//L1xPT+TTT/8vXE9P5NdP/y9cT0/k00//L1xPT+TUT/8vXE9uiVgP/y9cT26JXQ/AL5xPbolbD8AvnE9uiV0P1BVTD2QwEw/UFVMPZDAYD9QVUw9kMBMP1BVTD2QwFQ/UFVMPWv4ZD9QVUw9a/h0P1BVTD1r+HA/UFVMPWv4dD+yjKc9tIRQP7KMpz20hFQ/soynPbSEUD+yjKc9tIRkP7KMpz1ING0/soynPUg0cT+yjKc9SDRdP7KMpz1INHE/OPC5PZIuUj848Lk9ki5aPzjwuT2SLlI/OPC5PZIuYj848Lk9aIpnPzjwuT1oim8/OPC5PWiKXz848Lk9aIpvP4Awy7NAMmc8efl/vwAAAAAAAIC/AAAAgHn5fz9MMmc8AAAAgAAAAAAAAIC/AAAAgGJkGDRUMmc8efl/P3n5fz9MMmc8AAAAgHn5f79KMmc8rXUHNAAAAAAAAIC/AAAAgGJkGDRUMmc8efl/P3n5f79KMmc8rXUHNIAwy7NAMmc8efl/vwAAAAAAAIC/AAAAgMitKbQAAIA/AAAAgIAwy7NAMmc8efl/v3n5fz9MMmc8AAAAgMitKbQAAIA/AAAAgGJkGDRUMmc8efl/P3n5fz9MMmc8AAAAgMitKbQAAIA/AAAAgHn5f79KMmc8rXUHNGJkGDRUMmc8efl/P8itKbQAAIA/AAAAgHn5f79KMmc8rXUHNIAwy7NAMmc8efl/v86oZ7/NGBE0+OXZvmEHLjU4cX6/wJXhvQAAAAA9cX4/P5Thvc6oZ7/NGBE0+OXZvgAAAADsuWw/3ObCvhzsWb8AAAAAvVUGv/kqcz8AAAAARhGgPgAAAAD9uWy/iebCvs6oZz8A6AO09uXZPmEHLjU4cX6/wJXhvQAAAAA9cX4/P5Thvc6oZz8A6AO09uXZPgAAAADuGHs/lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_blue.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfYmx1ZSIKICAgICAgICB9CiAgICBdLAogICAgIm1hdGVyaWFscyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwiLAogICAgICAgICAgICAicGJyTWV0YWxsaWNSb3VnaG5lc3MiIDogewogICAgICAgICAgICAgICAgImJhc2VDb2xvclRleHR1cmUiIDogewogICAgICAgICAgICAgICAgICAgICJpbmRleCIgOiAwCiAgICAgICAgICAgICAgICB9LAogICAgICAgICAgICAgICAgIm1ldGFsbGljRmFjdG9yIiA6IDAsCiAgICAgICAgICAgICAgICAicm91Z2huZXNzRmFjdG9yIiA6IDAuNQogICAgICAgICAgICB9CiAgICAgICAgfQogICAgXSwKICAgICJtZXNoZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfYmx1ZSIsCiAgICAgICAgICAgICJwcmltaXRpdmVzIiA6IFsKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAiYXR0cmlidXRlcyIgOiB7CiAgICAgICAgICAgICAgICAgICAgICAgICJQT1NJVElPTiIgOiAwLAogICAgICAgICAgICAgICAgICAgICAgICAiVEVYQ09PUkRfMCIgOiAxLAogICAgICAgICAgICAgICAgICAgICAgICAiTk9STUFMIiA6IDIKICAgICAgICAgICAgICAgICAgICB9LAogICAgICAgICAgICAgICAgICAgICJpbmRpY2VzIiA6IDMsCiAgICAgICAgICAgICAgICAgICAgIm1hdGVyaWFsIiA6IDAKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAidGV4dHVyZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgInNhbXBsZXIiIDogMCwKICAgICAgICAgICAgInNvdXJjZSIgOiAwCiAgICAgICAgfQogICAgXSwKICAgICJpbWFnZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1pbWVUeXBlIiA6ICJpbWFnZS9wbmciLAogICAgICAgICAgICAibmFtZSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwiLAogICAgICAgICAgICAidXJpIiA6ICJoZXhhZ29uc19tZWRpZXZhbC5wbmciCiAgICAgICAgfQogICAgXSwKICAgICJhY2Nlc3NvcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlclZpZXciIDogMCwKICAgICAgICAgICAgImNvbXBvbmVudFR5cGUiIDogNTEyNiwKICAgICAgICAgICAgImNvdW50IiA6IDY4LAogICAgICAgICAgICAibWF4IiA6IFsKICAgICAgICAgICAgICAgIDAuMDI3ODc1NjYxODQ5OTc1NTg2LAogICAgICAgICAgICAgICAgMC4yNzc0NzA1ODg2ODQwODIwMywKICAgICAgICAgICAgICAgIDAuMDIxOTEwMTE2MDc2NDY5NDIKICAgICAgICAgICAgXSwKICAgICAgICAgICAgIm1pbiIgOiBbCiAgICAgICAgICAgICAgICAtMC4wMjcxMzM0ODM0Mzk2ODM5MTQsCiAgICAgICAgICAgICAgICAwLAogICAgICAgICAgICAgICAgLTAuMjQyMDY3NzU0MjY4NjQ2MjQKICAgICAgICAgICAgXSwKICAgICAgICAgICAgInR5cGUiIDogIlZFQzMiCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDEsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgInR5cGUiIDogIlZFQzIiCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDIsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgInR5cGUiIDogIlZFQzMiCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDMsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjMsCiAgICAgICAgICAgICJjb3VudCIgOiAxNDQsCiAgICAgICAgICAgICJ0eXBlIiA6ICJTQ0FMQVIiCiAgICAgICAgfQogICAgXSwKICAgICJidWZmZXJWaWV3cyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDU0NCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogODE2LAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogODE2LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAxMzYwLAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYyCiAgICAgICAgfSwKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXIiIDogMCwKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjg4LAogICAgICAgICAgICAiYnl0ZU9mZnNldCIgOiAyMTc2LAogICAgICAgICAgICAidGFyZ2V0IiA6IDM0OTYzCiAgICAgICAgfQogICAgXSwKICAgICJzYW1wbGVycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibWFnRmlsdGVyIiA6IDk3MjksCiAgICAgICAgICAgICJtaW5GaWx0ZXIiIDogOTk4NwogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVycyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiAyNDY0LAogICAgICAgICAgICAidXJpIiA6ICJmbGFnX2JsdWUuYmluIgogICAgICAgIH0KICAgIF0KfQo=",
"assets/models/world/flag_red.bin": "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lnFHvopwe798anE02GtAPgAAAABcjXs/Zw0+vuAQez9+1HG0ZBNIvuIQez+A1HG0ZRNIvgAAAABcjXu/aQ0+voxwe798anE03mtAPgAAAADsGHu/mnFHvgAAAACVyX0/rlYGvgqveL93yGY0Ww9zvgAAAAC6jH0/slYNvguveD+PkFW0Vw9zPguveD+LkFW0ZA9zPpDNkTS4jH2/BFcNvguveL90yGY0Zw9zvm56wzSSyX2/HFcGvgAAAADHKnY/0YmMvo5Deb+HAL8zx1tpPgAAAAAaEXc/DhOGvjHydD/XCJGz7NOUvi/ydD/qCJGz89OUvgAAAAATEXe/QROGvo1Deb+PAL8z3FtpPgAAAAC9Kna/FIqMvgAAAAB2ynA/BtmtvsrYd7++384yvC+AvgAAAACM5m8/CrSyvnc+fz/wP+8yDUadPXk+fz/vP+8yEEadPQAAAACL5m+/ErSyvsvYd7+/384yvS+AvgAAAABvynC/Kdmtvg4AEQAFAA4ABQACABAAFAAIABAACAAEABMAFgAJABMACQAGAAoAFwANAAoADQAAAAwAFQASAAwAEgAPAEIAPQAdAEAAPwA3AEAANwA4AC4AJgAkAC4AJAAsADYAPgA8ADYAPAA0ACgAJwAvACgALwAwADoANQA9ADoAPQBCADIALQAlADIAJQAqADAALwAjADAAIwAgADsAQwBBADsAQQA5ADMAKwApADMAKQAxACIALgAsACIALAAaADwAPgAcACYANgA0ACYANAAkAB8AQQBDABkAMwAxABkAMQAhACsAOwA5ACsAOQApAD8AQAAeADgANwAnADgAJwAoAC0AMgAYAC0AGAAbACoAJQA1ACoANQA6AAcACwABAAcAAQADAA==",
"assets/models/world/flag_red.gltf": "ewogICAgImFzc2V0IiA6IHsKICAgICAgICAiZ2VuZXJhdG9yIiA6ICJLaHJvbm9zIGdsVEYgQmxlbmRlciBJL08gdjMuNC41MCIsCiAgICAgICAgInZlcnNpb24iIDogIjIuMCIKICAgIH0sCiAgICAic2NlbmUiIDogMCwKICAgICJzY2VuZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm5hbWUiIDogIlNjZW5lIiwKICAgICAgICAgICAgIm5vZGVzIiA6IFsKICAgICAgICAgICAgICAgIDAKICAgICAgICAgICAgXQogICAgICAgIH0KICAgIF0sCiAgICAibm9kZXMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1lc2giIDogMCwKICAgICAgICAgICAgIm5hbWUiIDogImZsYWdfcmVkIgogICAgICAgIH0KICAgIF0sCiAgICAibWF0ZXJpYWxzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJuYW1lIiA6ICJoZXhhZ29uc19tZWRpZXZhbCIsCiAgICAgICAgICAgICJwYnJNZXRhbGxpY1JvdWdobmVzcyIgOiB7CiAgICAgICAgICAgICAgICAiYmFzZUNvbG9yVGV4dHVyZSIgOiB7CiAgICAgICAgICAgICAgICAgICAgImluZGV4IiA6IDAKICAgICAgICAgICAgICAgIH0sCiAgICAgICAgICAgICAgICAibWV0YWxsaWNGYWN0b3IiIDogMCwKICAgICAgICAgICAgICAgICJyb3VnaG5lc3NGYWN0b3IiIDogMC41CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICBdLAogICAgIm1lc2hlcyIgOiBbCiAgICAgICAgewogICAgICAgICAgICAibmFtZSIgOiAiZmxhZ19yZWQiLAogICAgICAgICAgICAicHJpbWl0aXZlcyIgOiBbCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgImF0dHJpYnV0ZXMiIDogewogICAgICAgICAgICAgICAgICAgICAgICAiUE9TSVRJT04iIDogMCwKICAgICAgICAgICAgICAgICAgICAgICAgIlRFWENPT1JEXzAiIDogMSwKICAgICAgICAgICAgICAgICAgICAgICAgIk5PUk1BTCIgOiAyCiAgICAgICAgICAgICAgICAgICAgfSwKICAgICAgICAgICAgICAgICAgICAiaW5kaWNlcyIgOiAzLAogICAgICAgICAgICAgICAgICAgICJtYXRlcmlhbCIgOiAwCiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIF0KICAgICAgICB9CiAgICBdLAogICAgInRleHR1cmVzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJzYW1wbGVyIiA6IDAsCiAgICAgICAgICAgICJzb3VyY2UiIDogMAogICAgICAgIH0KICAgIF0sCiAgICAiaW1hZ2VzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJtaW1lVHlwZSIgOiAiaW1hZ2UvcG5nIiwKICAgICAgICAgICAgIm5hbWUiIDogImhleGFnb25zX21lZGlldmFsIiwKICAgICAgICAgICAgInVyaSIgOiAiaGV4YWdvbnNfbWVkaWV2YWwucG5nIgogICAgICAgIH0KICAgIF0sCiAgICAiYWNjZXNzb3JzIiA6IFsKICAgICAgICB7CiAgICAgICAgICAgICJidWZmZXJWaWV3IiA6IDAsCiAgICAgICAgICAgICJjb21wb25lbnRUeXBlIiA6IDUxMjYsCiAgICAgICAgICAgICJjb3VudCIgOiA2OCwKICAgICAgICAgICAgIm1heCIgOiBbCiAgICAgICAgICAgICAgICAwLjAyNzg3NTY2MTg0OTk3NTU4NiwKICAgICAgICAgICAgICAgIDAuMjc3NDcwNTg4Njg0MDgyMDMsCiAgICAgICAgICAgICAgICAwLjAyMTkxMDExNjA3NjQ2OTQyCiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJtaW4iIDogWwogICAgICAgICAgICAgICAgLTAuMDI3MTMzNDgzNDM5NjgzOTE0LAogICAgICAgICAgICAgICAgMCwKICAgICAgICAgICAgICAgIC0wLjI0MjA2Nzc1NDI2ODY0NjI0CiAgICAgICAgICAgIF0sCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAxLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMyIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAyLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTI2LAogICAgICAgICAgICAiY291bnQiIDogNjgsCiAgICAgICAgICAgICJ0eXBlIiA6ICJWRUMzIgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyVmlldyIgOiAzLAogICAgICAgICAgICAiY29tcG9uZW50VHlwZSIgOiA1MTIzLAogICAgICAgICAgICAiY291bnQiIDogMTQ0LAogICAgICAgICAgICAidHlwZSIgOiAiU0NBTEFSIgogICAgICAgIH0KICAgIF0sCiAgICAiYnVmZmVyVmlld3MiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA4MTYsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDAsCiAgICAgICAgICAgICJ0YXJnZXQiIDogMzQ5NjIKICAgICAgICB9LAogICAgICAgIHsKICAgICAgICAgICAgImJ1ZmZlciIgOiAwLAogICAgICAgICAgICAiYnl0ZUxlbmd0aCIgOiA1NDQsCiAgICAgICAgICAgICJieXRlT2Zmc2V0IiA6IDgxNiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDgxNiwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMTM2MCwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MgogICAgICAgIH0sCiAgICAgICAgewogICAgICAgICAgICAiYnVmZmVyIiA6IDAsCiAgICAgICAgICAgICJieXRlTGVuZ3RoIiA6IDI4OCwKICAgICAgICAgICAgImJ5dGVPZmZzZXQiIDogMjE3NiwKICAgICAgICAgICAgInRhcmdldCIgOiAzNDk2MwogICAgICAgIH0KICAgIF0sCiAgICAic2FtcGxlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgIm1hZ0ZpbHRlciIgOiA5NzI5LAogICAgICAgICAgICAibWluRmlsdGVyIiA6IDk5ODcKICAgICAgICB9CiAgICBdLAogICAgImJ1ZmZlcnMiIDogWwogICAgICAgIHsKICAgICAgICAgICAgImJ5dGVMZW5ndGgiIDogMjQ2NCwKICAgICAgICAgICAgInVyaSIgOiAiZmxhZ19yZWQuYmluIgogICAgICAgIH0KICAgIF0KfQo="
};
}

if (typeof module === "object" && module.exports) module.exports = JOGO;
else window.LDA.registrarMinijogo(JOGO);
})();
