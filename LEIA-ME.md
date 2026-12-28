# LDA — Liga das Aventuras: mapa dos arquivos

O jogo antes era um arquivo gigante. Agora cada parte mora no seu lugar.

## As pastas

```
index.html              a porta de entrada (leve), só chama o resto
server.js               o servidor: salas, rodadas e placar
package.json            a ficha do servidor (não mexa sem necessidade)
LEIA-ME.md              este mapa
contexto-do-lda.md      as regras do jogo, para o Claude ler
modelo-de-minijogo.js   molde vazio para criar um minijogo novo
jogo/                   tela inicial, salas, perfil e conquistas
minijogos/              um arquivo para cada minijogo
compartilhado/          os heróis e os sons de todos
```

## Quer modificar alguma coisa?

Mande para o Claude o arquivo da tabela **junto com o `contexto-do-lda.md`** e diga o que quer.

| Quer modificar... | Baixe e mande para o Claude | Tamanho |
|---|---|---|
| a Cozinha | `minijogos/cozinha.js` | 1,1 MB |
| o Esconde-Esconde | `minijogos/esconde-esconde.js` | 3,6 MB |
| a Bola Gigante | `minijogos/bola.js` | 1,5 MB |
| a Corrida de Obstáculos | `minijogos/obstaculos.js` | pequeno |
| a Corrida nas Alturas | `minijogos/corrida.js` | pequeno |
| a Caça aos Cristais | `minijogos/cristais.js` | pequeno |
| os 6 heróis | `compartilhado/personagens.js` | 5,2 MB |
| cliques, passos, som de vitória, música | `compartilhado/sons-gerais.js` | 3,6 MB |
| tela inicial, configurações ⚙, controles, câmera, visual geral | `jogo/tela-inicial.js` | 2,2 MB |
| criar e entrar em sala, lobby, telas de partida e de resultado | `jogo/salas.js` | pequeno |
| perfil, XP, conquistas, novidades, número da versão | `jogo/perfil-e-conquistas.js` | pequeno |
| textos e botões das telas | `index.html` | pequeno |
| pontos do torneio, rodadas, quantidade de jogadores | `server.js` | pequeno |
| o mapa dos arquivos | `LEIA-ME.md` | pequeno |
| as regras que o Claude lê | `contexto-do-lda.md` | pequeno |
| o molde de minijogo | `modelo-de-minijogo.js` | pequeno |
| nome do projeto e peças do servidor | `package.json` | pequeno |

Observações:

- Os arquivos grandes têm modelos 3D e sons escritos dentro deles. Use uma conversa em que o Claude consiga abrir arquivos e rodar código, para ele ler por partes.
- Se uma mudança precisar de outro arquivo, o Claude vai pedir pelo nome.
- As duas corridas têm cada uma a sua cópia do caminho. Mudar uma não muda a outra.
- Se a mudança num minijogo mexer na regra de vários jogadores ao mesmo tempo (quem pontua, quem é pego, tempos da partida), mande junto o `server.js`.
- Nunca mexa no `package.json` sem necessidade: é ele que diz ao Render como ligar o servidor.

## Criar um minijogo novo

Mande para o Claude este **kit** de 4 arquivos:

1. `contexto-do-lda.md`
2. `index.html`
3. `server.js`
4. `modelo-de-minijogo.js`

Diga como é o jogo que você imaginou. Ele vai devolver um arquivo novo.
Suba esse arquivo dentro de `minijogos/` e pronto: ele aparece sozinho no lobby.
Não precisa mudar o `server.js` nem o `index.html`.

## Apagar um minijogo

Não mande o arquivo do minijogo para o Claude. Mande o `index.html` e o `server.js`
pedindo para tirar esse minijogo do menu e das regras. Depois de subir os dois
atualizados, apague o arquivo dele de dentro de `minijogos/` no GitHub.

## Como subir no GitHub

Mantenha os arquivos exatamente nas pastas acima, com os mesmos nomes.

**A ordem importa:** primeiro `jogo/`, `minijogos/` e `compartilhado/`. Por último `index.html` e `server.js`.

- **No computador:** em *Add file → Upload files*, arraste as três pastas e confirme. Depois suba o resto.
- **No celular:** toque em *Add file → Create new file* e digite `jogo/apagar.txt` para criar a pasta. Entre nela, use *Upload files* e depois apague o `apagar.txt`. Repita para `minijogos` e `compartilhado`.

No Render não muda nada: continua ligando com `npm start` e `CLIENT_DIR=.`.
Se algo der errado, o GitHub guarda a versão antiga no histórico.

## O que o jogador baixa

- Ao abrir o jogo: a tela inicial, as salas, os heróis e os sons gerais (cerca de 11 MB).
- Em cada partida: só o arquivo daquele minijogo.
- O que já foi baixado fica guardado no navegador e só é baixado de novo se você mudar o arquivo.
