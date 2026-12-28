/* ============================================================================
   modelo-de-minijogo.js — molde vazio de um minijogo novo do LDA

   COMO USAR
     1. Copie este arquivo para minijogos/nome-do-jogo.js (sem acento e sem espaço)
     2. Troque as 7 linhas de "FICHA DO JOGO" logo abaixo
     3. Preencha os quatro pontos de entrada: iniciar, atualizar, terminar, pontuar
     4. Suba para o GitHub. O server.js acha o arquivo sozinho.

   O MOTOR JÁ FAZ SOZINHO
     criar o herói que cada um escolheu no lobby, joystick e teclado, pulo,
     câmera, mostrar os outros jogadores, contagem 3-2-1, relógio, resultado
     e pontos do torneio.

   Do jeito que está, o molde já funciona: uma ilha redonda onde todos andam,
   ninguém marca ponto e a rodada acaba quando o tempo zera.
   ============================================================================ */
(function () {
// ----------------------------- FICHA DO JOGO -----------------------------
var ID = "meujogo";                       // letras minúsculas, sem espaço, único
var NOME = "Meu Jogo";
var DESCRICAO = "Explique o objetivo em uma frase.";
var VISUAL = ["gamepad", "#4dabf7", "Novo"]; // ícone (gamepad, gem, ball, paw, star, mountain, spinner), cor, rótulo
var DURACAO_S = 60;                       // duração da rodada, em segundos
var ORDEM = 7;                            // posição na lista do lobby
var RAIO = 16;                            // tamanho da ilha, em metros

var JOGO = { id: ID, ordem: ORDEM, servidor: servidor, navegador: navegador, modelos: modelos, sons: sons };

// ================================ SERVIDOR ================================
// As regras. Rodam no server.js, iguais para todo mundo.
function servidor(lda) {
  "use strict";

  // INICIAR: monta uma partida nova (começo de cada rodada)
  function iniciar(partida) {
    partida.jogadores.forEach(function (j) { partida.pontos[j.id] = 0; });
  }

  // ATUALIZAR: roda 10 vezes por segundo enquanto o jogo está valendo
  function atualizar(partida, agora) {}

  // Ação enviada por um celular. Exemplo do lado de lá:
  //   cena.enviar("peguei", { numero: 3 })      (o nome tem no máximo 16 letras)
  function acao(partida, jogador, tipo, dados) {
    // Exemplo: marcar 1 ponto e avisar todo mundo
    //   partida.pontos[jogador.id] += 1;
    //   partida.avisar("g:pontos", { pontos: partida.pontos });
  }

  // TERMINAR: devolva true para encerrar antes do tempo acabar
  function terminar(partida) {
    return false;
  }

  // PONTUAR: mais pontos = melhor colocação (o torneio dá 10, 7, 4 e 2)
  function pontuar(partida) {
    var lista = partida.jogadores.map(function (j) { return { id: j.id, s: partida.pontos[j.id] }; });
    return lda.rankDesc(lista, "s");
  }

  // ------------ ligação com o servidor (normalmente não precisa mexer) ------------
  function largada(slot) {
    return { x: lda.r1(Math.cos(slot * Math.PI / 2) * 3), y: 1, z: lda.r1(Math.sin(slot * Math.PI / 2) * 3) };
  }
  lda.register({
    id: ID,
    name: NOME,
    desc: DESCRICAO,
    visual: VISUAL,
    durationMs: DURACAO_S * 1000,
    create: function (ctx) {
      var partida = {
        jogadores: ctx.roster,                 // [{ id, slot }]
        pontos: {},
        sorteio: lda.mulberry32(ctx.seed),     // partida.sorteio() devolve um número de 0 a 1
        memoria: ctx.memo,                     // lembrança da sala entre rodadas
        avisar: ctx.emit,                      // partida.avisar("g:nome", dados) manda para todos
        avisarUm: ctx.emitTo,                  // partida.avisarUm(jogador, "g:nome", dados)
        buscar: ctx.get,                       // partida.buscar(id) devolve o jogador (posição em .st)
        mover: ctx.teleport,                   // partida.mover(jogador, { x, y, z })
      };
      iniciar(partida);
      return {
        blueprint: { type: ID, raio: RAIO, spawns: [0, 1, 2, 3].map(largada) },
        start: function () {},
        onState: function (jogador, posicao) {
          if (posicao.y < -10) ctx.teleport(jogador, largada(jogador.slot)); // caiu: volta
        },
        onAction: function (jogador, tipo, dados) { acao(partida, jogador, tipo, dados); },
        tick: function (agora) { atualizar(partida, agora); },
        done: function () { return terminar(partida); },
        ranking: function () { return pontuar(partida); },
        snapshot: function () { return { pontos: partida.pontos }; }, // para quem reconectar
      };
    },
  });
}

// ================================ NAVEGADOR ================================
// O que aparece no celular de cada jogador.
function navegador(motor) {
  // INICIAR: monta o cenário (antes da contagem 3-2-1)
  async function iniciar(cena) {
    var raio = cena.planta.raio;
    var ilha = await motor.ilha(Math.ceil((raio - 1) / 1.732) + 1, {
      keepClear: function (x, z) { return Math.hypot(x, z) < raio + 1.5; }, // sem árvores na área de jogo
    });
    cena.raiz.add(ilha);
    cena.definirChao(function (x, z) { return Math.hypot(x, z) <= raio + 1 ? 0 : -Infinity; });

    mostrarPlacar(cena);
    cena.ouvir("g:pontos", function (dados) {
      cena.pontos = dados.pontos;
      mostrarPlacar(cena);
      // motor.som.play("collect");  motor.aviso("+1 ponto!");
    });
  }

  // ATUALIZAR: roda a cada quadro. dt = segundos desde o quadro anterior
  function atualizar(cena, dt) {
    // cena.eu tem a posição do meu herói: cena.eu.x, cena.eu.y, cena.eu.z
    // cena.valendo() é true só enquanto o jogo está rolando
  }

  // TERMINAR: desfaça o que você criou fora da cena.raiz (geometrias, telas, timers)
  function terminar(cena) {}

  function mostrarPlacar(cena) {
    motor.placar.rows(cena.jogadores.map(function (j) {
      return { nick: j.nick, color: j.color, val: cena.pontos[j.id] || 0 };
    }));
  }

  // ------------ ligação com o motor (normalmente não precisa mexer) ------------
  async function montar(ctx) {
    var desligar = [];
    var raiz = new motor.Group();
    ctx.root.add(raiz);
    var cena = {
      raiz: raiz,                 // ponha os objetos 3D aqui
      planta: ctx.blueprint,      // o que o servidor mandou
      jogadores: ctx.players,     // [{ id, nick, color, character, slot }]
      meuId: ctx.me,
      eu: ctx.P,
      pontos: (ctx.snapshot && ctx.snapshot.pontos) || {},
      definirChao: ctx.setGround, // função (x, z, y) -> altura do chão
      valendo: ctx.isActive,
      ouvir: function (nome, funcao) { desligar.push(ctx.net.on(nome, funcao)); },
      enviar: function (tipo, dados) { ctx.net.emit("g:action", { type: tipo, data: dados }); },
    };
    await iniciar(cena);
    return {
      info: {},
      update: function (dt) { atualizar(cena, dt); },
      event: function () {},
      dispose: function () {
        desligar.forEach(function (f) { f(); });
        terminar(cena);
        ctx.root.remove(raiz);
        motor.placar.clear();
      },
    };
  }

  return { montar: montar };
}

// ============================ ARQUIVOS EMBUTIDOS ============================
// Modelos 3D novos, em base64, ex.: { "assets/models/world/coisa.gltf": "..." }
// e para usar: (await motor.modelos.prop("coisa")).clone()
function modelos() {
  return {};
}
// Sons novos, em base64 (mp3), ex.: { sfx: { apito: "..." } } e para tocar: motor.som.play("apito")
function sons() {
  return { sfx: {} };
}

// (deixe esta linha no fim: é o que liga o arquivo ao servidor e ao celular)
if (typeof module === "object" && module.exports) module.exports = JOGO;
else window.LDA.registrarMinijogo(JOGO);
})();
