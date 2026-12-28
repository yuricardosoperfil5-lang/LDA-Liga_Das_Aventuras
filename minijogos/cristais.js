/* ============================================================================
   minijogos/cristais.js — Caça aos Cristais

   TUDO deste minijogo está neste arquivo:
     SERVIDOR  -> regras, pontos e vitória (roda no server.js)
     NAVEGADOR -> cenário, controles e o que aparece no celular
     no final  -> arquivos embutidos (texto enorme): sons
   ============================================================================ */
(function () {
var JOGO = { id: "cristais", ordem: 3, servidor: servidor, navegador: navegador, sons: sons };

// ================================ SERVIDOR ================================
function servidor(lda) {
  "use strict";
  var register = lda.register, r1 = lda.r1, mulberry32 = lda.mulberry32, rankDesc = lda.rankDesc;
  register({
      id: "cristais",
      name: "Caça aos Cristais",
      desc: "Colete mais cristais que todo mundo antes do tempo acabar.",
      visual: ["gem","#da77f2","Coleta"], // ícone, cor e rótulo no lobby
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
}

// ================================ NAVEGADOR ================================
function navegador(motor) {
  // Peças do motor 3D e dos personagens usadas aqui (os nomes curtos são os do código original)
  var $t = motor.aviso,
    Et = motor.efeitos,
    It = motor.Mesh,
    Ua = motor.ilha,
    Wd = motor.OctahedronGeometry,
    _t = motor.som,
    ba = motor.MeshStandardMaterial,
    xt = motor.Group,
    yr = motor.placar;
async function AS({ root: e, blueprint: t, snapshot: i, players: r, me: a, P: n, net: s, setGround: o, isActive: l }) {
  let h = t.radius,
    c = Math.ceil((h - 1) / 1.732) + 1;
  Ch = Ch || Ua(c, { keepClear: (E, S) => Math.hypot(E, S) < h + 1.5, count: 160 });
  let d = await Ch,
    u = new xt();
  (e.add(d, u), o((E, S) => (Math.hypot(E, S) <= h + 1 ? 0 : -1 / 0)));
  let p = new Wd(0.42).scale(1, 1.5, 1),
    _ = {
      1: new ba({ color: 3397375, emissive: 688040, emissiveIntensity: 0.9, flatShading: !0, roughness: 0.25 }),
      3: new ba({ color: 16766011, emissive: 11565568, emissiveIntensity: 0.9, flatShading: !0, roughness: 0.25 }),
    },
    M = new Map(),
    g = {};
  r.forEach((E) => {
    g[E.id] = (i && i.score && i.score[E.id]) || 0;
  });
  let f = (E, S) => {
    let b = new It(p, _[E.v] || _[1]),
      R = E.v === 3 ? 1.5 : 1;
    (b.position.set(E.x, 0.95, E.z),
      (b.castShadow = !0),
      b.scale.setScalar(S ? 0.01 : R),
      u.add(b),
      M.set(E.id, { mesh: b, c: E, base: R, t: Math.random() * 6, pop: S ? 0 : 1, sent: 0 }));
  };
  ((i && i.crystals) || t.crystals).forEach((E) => f(E, !1));
  let y = () => yr.rows(r.map((E) => ({ ...E, val: g[E.id] })).sort((E, S) => S.val - E.val));
  return (
    y(),
    {
      info: { crystals: M },
      update(E) {
        let S = performance.now(),
          b = l();
        for (let R of M.values())
          ((R.t += E),
            (R.mesh.rotation.y += E * 1.8),
            (R.mesh.position.y = 0.95 + Math.sin(R.t * 2.2) * 0.13),
            R.pop < 1 && ((R.pop = Math.min(1, R.pop + E * 4)), R.mesh.scale.setScalar(R.base * R.pop)),
            b &&
              S - R.sent > 400 &&
              Math.hypot(n.x - R.c.x, n.z - R.c.z) < 1.5 &&
              Math.abs(n.y + 0.7 - 0.95) < 1.6 &&
              ((R.sent = S), s.emit("g:action", { type: "collect", data: { id: R.c.id } })));
      },
      event(E, S) {
        if (E === "g:spawn") f(S, !0);
        else if (E === "g:collect") {
          let b = M.get(S.id);
          (b &&
            (Et.emit("collect", { x: b.c.x, y: 1, z: b.c.z }, { color: S.v === 3 ? "#ffd43b" : "#5ee6ff" }),
            u.remove(b.mesh),
            M.delete(S.id)),
            (g[S.by] = S.score),
            y(),
            S.by === a && (_t.play(S.v === 3 ? "gold" : "collect"), $t(S.v === 3 ? "+3 cristal dourado!" : "+1 cristal")));
        }
      },
      dispose() {
        (e.remove(d, u), yr.clear(), p.dispose(), Object.values(_).forEach((E) => E.dispose()));
      },
    }
  );
}
var Ch;
Ch = null;

  return { montar: AS };
}

// ============================ ARQUIVOS EMBUTIDOS ============================
function sons() {
  return {
    variacao: { gold: 0.02 },
    sfx: {
"gold": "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xMzIxOGZ5/k4s9anZIxMvWW//Jp1BONylnDp00NjE4McsHsO0ilyRv////+cLP////+bf//Z//6qLEiIBZYaFAArXnOS6ApuAIn/+2DECIFPIglDoO6FkcjA6HSuTLK6Ch44ABe3MXji4g8Wt9IZFZv8N01fHfpZjqR6RiMcBjGwKBjygstC0UiSKS2/TJb//QCECCgo3b/9RKjQWyPvDuJmDsT6ADC5v/+v/9T5HBcT/////MgRBW/////qDvFRT/////sNFkBK1QkGjfcoYCbaQPPORdvGhGGBaB4ACg0WtcqUxqlyxSZ26xKDSCs5xNAzV0EyAAdcAoAnzMTYM4n/5Klr/+tQROOhf/68eWXXqxEzBNR8nEwC0n/////U+PgLy/////zoUE/////+OUQikv////ywTNUgWoABKBIUABz8Yd97WMxBw5Q+7AD/+2DECoAPugk/pW6FUcdA6PTdxLJCCmGZx9FaHEZEZuZJzzs6CH1Bl/Ik/djbUssCmg1riFTjDJC3Fp2/x8o//1pBANBQ4a/+p8pFl2U6q6g3BfMEy4LnMAM+OKj//6v/1Ph/AYGb////+UARDDX////+sa5VV/////ODNaGBdGAYqGxgAEb+5p2V2xaBYs4qPzkmBoR9I+gBL1P7TUtrHqKSL9YzmPLalnDHuxsAqA8RooREV0yX/yif//4tIVDf+ytxhvd6Kqw75OG54siEB0DFN/////U+JYIF/////ymKDS/////yNN/////9RRVAWsgJqBIUACj+Vv5I3QdtckNtYTn/+2DECoAPVglBpvKFkebBKLTdzOrQwMIn04+cisHCwIh+xL7GeCabeoTzknvu2tRmM4Bg2ggAX0xcgzBu3/n//9yoFFLf+250mNvxqFsqE8OUHlLAGBPFxf/+v/9R/C8A03////+sigbMj/////ihxtrb////8jw5z1sCWsAxQRDAAUf0Y07TKVVoBZkghZkCGM7I+TmEgl+pbLrOXD60kesVtlRvRS60iGgC/E+pQt+BvERE2b/U///FCBRLf+9lsLagknUt6i+REiQzIhKCEB0GkUf////U+IkJp/////mwYl/////1h1xUzrf////mIfRqlUBa0AoqGhQAC/mIbpH/jDn/+2LECABPCglDovJlkdrBKDQd0Opv4u9AIsOYMGRxAdjQSXfMXZi7rZgg/xOrSD0qlnDHuxXAPCHBmiAamJGYL/6n//1hAAFgof/vOF9Jf6yNJ4uk8MsH6mQCzit////6nxahFn/////lEMTf////6YaiGbKa/////ywP+kgOxAFnBN/uHWkvUwuCG7pOKJjMUbaxrbFhp1ZdLbWPWUv47sYxBFCgWyK61GY1ACXAsgvpjgGQPt/7/++pYRFDpV/9dUiS2+yQvi6XiZHNELGIGDDlV////+rl4NMf////9ZkHEv/////SD9AoGKa/////zhNOQFtIBioTFAEj///5uITcgV2W//tgxAkADt4HQa5SMtHbQSe03dCqsl8OOO0wMD5y0LBwRZFEa1XLejN2fxUGkau1JEvdaQ6QMSrEapLHKFxGr/9T/+l0QhQI+l/9tEqLdffFNMjEyJ4cKQCsP////+rkeFB/////UaAgB7////9ZwI4Q4xd/////nDqAkZAKVCIgAFP+7E9AUFtwiboLBo6CGlMTgEUCIlb6dKxq7Ov6hAPHOSWikiYGOzmhEwDqIODlQwFDinqX/1f/7sJuB08tt/69jP6+NxaSKJsiBJW3////q5MhQw3//f//jnhIm/////60AsuLCCX/+3//TE/vXUBLkAo6GhQAHfoVmosqwWB5yLt5//tgxAoADd4JQ6Vuh1HBQSi0rVCyCjAhUbtEKlixqrGqXLFK7dYgpk62mgm3UmOgAFMMgmmLIEACu3/V//0BIwUJG7f9Xlj/i7SRSSJlQOGf////UnjOBeTf////rKgC4B/////8myor////+WSM0ICWoByUODAAO/wzvSVpCVcofdaDcws+OUzYurXRdk1He6gh84HF5Wf2S61EaAahIKqM0JyNX/6Z7/uj1Bwxyl/+13LAyKD/WeDqGJeMSKjNQcGb////6eHUDwt////+ovBcKe/////yiWv////9hwsqYF2gCswaGAAr/3lSw6/TTYs/Km1KISgDjuK06lyLqSNF0X6x//tgxBIADR4HSabqBVGluGj0rUiqPTyWbUicLvsbAMg2mUNUZ1L/1//9QtIcxv/tZMSd623xLzI6ZF4kYW8n/////n8NEGC3////8xHE/////+dPf////6i2gLYgHZQ2MAQ7/OxbqSt2KeGGtwwFzJ1zDUXkz4boJsZpt6hBVpv6k0PTJgDHBbE0xZgoA3/86//+5cCit/6tRREoIr3S4iBfLiZcFzqBsFHv/+v/+fwkw8//+3//KBWR/////yPPf/+JqkBboA7MHBgADfublTPq3KZgJYGaHGT0GhptbWMus5cdavilnlxXmpe9RKhDkpqkmMI8//RLf/+sUwRqh//WcFko//tgxCCCDM4JSaPmZ1GVQOk0fUTaf41yoWydIaJYsLAp/////P4REa/////6iR/////5G/////9Q8MwJZRIMAgb9D8M3IVPLH/ZxTo2HKAjSL6pYOqWg34xGr9akfRLwGMLc0PZDGpeRf/MC3//rEUJv//WZCpJa9DLBPE6RIZYOhUF6kv////n8M+PP//q//8jyTV/////s/////+cIPWBLWA7KGxgAGv98atBBcxH2wSUq6Na5tvrPZbax6ylq6hk3pepavTLgHKCSG6YngUgn/5Yf//WJcHbf/+osnF1/UcJkhw5ouUMVIh/yq/////U+G6JB/////6A9/////8sf//////tixDKADQ4JR6biR1GoQOh0rVEi9ZAtCAkrAlkCQpIBP6orRdxJfDjT5xfwPnNrKsdRGVVclvfrFmLot7JdZwa4FHI55ggRMbZ5/+cb//jPAwG//+w8N/WWSgWTInhiG4gCMU8////+cNrBaoNIPt////+oRp/////yU3/////OkypACVgO2BsUACv/c5E24St9F5xwhhAK0Uajf4VjV2TdXmAd1BT+tJHpIjlAZJUG1HlB0IYpJ5F/9I9//ybBgl//8sENU2v0C+XHMBCcwCQQqP////1c+Hgf////+ZiCf/////F5v////+sczQgJKwHpAiCf0VDqKR2J+DrQiAk6B1n5y//7YMRBgE1uCUGm5ojRnkEoNK1NIhpquWJkikytYyz2+tXZMigH1QXYT6Yrgxif/rb//YP+DEv/+qmJk/r1EcWisTo6RIjoCWnf////Vxrhdb/////QHI/////4pzX/////UQ3TIAlYMsgZFAAf/ZYg+8ohtpErGFHxLnNDvdLRuzoM/xmWv9ktSzg1wEQRlzBATmHPJZ2/1//9QQgwWBJ//50XAzr24vS8XS8OcI5MgMEGKzf///9XG6HA/////7kB/////5NJ3/////OEwgBJQHYwiCf+2WMadlL6qOlBq8tgbHpdSRdm23Gk/9SPSMRygMkwC5R5QrooE2R/6//9ZwIjRv/7YMRQAE02B0Gj4ojRnsEn9KzRGnF//1nBZKHU7qiXFksGJOjaYBQ2Sz/////x8h4f////9hkv////9aI9rf////84OXpVQAEgNsgSFAAd/+dJG38XfSMDBYzqyzP6epngt7r1jw1f1q7JkUA+sC7CfMxPAtCf/3//rSBocC3DV//6Qq3vvrF6XC+xTFmGYIolf/////QGD/////ph9f////+IwGKtP////8zFiesAAOAS2Bk//1qKZGC7OBKg3gki8rGqTJs6tZwUu7fdktSzgvwCJox5ggHvhcslj7f6v/9nFmhSgWn//nSAIq76hrHzU2HKEhOAKRl/////kYPP////+//7YMRfAE0CCT+lZmkRmkEntRpCOgPv////9QZ8PV/////yiOBlAADoMtYKEAB//3Jwd4nxxNoI2guD1spYlktpmBoAnH1qR6RiMcBlmgKAjyh0jmpf+r//UZgkEAlBJxNv+3Lv+51EyLpMjlGIcqVX/////j8Qn////+WAcQb////+wm5SCX////5gJxaWgMB//qTLhFxlEw1AC6kCJNrJ0/0kBqs31Jq/+4U7kHjEPIRenGMHQn///2SrUWQnoMfMl//TabXrqutIyOpE8QVILpku3////VzISR/////0B1giWr////+sX493/////MhM3rUAACASVAoMADy4Q8VwzCQgQP/7YsRvgs0iCTupoo7RkkEm0SzPAhNyXaedHfUcZIcpJ/71qOlgRMATiKyUDQkxtnn///1pWSLoFQwEt49Hn/+u3/WtrGaADiBUf////qbHWDgH////6jMcglzf////+44BNTq/////zozC6AAA4DJWExAA//PKrEsVFg6cEwNj2za3prbrRLLr/Uj0kRygMkmC7jyhXRWpsj/7/9fTMAvWBaESaD/70KkVLf8yuyJksBcOj////6mxuhcT////+gkDYg0/////qDuEl/////mBIsoAAAVwCG9DgwAf/0C+QQWWXAt2Cm4dpcXKJktLveouf6//+FO7ByxDwkvriuDGJ/+p/+7/+2DEgQANAgk1oQKBEZnBJzQcUVrVLLAT6FlhTUv/7T7/5ipdI84Ahi23/+v/9WsXoUS3////6yHgaTn/////6Am4dhgr////8yFlvSAA0wHKgiGAM9b1NxBucwVbkiIYe2/w2PJd101OJTTS/vqWcFPAhRGdMEBviplp/+r/+kiXgKCQFQhEUv/60G+rOJtmZgFoZp////96zUN5Q/////WOYAYIf/////FrGAc/////lkQtogAA2C5WEQyBzOxPwi+xEPUKbOTTY02OW1Nq1iFFoMv1I9JEgQGWSBdx5QrorU2/9X/92NwIBgVUjwboK1f8tf9bOyJwsg3QMVf/6v/71i3/+2DEkYANbgk16mZ4AaHBJrQMUOIEVV////+orAhAnv////8U0bym/////LIlHLIBy0IhgDCnqSt9ImOWPyR3jbZzzs/VSpCe0nNmW6lJodkyKAZMcHMN0xjByE//U3/61FMEkwBz0nE0P/1G//q1IqD8T///V//fEsFv/////yZDLB//////F+Qim/////Oi5tEAAKAKRhAIAL/iUPNdSGlIXNHzHsNZNLci6bI70mZBMWpG32fUssCngIuizy4gNMSctP/7f/UsyI0E5wGdBkWRVf/1pf/+BUYaf////fDrBdd/////7gKF/////9YXiVXb////8mAUGnuZAACwDf8QDAD/+2DEn4INNgk1oGqJEY1BJvQMURJf/Okp4Ya3DAXOnjIKedTPAzQXWvfUMr7vqR6RiMcBmGQbEaqFmigTZv+v/+ikXQIogLox6PP/+oq//orSWEAlH////1IVFsUZP////+QwAoQa/////0xlSumv////6x9B76UuAAiYC2wYEAA39zKl2agl6hE/O8qbkmbFrJsikzp/iyk1srutLdjccAG5JAsUImZihBXE1f9f/9kzQPmAbzDvNE16/+b//0mcGggkm////5gVKAJgxHhu3////0BSYJiy8j////+kFqEk0/////0xSzyoAAkAmmDAYAG/5AOWP+xB/wAFHVB6Zz73NnH/+2DEsQANRhExoOqKka9BJnQdURga1KT+RHd19nrUZlAP+BitobeTBoM2J/NH/63//UsoAhJgFhi+gn1/9X//QD/lR////+cKlQNTIKHE/////0xwAYsQn/////UEIYbCj/////5ZGQABIAtsEwwAN/0DzEBs8essRDHr33TinbRqk1lV9xhdXpI60iiJ6Az14LNGqRARcJs3/RP//1nAmfAsiMVf////Usc5f////nCWwhRg5x/////QIEAMxPP/////CQITBR/////8lSfAADoDFoJDP+5Je/DJ5AW+DXZJFrVLlVyx1/jYZkfUtLdjcaACo4HJCJl8ag/L/9T//1qCSMH/+2LEvgAONgkvoWqKgbVApfQt0VGAUf////8PhLf////nCWrCBSFJrf////xqgSXGzf////qBoQDSCwf/////MQ9RpRUAARgPfhAIADf84SvKHTeAV3N+h1FOKPh9npur4pddK+tT6kygIzAy2UL7kULg54yZ5/+r//qCJsSZP////9agx40////9RVrBoXBZSh/////IwGAkf////6AJhgcAKBt////+RgoFqQAAoA9YEAwAe/7OeLY8kGAID4AVQDlg9UiyJeRSpLqfWOZt+jvWNaUqHGRQwcFUuQuUUqbN/1f/6zgSWhdQdV//v/1bImRRAeDLv////pGtMEiIKGTR//////tgxMcATOoHL6FqioGUQSW0XdFY/ybC0s2/////dET+FCpGGS/////lIQMfrQAA4BR6CgwAN/0PKIbZQ+4WTHURtXaHY6aG7P9VQx9n9S1Wdj5CAuDCiAiZmNQfS//U3/9ZkCRkCUA1f//b/r6kTILeCSb//X//XWIQiwof////yYDLhr////+o6Ew4jU4pv////lkgS6AAcE4AAAZ/3NrSlwmQmAth8puiqHCTuy4upIv/WP1m+zqWYE2MYBEFgZggIGFwCKAHMFlidzR//b/9zxWAMDoIpYME+gpalf9f/V7ngMRhATA+z////1mdw2QOPQ/////YVuA4Lk8j////1LQJ//tgxNiADQIJL6FmioHHQSV1XdMAsAwKhv5DzFD////0ygCgRNHzJQAYIiBQAAJb/poF8igrcQoBgUVgbPGgKAEToX0E1f9Q5LN+6OOWNaARkCMw0AcXRnIVqI9Kzf9bf/0CbAcMAVwjsN0FLq/7/9fqKYGSVkTQ//1f/rN6QNBQXG/////pjgAx5RH//q//6QZABgEpo/////mQEiZ/meCE/61HSwP4boBZRgakNAe0A0KRYiImyLt+0c5du9asuX5x70YAPRjVon24YdQRkdV/1/+1SywM+BTMB5CI5Bmgg7Jf9v+rpGI+gMjgGaRV//V/+iW3MgisC0pP////9ASkBulp//tgxOOADToJLaFqioH/QiQkfdVQq//+v//TKAFSQLBjFJ/19X//zgioBgYzUzlRAAwy0IAAAlv/TJwg4sgZsBoCAbOC4XuGdKSzJFS/7C4Wprfsl+8K8ADICaNcgoLciMCUxBMqP/1//qWkRoJugCgZPI/////cugURjZdv///9R91BCOGQX/////FdAx4wvN/////HKG1S////9pdDLJ6WG9/1HTApjOBg8CCmCE9hqsFBMLaVjV2f/K3/RxyqxJpIhCRk6lGPQE4sqEBQ6UrM/+t//uibEVANrAjzijFV1qX////QIuASeDtmj//1//nCSqBNMCjRf////ugXxGQCFZMp//tixOaATwYRI0rumAH+wiNFXdMCf/6v//EIBRkX//rV//rEsCzCpRU6wAcAIS29S9kzQrjBAweLgCzcAwDQbxDml5FLb9Za/1q7y3OQOngV04lGLXfcSAT0nX/qf/9nJwBcgArSHeaJrrX/3/6/WPgCzEgCal//3/+cK1EGpYKRf////3QIgBglyv////1mAY8QQwQ////9SxfAKD35fCQAIA3uzvqWgZkwMeFuAMBocDTZ2BgABwUG+Wj7Pr/N/++rtSJtwEYPM+R8wCCWGP4KXE7lp/+cf/9SZMARBgDniLoJug//of850TIdIHNECNTZH/+r/8pEkxiDUsCKal////9ZgP/7YMTjAk5CCSFK7pgB2UEiwV5TAGrwEwyp//ep//vdgxuGkFBD/6///qKYN7JoZ5UhP/dki6K2AwIWwN6BALKgGgKM0XUkX/6H/45Y0z6ioEZBnBC1AtYV0UqbN/zn/9SywEJkBg8YqXb/6P/O92K4HWhh4zz3////Mi2iYhMgCIyl////1VE2JIBi1w9t//r//2WEAsOBOM3/96vv/I8OjbnwZ/0Pwp4YXOYIeHkJ40BKxyzNv/r/+zmhExOAHjBASkClyBjGDlJ/+r/+pZkEBsOULv//f/nHao6LQB0/wpQzQT//V/+kW2MQmSE4pf/9//1JlAQGAzg8YJs3////3BICGf/7YMTmgE7aERcK7pgCBkIiYV5TAEUa/q9a//+tQvw9I3chBH/+rs0z0Luxzpmy0WEn5lxqk3/V/9ajpGBg8DHyVCw0hhcJIn2f/2//omQIAmCImFV2//t/1s7IlISEDHizEomS1f/pN/9RWWwQhhz7f///+pYd0EQbGkapXb1f//+DUAhQCnD3/ZDv+r9aRAQUEBaTWowDhQAAZABnPbSymZ0kba4UB57Zoga9U3pfuyldH/Utdki6KSBIdA4VEgYEaRFL/7f/2PigQWOJLO3/9f/qRSSJkP2ABTQIgMTps3/62/+orVA1CQnBP////9McwBcCI/////1hABwcATJm9f+/V//7YMTiA85SERIK7pgBvUEiAH3RUP6xLAbynFuxsgGQAAJkAdbS1FTdSPsIHdJkH0pHhMDWXR9Xs//fWgZkAAJLC+L6ZobP/9Gv6vWomwQFgCupOJoXq/6v+kipE1J4SiBlfoUMj0edv///zhtQBMoCixP////6ahSQGKAkik3/+r/+yYgqDhpeRV/V3bfdVX7DHAHLiXQUsuhyf7PhbnHzMGPz6CFA5K2NVUkVf9X/9nPAClgocK5mSiC//V/+pZkRoQwgSCk0irZ/+3/OqTU5UFjA2iwEQ8iBuaJr/9X/5YJ5FECo4HdX/////YS8gw7kf+r//r2qC/QOUkpVVa1mqvfbdv/7YMTpAE6KEQwD7qqB2cIhcH3VUP1CshvBrZoGP39D6leIMjAjI7EFYZQuTX2dvt0f/rUsyFCgA8QJATJi8Vm/9X/7opEVAXjAqnGEedalr///qdqi+ISAa8cISF8wTb/6v/diOJ41IaCYIBkiZLV////1LIqAwib//tV/9aRiAuBBSCNwy2qrWy9rfsupJbVng+pg2wGf+0otDIVjAfUvxGqW2kUv/V/+zmg2wBwAKNx2EwPsgKv//+vQNycASgA9IQZM0TTQdH/pf9bOyzgvwMgpEATJav/1t/8hxJF0dIaMAdpIsilV/9//9xKgLISdS///pX9apwh4DkIEkpDnPW/2rf/7YsTrg092EQVj6oqBycEfwH3RUa6/she8pBgtZucISkAJmAMAABryalnhTwwFQRxzjXaDPi2fW31+r2qWcKYfgBubwNiibNydMH/9H9XU1R0jBcQGrCEaYJvt/2//0SaAXICZGrt/+v/7FIrF0hoZMA0NIkil////00CBjDJ5v////oF8LAiAJuXW+r72ffXb7EeJUnQiBO3+pajovAhMAcRN4fUiRqk3/pf6+WOVLDQoHNlTGsLnzYgwcRq//W3/SZEyJogwMIX0LibNRV///1qsfGFAEkLAps6v///rJw8iVE9AawGcJ0UUm////0DcNkFuO///+v0uZBdh7m5q//vq9v//+2DE7QPPTgj4A+qKieJBHkBdUYlnCtADiNibqNlMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUAVP/s5qmPEHUF7ANIdQsR7LS///ro8v0UbUFEJENwM1GZpgbwwpg////RMUhPQ/CmA6RHDeaGCaD///6SKnHCIEMGF5H43QT///+swLRhRARKAkQ0kA+z////qrJUT0kCkau3///+kYni8gbf///+kdPD2OnpVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+2DE64BPBgjtoOqKgd7CG1UtNwBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+2DEwwPOygq8JuG4GAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU="
}
  };
}

if (typeof module === "object" && module.exports) module.exports = JOGO;
else window.LDA.registrarMinijogo(JOGO);
})();
