# Contexto do LDA — Liga das Aventuras (para o Claude ler antes de mexer)

Jogo de festa no navegador do celular, 2 a 4 jogadores, 3D (three.js) e multiplayer (socket.io).
Servidor Node 18+: `npm start`, variável `CLIENT_DIR=.`. O mesmo código roda em **três servidores, em três lugares**:
- **São Paulo, Brasil (Hyze Cloud, principal p/ o Brasil):** https://lda-liga-das-aventuras.hyzecloud.app
- **Virgínia, EUA (Render):** https://liga-das-aventuras.onrender.com
- **Oregon, EUA (Render, antigo PartyGame):** https://partygame-4b6x.onrender.com
Todos fazem deploy automático da branch `main` deste repositório. Sala só junta quem entrou pelo mesmo servidor.
**Link oficial de jogar (para compartilhar):** https://yuricardosoperfil5-lang.github.io/LDA-Liga_Das_Aventuras/servidores/
— página de escolha dos três servidores (arquivo `servidores/index.html`, com fundo/logo da tela inicial, sem medição de ping). O botão "Jogar" do README aponta para ela. A raiz do GitHub Pages abre o jogo estático, sem servidor de salas: não compartilhe a raiz, compartilhe o `/servidores/` ou o link direto de São Paulo.

## 1. Regras para quem edita

- Não mude comportamento que o dono do jogo não pediu.
- Responda em português simples. O dono não é programador e sobe os arquivos no GitHub.
- Devolva o arquivo inteiro, com o caminho (ex.: `minijogos/bola.js`).
- Cada minijogo é UM arquivo, com os modelos e sons dele no final (base64). Não crie pastas de assets.
- Os arquivos têm texto base64 enorme: leia e edite por trechos (busca), sem imprimir o arquivo todo.
  Nunca reescreva o base64 de memória.
- Heróis só em `compartilhado/personagens.js`.
- Toda mudança no jogo sobe `PR_VERSION` e ganha uma entrada no topo de `PR_NEWS`
  (em `jogo/perfil-e-conquistas.js`, onde também ficam `PR_XP` e `PR_ACHIEVEMENTS`).
- Se precisar de um arquivo que não recebeu, peça pelo nome.

## 2. Arquivos

| Arquivo | O que tem |
|---|---|
| `index.html` | HTML das telas e a lista de `<script>` |
| `jogo/tela-inicial.js` | `window.LDA` (registro e carregador), CSS, ajustes ⚙, modo PC, tela cheia, desempenho, motor 3D (three.js), movimento, câmera, cenário do hub |
| `jogo/perfil-e-conquistas.js` | versão, novidades, XP, conquistas, perfil, telas do hub |
| `jogo/salas.js` | socket.io (cliente), criar/entrar em sala, lobby, telas de partida e resultado |
| `compartilhado/personagens.js` | 6 heróis, animações, retratos, classe `Avatar` |
| `compartilhado/sons-gerais.js` | motor de áudio, cliques, passos, vitória, música |
| `minijogos/*.js` | um arquivo por minijogo (servidor + celular + modelos + sons) |
| `server.js` | salas, rodadas, placar, validação de movimento, carrega `minijogos/*.js` |
| `modelo-de-minijogo.js` | molde para minijogo novo |

Partes do `jogo/*.js` vieram de código minificado (nomes curtos). Mexa com cuidado e em trechos pequenos.

## 3. Personagens

| Nome no código | Nome na tela |
|---|---|
| `Barbarian` | Bárbaro |
| `Knight` | Cavaleiro |
| `Mage` | Mago |
| `Ranger` | Arqueiro |
| `Rogue` | Ladino |
| `Rogue_Hooded` | Encapuzado |

O herói escolhido no lobby é criado pelo motor. Para um boneco extra:

```js
var boneco = await LDA.personagens.Avatar.create("Mage", { nick: "Guia", color: "#4dabf7" });
cena.add(boneco.group);   boneco.set("run");   boneco.update(dt);   boneco.remove();
```

Animações: idle, walk, run, jump, fall, land, win, lose, interact, hit, spawn.
Cores dos jogadores, pela ordem de entrada: `#ff4d6d #4dabf7 #ffd43b #51cf66`.

## 4. Como um minijogo se registra

Minijogos atuais (id · arquivo · ordem): `obstaculos` obstaculos.js 2 · `bola` bola.js 4 ·
`esconde` esconde-esconde.js 5 · `cozinha` cozinha.js 6 · `cacacervo` caca-ao-cervo.js 7.
(Corrida nas Alturas e Caça aos Cristais foram removidos em 28/12/2026.)

O mesmo arquivo roda no servidor (Node) e no celular:

```js
var JOGO = { id, ordem, servidor, navegador, modelos, sons, estilos };   // os três últimos são opcionais
if (typeof module === "object" && module.exports) module.exports = JOGO;  // servidor
else window.LDA.registrarMinijogo(JOGO);                                  // celular
```

Basta o arquivo estar em `minijogos/`; `server.js` e `index.html` não mudam.
O celular só baixa o arquivo quando a partida precisa (cache com ETag).

### Servidor: `servidor(lda)`

`lda = { register, r1, mulberry32, rankDesc, TIME_SCALE }`

`register({ id, name, desc, visual: [ícone, cor, rótulo], durationMs, tickMs?, durationFor?(sala), create(ctx) })`

- `ctx`: `roster [{id, slot}]`, `durationMs`, `options`, `memo` (dura a sala toda), `seed`, `get(id)`,
  `emit(ev, dados)`, `emitV(ev, dados)` (pode perder pacote), `emitTo(jogador, ev, dados)`, `teleport(jogador, {x,y,z})`
- `create` devolve: `blueprint {type, spawns[por slot], ...}`, `early?` (aceita ações na contagem),
  `start(agora)`, `onState(jogador, posição, agora)`, `onAction(jogador, tipo, dados)`, `tick(agora)`,
  `done()`, `ranking() -> [{id, rank, value, points?, detail?}]`, `extra()?`, `snapshot()` (para quem reconecta)
- `extra()` pode trazer `titulo` e `icone` para a tela de resultado.
- Opções no lobby (hoje só a cozinha usa): `estado(sala)`, `ajustar(sala, dados)`, `opcoesDaRodada(sala)`,
  `opcoes: { grupos: [{ titulo, botoes: [{chave, valor, rotulo}] }] }`. Os botões aparecem no cartão do
  minijogo na janela "Modo de jogo". Um futuro "Mapa" é só mais um grupo (valor pode ser texto).

### Celular: `navegador(motor)` devolve `{ montar, resultado? }`

- `montar(ctx)`: `root` (THREE.Group), `blueprint`, `snapshot`, `players`, `me`, `P` (posição do meu herói),
  `net` (`on`, `emit`, `send`), `setGround((x,z,y) => altura)`, `isActive()`, `lockLocal(animação)`
- devolve `{ info, update(dt, P), event(nome, dados), dispose() }`
- `resultado(e, ajudantes)`: desenha uma tela de resultado própria

`motor` (principais): `Group, Mesh, InstancedMesh, SkinnedMesh, Sprite, ...` (classes do three.js),
`carregarGLTF(caminho)`, `urlDoArquivo(caminho)`, `modelos.prop(nome)` / `.character(nome)` / `.clips()`,
`ilha(raioEmHexágonos, {keepClear, count})`, `peca(...)`, `palco`, `camera`, `sol`, `cameraOrbita`,
`jogadorLocal`, `jogadoresRemotos`, `efeitos.emit("confetti"|"collect"|"checkpoint"|"dust"|"spawn", pos, opções)`,
`som.play(nome)`, `aviso(texto)`, `placar.rows([{nick, color, val, ic?}])`, `placar.clear()`.

Modelos do cenário geral (`modelos.prop`): barrel, cloud_big, cloud_small, crate_A_big, hex_grass,
rock_single_A/B/C, tent, tree_single_A/B, trees_A_small, trees_A_medium, trees_B_small, weaponrack.

## 5. Eventos cliente ⇄ servidor

**Celular → servidor:** `time:sync`, `room:create`, `room:join`, `room:rejoin`, `room:leave`,
`player:character`, `player:nick`, `lobby:setup {games, rounds, kitchenMin, kitchenEvents}`,
`round:start`, `round:pronto {id}`, `festival:restart`, `match:abort`, `p:state`,
`g:action {type, data}` (`type` com até 16 letras).

**Servidor → celular:** `room:state`, `round:preparar`, `round:countdown`, `round:go`, `round:results`,
`festival:final`, `match:aborted`, `snap`, `g:respawn`, `p:correct`, e os eventos de cada jogo
(`g:cp`, `g:fall`, `g:finish`, `g:spawn`, `g:kickoff`, `g:push`, `g:kick`, `g:goal`, `g:over`, `ck:*`, ...).
Qualquer evento chega a `ctx.net.on("nome", fn)`, que devolve a função para desligar.

## 6. Rodada e pontuação

- Sequência: (baixar o arquivo, `round:preparar`/`round:pronto`, espera máx. 25 s) → contagem 3,5 s →
  jogo → resultado 7 s → próximo. Na última rodada: resultado 5 s → campeão.
- Pontos do torneio por colocação: **10, 7, 4, 2** (ou o `points` que o jogo mandar). Empate divide a colocação.
- Rodadas: 4 por padrão (1 a 8). Sorteio prioriza o minijogo menos jogado e evita repetir o anterior.
- Quem cai da conexão tem 60 s para voltar.
- Teste local: `PR_TIME_SCALE=0.15` encurta as partidas, `ALLOW_SOLO=1` permite 1 jogador, `?debug` expõe `__prDbg`.

## 7. Controles

- **Celular:** joystick à esquerda, arrastar a direita gira a câmera, botões Pular e Ação.
  Na Bola Gigante há o botão de travar a câmera na bola.
- **PC:** WASD ou setas movem, Espaço pula, E ou F ação, C trava a câmera na bola, arrastar com o mouse gira a câmera.
- **Ajustes (⚙):** `window.PRC` (localStorage `pr.settings`).
- Movimento: velocidade 6,5 · pulo 9,6 · gravidade 27.

## 8. Hub, progresso e desempenho

- Hub (tela depois do JOGAR) = `<section id="s-lobby">` no `index.html`; é o próprio lobby (a sala é criada sozinha).
- Pontes: `window.PRApp` (fim de `jogo/salas.js`) e `window.PRHub`: `init`, `enter`, `onRoom`, `localPlayers`.
- XP e conquistas ficam no aparelho: localStorage `pr.profile`; apelido `pr.nick`; herói `pr.char`.
- O hub é só DOM sobre a cena 3D: não crie loops de render nele; respeite `body.calm` e `PRPerf`.
