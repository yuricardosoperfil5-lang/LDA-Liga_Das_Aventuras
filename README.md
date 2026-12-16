# Party Rush

Jogo multijogador de festa em 3D, direto no navegador, com suporte a celular e desktop. Reúne 4 minijogos em partidas rápidas com até 6 personagens diferentes.

> **Jogar agora:** https://yuricardosoperfil5-lang.github.io/PartyGame/

---

## Sobre o jogo

Party Rush é um jogo de festa (party game) em estilo "arena", feito em HTML/JavaScript com Three.js. O anfitrião cria uma sala, os convidados entram e a partida alterna entre quatro minijogos, com placar acumulado e tela de vencedor no final.

O jogo roda direto no navegador (sem instalação) e tem controles de toque pensados para celular — incluindo joystick virtual, giro de câmera por arrasto, botões de pulo e ação, e multitoque.

### Minijogos

| # | Minijogo | Descrição |
|---|---|---|
| 1 | **Corrida nas Alturas** | Corrida em plataformas elevadas, com pulo e timing. |
| 2 | **Corrida de Obstáculos** | Pista com obstáculos giratórios, vai-e-vem e pêndulos. |
| 3 | **Caça aos Cristais** | Arena com cristais para coletar antes do tempo acabar. |
| 4 | **Bola Gigante** | Futebol com uma bola gigante — empurra e chuta para marcar. |

### Personagens

6 personagens jogáveis, cada um com modelo 3D, animações e visual próprios: **Barbarian, Knight, Mage, Ranger, Rogue e Rogue_Hooded**.

---

## Como jogar

### Online (GitHub Pages)

Basta abrir no navegador:

> https://yuricardosoperfil5-lang.github.io/PartyGame/

Funciona em desktop e celular. O modo single-player/local pode ser testado sozinho; para multijogador online é preciso rodar o servidor (ver abaixo).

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
- **Socket.io** — sincronização multijogador em tempo real.
- **HTML + JavaScript** — cliente único (`index.html`).
- **Node.js 18+** — servidor (`server.js`).

---

## Otimização de desempenho

O projeto passou por uma otimização profunda (v3) com resultados medidos:

- Draw calls por quadro: **−38%** em média nos 4 minijogos.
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
PartyGame/
├── index.html              # Cliente do jogo (HTML + JS + assets embutidos)
├── server.js               # Servidor Node.js (Socket.io) para multiplayer
├── package.json            # Dependências e scripts do servidor
├── .nojekyll               # Permite servir arquivos sem processamento Jekyll no Pages
├── .gitignore
└── RELATORIO_OTIMIZACAO.md # Relatório técnico da otimização v3
```

---

## Como contribuir

Sugestões e correções são bem-vindas via issue ou pull request. Para mudanças no código do `index.html` (que é um arquivo único e grande), leia antes o `RELATORIO_OTIMIZACAO.md` para entender o módulo de desempenho `PRPerf` e os patches aplicados.
