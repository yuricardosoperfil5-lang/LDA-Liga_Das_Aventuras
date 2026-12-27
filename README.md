# LDA — Liga das Aventuras

Jogo de festa (party game) multijogador em 3D, direto no navegador, para celular e desktop. Reúne **6 minijogos** em partidas rápidas para **2 a 4 jogadores**, com 6 personagens jogáveis.

> **Jogar agora:** https://liga-das-aventuras.onrender.com/

**Versão atual: 1.5.0** (26/12/2026) — novo minijogo Campeonato de Cozinha.

---

## Sobre o jogo

LDA — Liga das Aventuras é um jogo de festa em estilo "arena", feito em HTML/JavaScript com Three.js. O anfitrião cria uma sala e recebe um código; os amigos entram com esse código e aparecem ao lado dele no hub. A partida alterna entre os minijogos escolhidos pelo anfitrião, com placar acumulado, tela de resultado entre rodadas e tela de campeão no final.

O jogo roda direto no navegador, sem instalação. No celular, os controles de toque incluem joystick virtual, giro de câmera por arrasto, botões de pulo e ação e multitoque. No desktop, dá para jogar no teclado: **WASD ou setas** movem, **Espaço** pula, **E ou F** executa a ação e **C** trava a câmera na bola (Bola Gigante).

### Como funciona uma partida

- Salas de **2 a 4 jogadores** (o servidor exige pelo menos 2 para começar).
- O anfitrião escolhe **quais minijogos entram** na partida e o **número de rodadas** (1 a 8; o padrão é 4). A cada rodada, um minijogo é sorteado entre os escolhidos, evitando repetir o anterior.
- Pontuação por rodada: **10 / 7 / 4 / 2 pontos** para 1º, 2º, 3º e 4º lugar. Quem somar mais pontos no fim é o campeão (empates dividem o título).
- Se alguém cair da conexão no meio da partida, dá para **reconectar e voltar para a mesma sala**; se o anfitrião sair, outro jogador assume.
- Durante a partida, o menu de configurações tem o botão **Sair da partida** — se o anfitrião usar, todos voltam ao lobby na mesma sala para ajustar o modo.

### Minijogos

| # | Minijogo | Descrição | Duração |
|---|---|---|---|
| 1 | **Corrida nas Alturas** | Pule pelas plataformas até o topo. Cair leva de volta ao último checkpoint. | 90 s |
| 2 | **Corrida de Obstáculos** | Desvie de barras giratórias, muros e pêndulos até a chegada. Quem é atingido pode cair! | 100 s |
| 3 | **Caça aos Cristais** | Colete mais cristais que todo mundo antes do tempo acabar. | 60 s |
| 4 | **Bola Gigante** | Dois times, uma bola gigante. Bata na bola e faça mais gols que o outro time. | 90 s |
| 5 | **Esconde-Esconde** | Um caçador com 5 balas contra jogadores disfarçados de bicho. Quem é bicho de verdade? | 10 s escondendo + 2 min caçando |
| 6 | **Campeonato de Cozinha** | Cada um na sua cozinha: pegue, lave, corte, cozinhe e entregue. 3 pedidos ao mesmo tempo. Vence quem fizer mais pontos! | 3, 4, 6 ou 8 min (o anfitrião escolhe) |

**Esconde-Esconde** (novo na 1.1.0): um jogador é sorteado como caçador e ganha uma espingarda com 5 balas, esperando 10 segundos sem ver nada. Os outros escolhem um bicho — cachorro, gato, coelho, porco, vaca, pintinho, raposa ou panda — e se escondem numa vila cheia de bichos de verdade andando e fazendo barulho (são sempre 3 de cada espécie no mapa). Os escondidos têm um botão para fazer barulho; quem passar 15 segundos calado faz barulho sem querer, e a cada barulho aparecem o nome do jogador e a distância até o caçador. O caçador vence se achar todos; os bichos vencem se as balas ou o tempo acabarem. Todos os bichos e o tiro usam gravações reais.

**Campeonato de Cozinha** (novo na 1.5.0): até 4 cozinheiros, cada um na sua cozinha, com 3 pedidos ao mesmo tempo e **8 receitas** — Hambúrguer Especial, Panquecas Doces, Pizza de Queijo, Macarrão ao Molho, Peixe Grelhado, Sushi Combinado, Frango com Batatas e Bolo de Chocolate. Pegue ingredientes na geladeira e na despensa, lave, corte, cozinhe no ponto (sem deixar queimar), monte no prato e entregue antes do prazo; depois lave os pratos sujos para reutilizar. Entregas rendem bônus de qualidade e de rapidez, e pedido vencido tira pontos. O anfitrião escolhe a duração (3, 4, 6 ou 8 minutos) e liga ou desliga os **eventos especiais** (hora do rush, doces valendo mais, apagão no fogão e no forno, entre outros).

### Personagens

6 personagens jogáveis, cada um com modelo 3D, animações e visual próprios: **Barbarian, Knight, Mage, Ranger, Rogue e Rogue_Hooded**. Cada jogador usa um personagem diferente na sala.

### Hub, perfil, XP e conquistas

Depois de tocar em JOGAR, você cai no **hub**: seu personagem no centro, o botão JOGAR no canto e o cartão de modo (minijogos e rodadas) ao lado. O botão **+** ao lado do personagem chama os amigos, que aparecem ao seu lado.

- **Perfil** com apelido editável, nível e barra de XP. Você ganha XP a cada rodada e partida (e bônus por vencer rodada e por ser campeão).
- **10 conquistas** para desbloquear, cada uma com recompensa de XP — de "Primeira partida" e "Campeão" a "Artilheiro", "Caçador de cristais" e "Nível 5".
- **Novidades**: área com a versão do jogo e o que mudou em cada atualização.
- O progresso (XP e conquistas) fica salvo no aparelho.

O visual atual é cartoon: tela inicial e lobby com cenário próprio (o pátio do castelo nas ilhas flutuantes), botões, janelas, placar e controles de toque em desenho animado, ícones próprios e retratos dos personagens.

### Configurações

Menu de configurações com abas de áudio, controles, câmera, gráficos e mais: volumes e teste de efeito sonoro, sensibilidade e lado do joystick, vibração nos botões, distância e comportamento da câmera (incluindo travar na bola no futebol), qualidade gráfica (automática ou manual), tela cheia automática e indicador de conexão/FPS. As preferências são salvas automaticamente no aparelho.

---

## Como jogar

### Online

Basta abrir no navegador:

> https://liga-das-aventuras.onrender.com/

Funciona em desktop e celular (no celular, gire para a horizontal). Crie uma sala e compartilhe o código com os amigos, ou entre com o código de uma sala existente.

### Local com servidor (multijogador real)

O multijogador usa Socket.io e precisa do `server.js`:

```bash
# Requer Node.js 18 ou superior
npm install
npm start
```

Depois abra `http://localhost:3000` no navegador. Variáveis de ambiente úteis:

- `ALLOW_SOLO=1` — permite iniciar partida com 1 jogador só (útil para testes).
- `PR_TIME_SCALE=3` — alonga a duração das rodadas (por exemplo, 3×).

---

## Tecnologias

- **Three.js** — renderização 3D no navegador (WebGL).
- **Socket.io** — sincronização multijogador em tempo real, com o servidor como autoridade das regras (pontuação, checkpoints, pedidos da cozinha, tiros do esconde-esconde).
- **HTML + JavaScript** — cliente único (`index.html`), com modelos 3D, sons e músicas embutidos.
- **Node.js 18+** — servidor (`server.js`, arquivo único gerado a partir dos módulos do projeto).

Assets CC0: Kenney, KayKit e Quaternius. Áudio CC0: Kenney, cynicmusic, RandomMind e Ben Burnes.

---

## Otimização de desempenho

O projeto passou por uma otimização profunda (v3) com resultados medidos:

- Draw calls por quadro: **−38%** em média nos minijogos.
- Texturas na GPU por cena: **−82%** (de ~70 para ~13).
- Memória de textura estimada: **−53%** (de ~143 MB para ~67 MB).
- Alocação de memória por quadro: **−50%**.
- Tráfego de rede de jogador parado: **−87%** (de 16 para 2 mensagens/s).
- Sem vazamento de recursos WebGL ao trocar de minijogo.
- Física igual em qualquer FPS (antes abaixo de 20 FPS virava câmera lenta).
- Qualidade automática em 6 níveis, que se ajusta durante a partida sem interrompê-la.

O detalhamento completo (problemas encontrados, técnicas implementadas, testes e comparações antes/depois) está no [RELATORIO_OTIMIZACAO.md](./RELATORIO_OTIMIZACAO.md).

---

## Estrutura do repositório

```
LDA-Liga_Das_Aventuras/
├── index.html              # Cliente do jogo (HTML + JS + assets embutidos)
├── server.js               # Servidor Node.js (Socket.io) para multiplayer
├── package.json            # Dependências e scripts do servidor
├── README.md               # Este arquivo
├── .nojekyll               # Permite servir arquivos sem processamento Jekyll no Pages
├── .gitignore
└── RELATORIO_OTIMIZACAO.md # Relatório técnico da otimização v3
```

---

## Como contribuir

Sugestões e correções são bem-vindas via issue ou pull request. Para mudanças no código do `index.html` (que é um arquivo único e grande), leia antes o `RELATORIO_OTIMIZACAO.md` para entender o módulo de desempenho `PRPerf` e os patches aplicados.
