# LDA — Liga das Aventuras: Otimização profunda

Relatório técnico · **versão 3** · 14/12/2026 · parte da v2 (a atualização final anterior)

| Arquivo | Antes (v2) | Depois (v3) |
|---|---|---|
| `index.html` | 7.785.812 bytes | 7.829.414 bytes (+43.602, +0,56%) |
| `server.js` | 41.678 bytes | 42.479 bytes (+801) |

Integridade (MD5) dos arquivos entregues: `index.html` = `582868a91a8705efd5d0e33b1206e4bc` · `server.js` = `819b65caf595110174999226599b5b0b`

---

## Resumo

Foram mantidos, sem nenhuma remoção ou simplificação: os 4 minijogos, os 6 personagens (modelos, animações e visual), efeitos, UI e identidade visual, o sistema de rodadas, o multiplayer e a sincronia, os controles de toque e o painel de configurações. O projeto **não tem painel de administração separado** (procurei no cliente e no servidor); os controles exclusivos do anfitrião no lobby foram testados.

Principais resultados medidos (detalhes nas seções 4 e 6):

| Indicador (medido) | Antes (v2) | Depois (v3) | Variação |
|---|---|---|---|
| Draw calls por quadro (média dos 4 minijogos) | 41,4 | **25,5** | −38% |
| Texturas na GPU por cena (média) | 70 | **13** | −82% |
| Memória de textura estimada por cena (média) | 143 MB | **67 MB** | −53% |
| Geometrias por cena (média) | 59 | **30** | −49% |
| Tempo de script por quadro (média, ms) | 3,07 | **2,13** | −30% |
| Tempo de render (CPU) por quadro (média, ms) | 1,76 | **1,17** | −34% |
| Alocação de memória por quadro (média) | 37,6 KB | **18,7 KB** | −50% |
| Mensagens enviadas por jogador parado | 16,0/s | **2,0/s** | −87% |
| Atualizações recebidas por jogador parado | 13,3/s | **3,9/s** | −71% |
| Texturas WebGL vivas, início → fim de 8 rodadas alternando os jogos | 57 → 118 | **14 → 17** | cresce → plana |
| Buffers WebGL vivos, início → fim | 259 → 359 | **89 → 134** | cresce → plana |
| Altura do pulo na tela mais lenta do teste (FPS 13 antes, 11 depois) | 0,85 m | **1,56 m** | perto do pulo em FPS alto (1,63 m) |

O que isso significa na prática:

- A cena pede bem menos à GPU e à CPU por quadro (draw calls, texturas, geometrias), e o jogo gera menos lixo de memória.
- Trocar de minijogo não acumula mais recursos de GPU: depois da primeira visita a cada jogo, os números ficam planos.
- A jogabilidade passou a ser a mesma em qualquer FPS. Antes, abaixo de 20 FPS o jogo virava câmera lenta e o pulo ficava mais baixo.
- Um jogador parado quase não gera tráfego de rede, e a precisão da sincronia entre jogadores ficou equivalente à da v2 (mediana, p95 e atraso), com um ponto de atenção na cauda extrema dos passos do jogador remoto, descrito na seção 6.6.
- Há um sistema de qualidade automática (6 níveis) que se ajusta durante a partida sem interrompê-la, e um monitor de desempenho opcional.

> **Limite importante.** Todas as medições foram feitas num Chromium com WebGL **por software** (sem GPU) e 2 núcleos de CPU. O FPS absoluto desse ambiente **não representa** celulares nem PCs reais, e por isso a comparação se apoia principalmente em contagens (draw calls, texturas, geometrias, mensagens, alocações) e em tempos de CPU por quadro. **Não medi em aparelhos reais**, nem em iOS/Safari ou Firefox (veja a seção 5).

## Ambiente e método

- **Navegador:** Chromium (Playwright 1.63) com WebGL por software (SwiftShader/llvmpipe), 2 núcleos de CPU. O FPS varia cerca de ±10–15% entre execuções iguais neste ambiente; por isso o FPS aparece só como indicativo.
- **Servidor:** o `server.js` de cada versão, iniciado com `ALLOW_SOLO=1` (permite partida com 1 jogador) e `PR_TIME_SCALE` (muda a duração das rodadas: 0,3 as encurta; 3 as alonga, usado no `apex.js` e na comparação visual), dois recursos que já existiam no servidor original.
- **Antes = v2** (a versão que você recebeu na atualização anterior). **Depois = v3** (esta entrega). As medições "antes" e "depois" foram rodadas em sequência, na mesma máquina, com os mesmos scripts.
- **Ganchos de teste:** `window.__prDbg`, `__prHt` e `__prSp` só existem quando a URL tem `?debug`; em uso normal não são carregados.
- As tabelas do relatório foram geradas por script a partir dos arquivos brutos em `resultados/` (no pacote de testes); os números citados no texto corrido foram conferidos contra esses mesmos arquivos.

---

## 1. Problemas de desempenho encontrados

Todos medidos na v2, antes de mexer em qualquer coisa:

| # | Problema | Evidência (v2) | Efeito |
|---|---|---|---|
| 1 | **Texturas duplicadas na GPU.** As mesmas paletas dos modelos eram criadas várias vezes. | 69–71 texturas por cena (≈138–148 MB estimados); depois da deduplicação restam 12–15 | Memória de vídeo e tempo de envio à GPU. |
| 2 | **Personagem = 14 a 18 malhas com pele** (uma por peça), por jogador. | `chars.js`: 14 a 18 malhas com pele por personagem | Muitos draw calls e muitos conjuntos de ossos por quadro, multiplicados pelos jogadores. |
| 3 | **Muitos draw calls e trocas de programa de shader.** Um mesmo material era usado por malhas instanciadas, com pele e comuns, e o material de sombra também; cada alternância obrigava o Three.js a remontar a chave do programa. Achei isso com uma build de diagnóstico que contava as trocas. | 25–55 draw calls por quadro (320×180); build de diagnóstico: trocas de programa a cada alternância de material | CPU gasta no driver e no Three.js a cada quadro. |
| 4 | **Passo de tempo limitado a 50 ms.** | `apex.js`: pulo de 1,61 m a 55 FPS e 0,85 m a 13 FPS; corrida de 9,6 m em 1,5 s (contra 15,0 m) | Câmera lenta abaixo de 20 FPS e pulo mais baixo em FPS baixo. Aparelhos fracos jogavam um jogo diferente. |
| 5 | **Tráfego de rede constante.** O cliente mandava o estado 15–20 vezes por segundo mesmo parado; o servidor reenviava a bola mesmo parada. | `multi.js`: 16,0 mensagens/s enviadas por jogador parado; bola: 315 mensagens (17,4 KB) recebidas em 8 s | Rede, servidor e processamento no cliente. |
| 6 | **Alocações a cada quadro** (partículas, confete, vetores de entrada, buffers de ruído do áudio, iteradores). | `alloc.js`: 30,9–43,8 KB por quadro | Coleta de lixo, com engasgos periódicos. |
| 7 | **Recursos que não eram liberados ao trocar de minijogo** (geometrias, texturas, buffers e VAOs, ouvintes de rede). | `leak.js`, 8 rodadas: texturas WebGL 57 → 118, buffers 259 → 359, VAOs 92 → 140, sempre crescendo | Memória de vídeo crescente; risco em celulares. |
| 8 | **Qualidade automática limitada.** Só mexia na resolução, e só começava a avaliar depois de ~6 s. | Código original (`pS`/`__prQ`) | Sem sombras, partículas, LOD ou animação adaptativos; reação tardia. |
| 9 | **Trabalho em aba oculta** (temporizadores do HUD e áudio continuavam ativos). | Código original | Bateria e CPU desperdiçadas. |
| 10 | **Nenhuma forma de medir** FPS, tempo de lógica/render, memória e objetos ativos. | — | Otimização às cegas. |

---

## 2. Técnicas implementadas

Tudo foi feito **nos arquivos originais** (nada de versão simplificada, nada de simulação no lugar de sistema real). O código novo está concentrado no módulo `PRPerf` (um bloco `<script>` do `index.html`, ~600 linhas comentadas em português) e em 62 trocas de texto no código do jogo, cada uma verificada para casar exatamente uma vez. O mapa completo está em `patches/` no pacote de testes.

### 2.1 Pooling de objetos (A)
- **Partículas 3D:** sem alocação por partícula; quando não há partícula viva, não há envio à GPU nem draw (o sistema fica "dormindo").
- **Confete 2D:** pool de objetos (`cfree`), sem recriar o canvas nem os arrays a cada quadro.
- **Áudio:** os buffers de ruído (usados em vários sons) agora vêm de um pool rotativo de 3 por duração, em vez de criar um `AudioBuffer` novo a cada som.
- **Entrada e rede:** o objeto de olhar, o de "sem movimento", o de movimento e a mensagem `p:state` são reutilizados, em vez de criados a cada quadro.
- **Laços sem iterador:** `for…of` em caminhos quentes (colisão de plataformas, obstáculos, contagem de sondas de luz do Three.js) virou laço indexado, que não aloca objeto-iterador por chamada.

### 2.2 Culling (B)
- **Frustum culling de personagens:** teste manual de esfera (4 m) contra os 6 planos da câmera, calculados uma vez por quadro. Personagem fora do campo de visão fica invisível e sua animação é atualizada raramente.
- **Cenário estático em lotes por célula:** `PRPerf.batch` agrupa as malhas idênticas do cenário em `InstancedMesh` **por célula de 32 m**, de modo que o frustum culling do Three.js continua descartando lotes inteiros que estão fora da tela.
- **Obstáculos:** acima de 90 m do jogador (além da neblina, que termina em 80 m), um obstáculo não é animado nem testado em colisão. O alcance de qualquer obstáculo é de poucos metros, então isso não altera nenhuma colisão.
- **Plano distante da câmera:** de 140 para 96 m; depois dos 80 m tudo já é a cor da neblina.
- **Sombras:** personagens fora da caixa do mapa de sombras deixam de projetar sombra; o piso hexagonal (plano) só recebe sombra, não projeta.
- **Occlusion culling (oclusão por GPU ou por software): não implementado.** As arenas são abertas, sem oclusores grandes, e uma consulta de oclusão custaria mais (CPU e latência) do que economizaria. Usei frustum, distância e sombras.

### 2.3 LOD (C)
- **LOD de animação:** o `AnimationMixer` de cada personagem é atualizado a cada 1, 2, 4 ou 8 quadros conforme a distância à câmera (18/32/55 m, escalados pelo nível de qualidade). O `dt` é acumulado, então nada se perde: só diminui a frequência.
- **LOD de geometria:** malhas de pele simplificadas por agrupamento de vértices, que preserva os pesos de pele e as normais, usadas só além de ~38 m (histerese em 32 m). Em jogo normal o LOD1 quase não aparece; foi testado forçando-o (seção 4).
- **LOD de efeitos:** o orçamento de partículas 3D escala com o nível de qualidade (100% → 20%) e o de confete 2D também (100% → no mínimo 35%).
- **LOD de sombras:** mapa de sombras de 2048/1024/512 px (ou desligado) e atualização a cada 1 ou 2 quadros conforme o nível.

### 2.4 Instancing e lotes (D)
- **`PRPerf.batch`:** N malhas estáticas idênticas (mesma geometria e mesmo material) viram 1 `InstancedMesh`, ou seja, 1 draw call em vez de N, sem mudar a aparência. É usado nas nuvens do céu, no cenário de Corrida nas Alturas, na decoração da Corrida de Obstáculos e no campo da Bola Gigante (inclusive a rede). Só toca em objetos estáticos: grupos animados são marcados (`userData.dyn`) e ficam de fora.
- **`PRPerf.mergeGroup`:** os obstáculos giratórios, de vai-e-vem e de pêndulo são grupos que se movem como um todo; as peças de cada um foram fundidas em uma geometria por material (mesmo visual, menos draw calls).
- Os `InstancedMesh` que já existiam (piso hexagonal de Caça aos Cristais e plataformas de Corrida nas Alturas) e os criados pelo `batch` ganharam **material próprio e material de sombra próprio** (`PRPerf.inst`). Isso eliminou as trocas de programa de shader: com uma build de diagnóstico, **0 trocas** em regime estável nos 4 minijogos.
- **Não instanciei** objetos animados (cristais, personagens): cada um tem pose própria, e instanciar exigiria reescrever as animações.

### 2.5 Texturas e atlas (E)
- **Deduplicação:** texturas idênticas passam a ser uma só, e os materiais com a mesma textura são compartilhados (`dedupeTextures`, `unifyMaterials`, `bmat`).
- **Redução em celulares:** paletas grandes são reduzidas a 512 px em celulares e aparelhos com pouca RAM (ajustável com `?tex=`).
- **Atlas de texturas: não implementado, por escolha.** Depois da deduplicação restam ~12 texturas distintas por cena (pequenas paletas); montar um atlas exigiria reescrever as UVs dos modelos GLTF com pele, com risco visual, e contrariaria a regra de não mexer na identidade visual. O ganho extra seria marginal.

### 2.6 Memória (F)
- **Descarte completo ao trocar de minijogo:** geometrias, materiais e texturas das cenas são liberados (`disposeTree`); o campo da bola libera suas geometrias e materiais próprios.
- **Ouvintes de rede removíveis:** `Je.on` agora devolve uma função para remover o ouvinte, e o minijogo da bola a usa ao terminar (antes, cada rodada deixava ouvintes acumulados).
- **Pools e reutilização** (2.1) e **sem alocações no laço principal** onde foi possível.
- O que sobra de alocação (15–22 KB/quadro) vem de dentro do Three.js (setters de uniformes e `AnimationMixer`), que não alterei.

### 2.7 Cálculos (G)
- **Cache:** planos do frustum calculados 1× por quadro; geometrias LOD1 em cache; materiais de profundidade em cache por material de origem.
- **Verificações baratas primeiro:** a distância ao quadrado é testada antes de qualquer colisão de obstáculo; o teste de frustum vem antes do LOD de geometria.
- **Visual separado da lógica:** o LOD de animação e de geometria só afeta o que é desenhado; a física, as colisões e o estado enviado à rede usam sempre o personagem real.

### 2.8 Celulares e qualidade automática
- **Perfil do aparelho:** celular, toque, memória, núcleos e GPU (inclusive detecção de renderização por software) escolhem o nível inicial.
- **6 níveis de qualidade** (tabela no Apêndice A), que combinam resolução (pixel ratio), sombras, partículas e LOD. As opções fixas Alta/Média/Baixa continuam existindo e coincidem com as originais.
- **Controlador automático com estabilização** (sem oscilação): avalia a cada 1 s; rebaixa depois de 2 s lentos (1 s se o FPS cair abaixo de metade da meta; 2 níveis se abaixo de 35%); só sobe depois de 10 s de folga e com 12 s desde a última troca; se a subida falha, bloqueia aquele nível com recuo exponencial (30 s até 5 min); se um rebaixamento não melhora o FPS em pelo menos 10%, desfaz e segura 60 s; ignora quedas durante carregamento de cena e quadros anormais (aba que voltou). As trocas acontecem **na hora**, sem recarregar nada: mesmo canvas e mesmo contexto WebGL (verificado).
- **Aba em segundo plano:** o laço de render para, o áudio é suspenso e os temporizadores do HUD não rodam; ao voltar tudo retoma (verificado).
- **Antialias** desligado só em aparelhos com ≤ 2 GB (ou com `?aa=0`).

### 2.9 JavaScript e laço principal
- **Nada pesado no `requestAnimationFrame`:** o monitor e a avaliação de qualidade rodam 1× por segundo; o HUD só escreve no DOM quando o texto muda (`PRPerf.txt`, que guarda o elemento e o último valor).
- **Passo de tempo:** `dt` máximo de 0,1 s e física em **subpassos de no máximo 1/60 s** (até 4 por quadro; acima de ~57 FPS é 1 passo só). O envio do estado de rede acontece **uma vez, depois do último subpasso**, para o estado enviado ser sempre o mais recente.
- **Web Workers: não usei.** O custo está no render (WebGL, que só roda na thread principal) e no estado compartilhado do jogo; mover lógica para um worker exigiria copiar o estado a cada quadro e não há trabalho paralelo grande e isolável.

### 2.10 Multiplayer
- **O cliente só envia o estado quando ele muda**, com um reforço 200 ms depois de parar (para o outro lado terminar de assentar) e um batimento a cada 450 ms parado. A mensagem é a mesma de antes (mesmo formato); só passou a ser enviada com menos frequência quando não há o que dizer.
- **Servidor:** a bola do minijogo de futebol só é transmitida quando algum valor arredondado muda (com batimento a cada 500 ms). Como o servidor só envia o *snapshot* de quem mudou, a supressão no cliente também reduz o tráfego que volta.
- **Velocidade com validade:** a velocidade estimada de um jogador, usada nos contatos com a bola, passa a valer 0 se o último estado tem mais de 300 ms; assim, um jogador parado não "empurra" a bola com uma velocidade antiga.
- **Precisão preservada:** a interpolação e a compensação de atraso do cliente não foram alteradas; a medição com 2 clientes está na seção 4.

### 2.11 Monitor de desempenho e ajuste automático
- Ligue em **Configurações › Interface › Monitor de desempenho** ou com `?perf` na URL. Mostra FPS, tempo de quadro (e o pior), tempo de lógica e de render, draw calls, triângulos, geometrias, texturas, objetos ativos, malhas, partículas, memória (só no Chrome) e o nível de qualidade. É um painel com `pointer-events: none`: não atrapalha os controles de toque.
- O mesmo módulo faz o ajuste automático descrito em 2.8.

---

## 3. Arquivos modificados

| Arquivo | O que mudou |
|---|---|
| `index.html` | **Novo bloco `<script>` com o módulo `PRPerf`** (perfil do aparelho, níveis de qualidade, controlador automático, monitor, culling/LOD de personagens, carregador de modelos com deduplicação e fusão de malhas, lotes, descarte, pools). **62 trocas de texto** no código do jogo, agrupadas por assunto: configurações (opção do monitor), carregador de modelos, renderizador/câmera/laço principal, personagem, cenário, partículas, confete, subpassos de física, rede, DOM e laços auxiliares, entrada em cena, minijogos (bola e obstáculos), `InstancedMesh`, entrada e áudio, e laços sem iterador (incluindo **1 ajuste no Three.js embutido**, a contagem de sondas de luz, com a mesma semântica). Os assets embutidos (base64) não foram tocados. |
| `server.js` | **5 trocas** no minijogo de futebol: bola enviada só quando muda (com batimento) e velocidade dos jogadores com validade de 300 ms. Nenhuma regra de jogo, pontuação, tempo ou rodada foi alterada. |

Nada mais foi alterado. As trocas de texto estão listadas, uma a uma, em `patches/p_opt.py` e `patches/p_srv.py` (pacote de testes), e o módulo legível está em `patches/perf_module.js`.


---

## 4. Melhorias observadas nos testes

Os 10 testes obrigatórios foram executados **na build final** (a que está sendo entregue). As tabelas de números estão na seção 6.

| # | Teste | Como foi feito | Resultado |
|---|---|---|---|
| 1 | Os arquivos funcionam | `node --check` nos 5 blocos `<script>` do `index.html` e no `server.js`; servidor sobe e serve o cliente (HTTP 200); todas as execuções abaixo carregaram a página | Passou |
| 2 | Os minijogos abrem | Os 4 minijogos iniciados por script nos testes de fluxo, desempenho, vazamento e personagens | Passou, 0 erros |
| 3 | Transições de tela | `flow.js`, 2 clientes (anfitrião e convidado, emulação de celular): lobby → partida → resultado de cada rodada → final → "jogar de novo" → lobby | Passou; sequência de telas idêntica nos dois clientes |
| 4 | Troca entre minijogos | `leak.js` (8 rodadas alternando os 4 minijogos) e `flow.js` (3 rodadas) | Passou; sem vazamento (6.4) |
| 5 | Personagens | `chars.js`: os 6 personagens no lobby e em partida (parado, correndo, pulando), antes e depois, com folhas de comparação | Idêntico (4.2) |
| 6 | Controles de toque | `touch.js`: Pixel 5 na horizontal, toques reais via CDP (joystick, câmera, pulo, ação, multitoque) | Equivalente (6.5) |
| 7 | Sincronia multiplayer | `multi.js`: 2 clientes, parado e em movimento; `flow.js` | Precisão equivalente e bem menos tráfego; a cauda extrema dos passos do jogador remoto ficou um pouco maior (6.6) |
| 8 | Erros de console | Todas as execuções registram `pageerror` e `console.error` | **0 erros** (ver nota) |
| 9 | Vazamentos de memória | `leak.js`: recursos WebGL realmente vivos, heap após coleta de lixo, DOM e ouvintes | Planos depois da 1ª visita a cada jogo (6.4) |
| 10 | Desempenho antes/depois | `perf.js`, `alloc.js`, `apex.js`, `auto.js`, `loadtime.js` e comparação visual | Seção 6 |

*Nota sobre erros de console:* o jogo tenta carregar um recurso externo de `mirelo.ai`; no ambiente de teste, sem rede, essa requisição é bloqueada e gera apenas "Failed to load resource", que os scripts filtram. Fora isso, nenhum erro apareceu em nenhuma execução.

### 4.1 Fluxo completo com 2 jogadores

- Catálogo do anfitrião: 4 jogos, **sem "Em breve"** (`'breve' no DOM: false`); o convidado vê os 4 jogos em modo **somente leitura**.
- 3 rodadas (Corrida nas Alturas, Corrida de Obstáculos, Caça aos Cristais), com resultado de cada rodada, tela final com o vencedor e botão "jogar de novo" **só para o anfitrião**.
- Sequência de telas no cliente A: `play>results>play>results>play>results>final`; no cliente B: `play>results>play>results>play>results>final` (idênticas).
- Depois de "jogar de novo": os dois clientes voltam ao lobby com o placar zerado. Erros: `[]`.

O painel de configurações (engrenagem) também foi reexecutado: abrir/fechar por botão, Esc e clique fora; qualidade (Baixa/Média/Alta/Auto); escala da interface; modo canhoto; som; persistência depois de recarregar; zona morta e sensibilidade; sensibilidade e inversão da câmera; restaurar padrões com confirmação. Erros: `[]`.

### 4.2 Personagens

| Personagem | Malhas com pele (antes → depois) | Triângulos com pele (antes = depois?) | Erros |
|---|---|---|---|
| Barbarian | 14 → **2** | 14.246 → 14.246 (idêntico) | 0 / 0 |
| Knight | 18 → **2** | 11.600 → 11.600 (idêntico) | 0 / 0 |
| Mage | 16 → **2** | 13.336 → 13.336 (idêntico) | 0 / 0 |
| Ranger | 16 → **2** | 17.800 → 17.800 (idêntico) | 0 / 0 |
| Rogue | 14 → **2** | 15.124 → 15.124 (idêntico) | 0 / 0 |
| Rogue_Hooded | 16 → **2** | 14.370 → 14.370 (idêntico) | 0 / 0 |

Os triângulos de pele são idênticos antes e depois; o que muda é só a quantidade de malhas (fusão por esqueleto e material). Folhas de comparação lado a lado (lobby, parado, correndo, pulando; 6 personagens × antes/depois) estão em `imagens/sheet_chars_A.png` e `imagens/sheet_chars_B.png`; o aspecto é o mesmo.

*Uma captura que enganou, e como foi esclarecida:* numa das imagens do pulo o Cavaleiro aparecia só com o capacete. Era ele **caindo da borda da arena** (a arena de Caça aos Cristais tem borda; é o comportamento original), porque na v3 o personagem corre em tempo real e chega à borda antes do que na v2, que rodava em câmera lenta com FPS baixo. Para descartar parte do corpo sumindo, repeti o pulo **no lugar** e a corrida **até a mesma posição** nas duas versões: o personagem aparece inteiro, igual (`imagens/sheet_jump.png`, `imagens/sheet_edge.png`).

**LOD de geometria forçado** (em jogo normal ele só entra além de ~38 m): reduzindo artificialmente a escala de LOD, a malha simplificada mantém os pesos de pele e volta ao original ao reverter:

| Personagem | Triângulos LOD0 | LOD1 forçado | Volta ao LOD0 | Pesos de pele mantidos | Erros |
|---|---|---|---|---|---|
| Knight | 5.800 | 2.160 (37%) | 5.800 | sim | 0 |
| Mage | 6.668 | 2.853 (43%) | 6.668 | sim | 0 |
| Ranger | 8.900 | 3.722 (42%) | 8.900 | sim | 0 |

### 4.3 Comparação visual determinística

Servidores de teste com sorteio fixo (`seedrand.js`) e rodadas 3× mais longas, simulação parada e câmera fixa, 960×540, 4 poses por minijogo, v2 contra v3. Cada pose foi fotografada **duas vezes**, em servidores recém-iniciados (rep. 1 e rep. 2). As colunas mostram a diferença média por pixel (0 a 255) e a % de pixels com diferença maior que 8 e maior que 32:

| Minijogo / pose | Diferença média (rep. 1 / rep. 2) | % pixels > 8 (rep. 1 / rep. 2) | % pixels > 32 (rep. 1 / rep. 2) | Máx. (rep. 1 / rep. 2) |
|---|---|---|---|---|
| corrida/a | 0,030 / 0,010 | 0,13% / 0,04% | 0,02% / 0,01% | 97 / 93 |
| corrida/b | 0,005 / 0,001 | 0,03% / 0,01% | 0,01% / 0,00% | 111 / 38 |
| corrida/c | 0,019 / 0,007 | 0,08% / 0,03% | 0,02% / 0,01% | 112 / 90 |
| corrida/d | 0,003 / 0,003 | 0,02% / 0,02% | 0,00% / 0,00% | 48 / 46 |
| obstaculos/a | 0,389 / 0,906 | 0,79% / 1,62% | 0,61% / 1,33% | 249 / 247 |
| obstaculos/b | 0,120 / 0,425 | 0,30% / 0,59% | 0,23% / 0,56% | 170 / 217 |
| obstaculos/c | 0,779 / 0,861 | 1,17% / 1,32% | 0,98% / 1,08% | 248 / 250 |
| obstaculos/d | 0,130 / 0,182 | 0,31% / 0,36% | 0,22% / 0,31% | 209 / 211 |
| cristais/a | 0,362 / 0,775 | 0,84% / 1,88% | 0,47% / 0,74% | 203 / 215 |
| cristais/b | 0,257 / 0,344 | 0,57% / 0,82% | 0,43% / 0,45% | 230 / 231 |
| cristais/c | 0,619 / 0,942 | 1,27% / 1,65% | 0,81% / 1,06% | 241 / 231 |
| cristais/d | 0,197 / 0,076 | 0,34% / 0,29% | 0,20% / 0,12% | 206 / 159 |
| bola/a | 0,019 / 0,010 | 0,09% / 0,05% | 0,01% / 0,00% | 86 / 78 |
| bola/b | 0,006 / 0,004 | 0,03% / 0,03% | 0,00% / 0,00% | 68 / 45 |
| bola/c | 0,307 / 0,008 | 0,38% / 0,04% | 0,28% / 0,00% | 206 / 55 |
| bola/d | 0,003 / 0,003 | 0,02% / 0,02% | 0,00% / 0,00% | 41 / 46 |

Corrida nas Alturas e Bola Gigante ficam praticamente idênticas (diferença média de 0,001 a 0,03; a exceção é a bola/c da rep. 1, 0,31, que na repetição deu 0,008). Em Caça aos Cristais e Corrida de Obstáculos sobram diferenças pequenas (de 0,08 a 0,94 de média, no máximo 1,9% dos pixels acima de 8). Olhando os mapas de diferença e as folhas lado a lado (`imagens/sheet_det.png`), elas ficam só nos **objetos que se mexem com o tempo**: cristais que flutuam, a barra giratória dos obstáculos e o número do cronômetro, fotografados com décimos de segundo de diferença entre uma versão e outra (o cronômetro marca 262 numa e 261 na outra). Piso, árvores, nuvens, HUD, anel e personagens são iguais.

Esta comparação teve de ser refeita três vezes por defeitos do **meu procedimento de captura**, não do jogo: (1) a foto saía antes da contagem inicial numa versão e depois na outra; (2) com a rodada curta, o fim de rodada (placar e confete) aparecia em momentos diferentes; (3) congelar o relógio num horário futuro fazia o cliente achar que a rodada já tinha acabado. Esses resultados (com diferenças médias de 3 a 20, causadas só por estarem em telas diferentes) estão em `resultados/descartados/`. Duas capturas (as duas da v3, as duas com o relógio congelado, pose bola/a) mostraram o personagem sumido enquanto o anel e o nome apareciam. O jogo faz o personagem crescer a partir de zero em 0,4 s quando ele aparece, e o meu teste para a simulação de propósito, então uma foto tirada logo depois de o personagem ser recriado pega essa animação no começo. É a explicação mais provável, mas **não a confirmei**. O que verifiquei: em jogo normal (capturas sem congelar nada, `shots.js`) o personagem aparece igual nas duas versões; repetindo 5 vezes o mesmo procedimento com o estado do personagem registrado (visível, sem corte, LOD 0), as 5 fotos ficaram idênticas à da v2 (diferença 0,0); e nenhuma das 64 fotos finais, sem relógio congelado, mostrou o problema.

### 4.4 Qualidade automática e aba em segundo plano

Teste de estabilidade com meta de 30 FPS (por limite de FPS), em renderização por software, em 3 fases: tela pequena (320×180), tela grande (960×540, ~9× os pixels) e de volta à pequena. Trace do controlador (uma linha a cada ~3 s):

```
t(s) fase       fps  nivel  pixelRatio sombra part
  0 A 320x180     30 baixa  0.85       512    0
  3 A 320x180     30 baixa  0.85       512    0
  6 A 320x180   29.5 baixa  0.85       512    6
  9 A 320x180   28.5 baixa  0.85       512    0
 12 A 320x180   28.5 baixa  0.85       512    0
 15 A 320x180   26.1 baixa  0.85       512    0
 18 A 320x180     28 baixa  0.85       512    0
 21 A 320x180     29 baixa  0.85       512    0
 24 A 320x180     30 baixa  0.85       512    0
 28 A 320x180     30 baixa  0.85       512    0
 31 B 960x540   27.5 baixa  0.85       512    0
 34 B 960x540   11.8 mín    0.75       0      0
 37 B 960x540   10.8 mín    0.75       0      0
 40 B 960x540   12.6 mín    0.75       0      0
 43 B 960x540   13.5 mín    0.75       0      0
 47 B 960x540     13 mín    0.75       0      0
 50 B 960x540   12.8 mín    0.75       0      0
 53 B 960x540   18.7 mín    0.75       0      0
 56 B 960x540   18.7 mín    0.75       0      0
 59 B 960x540    9.7 mín    0.75       0      0
 62 B 960x540     12 mín    0.75       0      6
 65 B 960x540   12.6 mín    0.75       0      0
 68 B 960x540   15.9 mín    0.75       0      0
 71 B 960x540   13.8 mín    0.75       0      0
 75 C 320x180   29.5 mín    0.75       0      0
 78 C 320x180     30 mín    0.75       0      0
 81 C 320x180     30 mín    0.75       0      0
 84 C 320x180     30 mín    0.75       0      0
 87 C 320x180     29 mín    0.75       0      0
 90 C 320x180     30 mín    0.75       0      0
 93 C 320x180     30 mín    0.75       0      0
 96 C 320x180     30 mín    0.75       0      0
 99 C 320x180     30 baixa  0.85       512    0
102 C 320x180     30 baixa  0.85       512    0
105 C 320x180     30 baixa  0.85       512    0
108 C 320x180     30 baixa  0.85       512    0
111 C 320x180     30 baixa  0.85       512    0
114 C 320x180     30 baixa  0.85       512    0
117 C 320x180   29.5 baixa  0.85       512    0
120 C 320x180   29.5 baixa  0.85       512    0
```

Trocas de nível feitas pelo controlador (nesta lista, `t = 0` é a primeira troca, por volta dos 31 s do trace acima):

```
TROCAS DE NÍVEL (controlador):
  t=   0.0s baixa -> mín  (FPS 9 < 25, FPS 9)
  t=  65.6s mín -> baixa  (folga: FPS 30, CPU 1.2 ms, FPS 30)
intervalos entre trocas (s): 65.6
aba oculta: quadros do renderizador em 3 s ocultos = 0 | após voltar: 89 em 3 s | nível antes/depois: 4 -> 4
partida: modo=play | mesmo canvas=true | mesmo contexto GL=true | contexto perdido=0 | erros=0
exit=0
```

- **Sem oscilação:** poucas trocas, com intervalos longos, e o nível mínimo não volta a subir enquanto o aparelho continua lento.
- **Sem interromper a partida:** a partida continuou em andamento, com o mesmo canvas e o mesmo contexto WebGL (nenhum contexto perdido).
- **Aba oculta:** 0 quadros renderizados enquanto a aba esteve oculta; ao voltar, o render retomou na hora e o nível de qualidade não mudou.
- *Dois defeitos meus foram achados e corrigidos nesta etapa, antes de entregar:* (1) no nível mínimo o controlador registrava um "rebaixamento" que não acontecia e, ao achar que "não adiantou", voltava para um nível mais caro, repetindo o ciclo a cada ~60 s; (2) ele só avaliava com 8 FPS ou mais, então um aparelho muito lento nunca se adaptava. Os dois foram corrigidos e o teste acima foi refeito.

### 4.5 Física igual em qualquer FPS

Altura do pulo e distância percorrida em 1,5 s correndo, medidas em 5 tamanhos de tela (o FPS cai à medida que a tela cresce). A posição é recolocada no ponto de partida antes de cada tentativa:

| Tela de teste | Antes: FPS → pulo → corrida em 1,5 s | Depois: FPS → pulo → corrida em 1,5 s |
|---|---|---|
| 320x180 | 54,8 FPS → 1,61 m → 15,02 m | 49,4 FPS → **1,63 m** → **14,94 m** |
| 640x360 | 32,5 FPS → 1,52 m → 15,14 m | 31,1 FPS → **1,63 m** → **14,98 m** |
| 960x540 | 19,6 FPS → 1,47 m → 14,62 m | 20,6 FPS → **1,62 m** → **15,30 m** |
| 1280x720 | 13,5 FPS → 1,47 m → 9,59 m | 14,2 FPS → **1,59 m** → **15,45 m** |
| 1600x900 | 13,0 FPS → 0,85 m → 11,59 m | 11,2 FPS → **1,56 m** → **15,63 m** |

Na v2, abaixo de ~20 FPS o relógio do jogo andava mais devagar que o real: o pulo ficava mais baixo (de 1,61 a 0,85 m) e a distância percorrida chegou a cair 36%. Na v3 os valores variam pouco: pulo de 1,63 a 1,56 m e corrida de 14,9 a 15,6 m. Essa variação residual tem o tamanho de cerca de um quadro a 11 FPS (0,09 s × 6,5 m/s ≈ 0,6 m na corrida; a amostragem por quadro também pode errar o ponto mais alto do pulo em até ~0,1 m). É uma explicação plausível, que não verifiquei separadamente. *(Duas execuções anteriores do meu script de teste deram valores absurdos (5 m e 0 m) nos tamanhos finais, nas **duas** versões. A primeira causa que apontei, o jogador cair da arena, foi só parte do problema; a causa real era que o teste durava mais que a rodada de Caça aos Cristais (60 s em tempo real): nos últimos tamanhos a rodada já tinha acabado e o jogador não podia mais se mexer. Passei a medir num servidor de teste com rodadas 3× mais longas, `PR_TIME_SCALE=3` (variável que já existia), e refiz tudo; os logs descartados estão em `resultados/descartados/`.)*

---

## 5. Problemas não resolvidos e limitações

1. **Não medi em aparelhos reais.** Todas as medições foram em Chromium com WebGL por software e 2 núcleos de CPU. Não testei celulares ou tablets de verdade, iOS/Safari, Firefox, nem GPUs reais. O que os números mostram é **trabalho a menos** (draw calls, texturas, geometrias, alocações, mensagens, tempo de CPU por quadro); quanto isso vira FPS num aparelho real depende de onde está o gargalo dele (GPU ou CPU). Recomendo repetir `?perf` em 2 ou 3 celulares de faixas diferentes.
2. **Rede só testada localmente**, com 2 clientes e sem jitter nem perda de pacotes reais; não fiz teste de carga com muitos jogadores. Além disso, a cauda extrema dos passos do jogador remoto ficou um pouco maior na v3 (2 passos acima de 1 m em ~5.200 quadros, contra 0 na v2); a explicação que dei na seção 6.6 é plausível, mas não está provada.
3. **Sem occlusion culling, sem atlas de texturas e sem Web Workers**, pelos motivos da seção 2 (arenas abertas; risco visual e pouco ganho; custo de copiar estado). São decisões de engenharia, **não** foram testadas como alternativas.
4. **Alocação residual de 15–22 KB/quadro:** vem de dentro do Three.js (setters de uniformes, `AnimationMixer`), que não alterei.
5. **Personagens e cristais animados não são instanciados:** cada personagem ainda custa alguns draw calls (corpo e uma peça, mais a sombra).
6. **Corrida de Obstáculos e Caça aos Cristais** mostram pequenas diferenças na comparação visual (de 0,08 a 0,94 de diferença média), que atribuí a objetos em movimento fotografados com décimos de segundo de diferença, com base nos mapas de diferença e nas folhas lado a lado (ver 4.3). Não há comparação pixel a pixel exata para esses dois jogos, porque o tempo dos obstáculos e dos cristais não é controlado pelo teste.
7. **Qualidade automática testada só em renderização por software.** Em aparelhos reais com o FPS limitado a 30 pelo sistema (modo de economia de energia, por exemplo), o controlador pode reduzir a qualidade sem ganho real; a detecção de "rebaixamento inútil" limita isso (desfaz e segura 60 s), mas o comportamento real precisa ser observado em celulares. Se o aparelho não aguenta nem o nível mínimo, o jogo fica no mínimo (não há o que cortar).
8. **Monitor `?perf`:** memória só no Chrome (`performance.memory`); não mede tempo de GPU (o navegador não expõe isso de forma confiável). A memória de textura da tabela 6.1 é uma **estimativa** calculada a partir das dimensões.
9. **O maior ganho restante de carregamento** é tirar os assets do `index.html` (7,8 MB em base64, que ainda carrega 33% de sobrecarga e precisa ser decodificado) e servi-los como arquivos binários com cache. Isso muda a arquitetura de entrega e não foi feito.
10. **Cache de gzip do servidor** (já era assim): a chave é `arquivo:tamanho`; se você editar o `index.html` mantendo exatamente o mesmo tamanho em bytes, o servidor serve o conteúdo antigo até ser reiniciado. Não mexi nisso.

---

## 6. Comparação antes/depois

### 6.1 Cena e CPU por quadro (320×180, qualidade Alta fixa, 1 jogador)

Média de 8 s por minijogo, nas mesmas condições. O FPS, neste ambiente, é só indicativo (±10–15% de ruído):

| Minijogo | Draw calls | Geometrias | Texturas na GPU | Memória de textura (est.) | Tempo de script/quadro | Tempo de render/quadro | Crescimento do heap | FPS (indicativo) |
|---|---|---|---|---|---|---|---|---|
| Corrida nas Alturas | 25,1 → **13,6** (−46%) | 51 → **22** | 69 → **12** | 143 → **67** MB | 2,39 → **1,78** ms | 1,33 → **0,94** ms | 1,20 → **0,67** MB/s | 33,4 → 36,5 |
| Corrida de Obstáculos | 49,3 → **27,6** (−44%) | 69 → **34** | 69 → **12** | 143 → **67** MB | 2,97 → **2,27** ms | 1,81 → **1,38** ms | 1,60 → **0,98** MB/s | 33,2 → 35,5 |
| Caça aos Cristais | 54,7 → **33,9** (−38%) | 52 → **23** | 70 → **12** | 148 → **67** MB | 3,25 → **2,17** ms | 1,91 → **1,09** ms | 0,86 → **0,74** MB/s | 15,1 → 25,3 |
| Bola Gigante | 36,4 → **26,9** (−26%) | 65 → **42** | 71 → **15** | 138 → **67** MB | 3,66 → **2,31** ms | 2,00 → **1,27** ms | 0,91 → **0,75** MB/s | 20,1 → 24,0 |

Triângulos por quadro: Corrida nas Alturas 19,5k → 22,4k; Corrida de Obstáculos 19,4k → 19,8k; Caça aos Cristais 41,7k → 36,6k; Bola Gigante 44,3k → 51,0k. Onde o número sobe (Corrida nas Alturas, Bola Gigante) é porque os lotes instanciados são descartados por célula de 32 m, e não objeto a objeto: alguns objetos fora da tela são enviados e cortados pela GPU. É o preço de ter bem menos draw calls; o custo extra de vértices é pequeno perto da economia de CPU.

### 6.2 A mesma medição em 480×270

| Minijogo | Draw calls | Geometrias | Texturas na GPU | Memória de textura (est.) | Tempo de script/quadro | Tempo de render/quadro | Crescimento do heap | FPS (indicativo) |
|---|---|---|---|---|---|---|---|---|
| Corrida nas Alturas | 25,1 → **13,5** (−46%) | 51 → **22** | 62 → **12** | 143 → **67** MB | 2,37 → **1,90** ms | 1,30 → **1,05** ms | 1,16 → **0,53** MB/s | 30,2 → 29,8 |
| Corrida de Obstáculos | 49,1 → **27,5** (−44%) | 69 → **34** | 69 → **12** | 143 → **67** MB | 3,34 → **2,40** ms | 1,99 → **1,42** ms | 1,40 → **0,84** MB/s | 26,9 → 30,5 |
| Caça aos Cristais | 51,8 → **28,5** (−45%) | 52 → **23** | 70 → **12** | 148 → **67** MB | 3,76 → **2,52** ms | 2,08 → **1,19** ms | 0,71 → **0,59** MB/s | 12,2 → 20,9 |
| Bola Gigante | 38,7 → **25,0** (−35%) | 65 → **42** | 71 → **15** | 138 → **67** MB | 3,37 → **2,76** ms | 1,69 → **1,40** ms | 0,75 → **0,62** MB/s | 15,7 → 19,6 |

### 6.3 Alocação de memória por quadro

Amostragem do heap via DevTools (CDP), 320×180, 8 s de aquecimento e 10 s de amostra:

| Minijogo | Antes | Depois | Variação |
|---|---|---|---|
| Corrida nas Alturas | 30,9 KB/quadro | **14,1 KB/quadro** | −54% |
| Corrida de Obstáculos | 41,4 KB/quadro | **18,7 KB/quadro** | −55% |
| Caça aos Cristais | 43,8 KB/quadro | **22,2 KB/quadro** | −49% |
| Bola Gigante | 34,2 KB/quadro | **19,7 KB/quadro** | −42% |

### 6.4 Memória ao trocar de minijogo (8 rodadas alternando os 4 jogos)

| Recurso (WebGL realmente vivo) | Antes: início → fim | Depois: início → fim | Depois: rodadas 4 → 8 |
|---|---|---|---|
| Texturas | 57 → 118 (+61) | 14 → 17 (+3) | 17 → 17 |
| Buffers | 259 → 359 (+100) | 89 → 134 (+45) | 134 → 134 |
| VAOs | 92 → 140 (+48) | 34 → 61 (+27) | 61 → 61 |
| Programas de shader | 10 → 15 (+5) | 9 → 16 (+7) | 16 → 16 |
| Geometrias (contadas pelo Three.js) | 49 → 78 (+29) | 20 → 35 (+15) | 35 → 35 |
| Texturas (contadas pelo Three.js) | 53 → 114 (+61) | 10 → 13 (+3) | 13 → 13 |
| Heap JS após coleta de lixo | 27,6 → 31,9 MB | 30,1 → 34,1 MB | 33,9 → 34,1 MB |
| Nós do DOM | 166 → 175 | 167 → 176 | 172 → 176 |
| Ouvintes de eventos | 77 → 77 | 78 → 78 | 78 → 78 |

Na v2 todos os recursos de GPU crescem a cada rodada e não voltam. Na v3 eles **estabilizam depois da primeira visita a cada minijogo** (as primeiras rodadas criam os recursos de cada cena; a partir daí ficam planos) e o ponto de partida já é bem menor. Erros de console/página durante as 8 rodadas: v2 0, v3 0.

### 6.5 Controles de toque

| Controle (emulação Pixel 5 horizontal, toques reais via CDP) | Antes | Depois |
|---|---|---|
| Joystick virtual: deslocamento / velocidade | 3,6 m / 6,5 m/s | 6,5 m / 6,5 m/s |
| Arrastar para girar a câmera | -35,3° | -35,3° |
| Botão de pulo: subida / saiu do chão | 1,47 m / sim | 1,62 m / sim |
| Botão de ação: ataques registrados | 0 → 1 | 0 → 1 |
| Multitoque (joystick + câmera ao mesmo tempo) | 6,5 m e -30,3° | 5,9 m e -30,3° |
| Erros de página/console | 0 | 0 |

O deslocamento do joystick depende do instante exato em que o toque é mantido e varia de uma execução para outra nas **duas** versões (em 3 execuções: antes 3,6–5,9 m; depois 2,9–7,0 m); o critério de aprovação é mover-se na velocidade normal (6,5 m/s), idêntica. Na v3 o aparelho emulado foi reconhecido como celular e, por estar em renderização por software, o controlador automático escolheu um nível baixo (resolução menor): por isso o canvas é menor que a tela (601×219 contra 802×293).

### 6.6 Rede e sincronia entre 2 clientes

| Medida (2 clientes, Caça aos Cristais, 7 e 7 execuções) | Antes | Depois | Variação |
|---|---|---|---|
| Mensagens enviadas por jogador **parado** | 16,0/s | **2,0/s** | −87% |
| Atualizações recebidas por jogador **parado** (servidor → cliente) | 13,3/s | **3,9/s** | −71% |
| Mensagens enviadas pelo jogador **em movimento** | 16,2/s | **18,6/s** | +15% |
| Mensagens enviadas pelo outro jogador (parado) enquanto o primeiro se move | 16,0/s | **2,2/s** | −86% |
| Atualizações recebidas com 2 jogadores (um se movendo) | 14,2/s | **11,2/s** | −21% |
| Erro de posição residual (mediana / p95) do jogador remoto, após compensar o atraso | 0,12 / 0,35 m | **0,11 / 0,36 m** | equivalente |
| Atraso efetivo de exibição do remoto | 191 ms | **180 ms** | equivalente |
| Latência direta envio → recepção (mediana / p95) | 114 / 161 ms | **113 / 159 ms** | equivalente |
| Passos do jogador remoto > 1 m entre quadros (soma das execuções, 3082 e 3284 quadros) | 0 | **2** | ver o ponto de atenção abaixo |
| Passos > 1 m na posição recebida da rede, antes da suavização (só o observador B) | 4 | **16** | ver o ponto de atenção abaixo |

Os números são de 7 execuções da v2 e 7 da v3, na mesma máquina, alternadas. O erro residual é a distância entre onde o jogador remoto é desenhado e onde ele realmente estava, depois de descontar o atraso de exibição (que é proposital, para interpolar). Erro mediano por execução: v2 0,10 a 0,16 m, v3 0,10 a 0,13 m; p95: v2 0,30 a 0,44 m, v3 0,28 a 0,60 m (a pior execução da v3, 0,60 m, foi a mesma em que apareceu um dos passos acima de 1 m). A precisão ficou equivalente; o que mudou foi o tráfego: um jogador parado quase não envia nada, e o servidor deixou de repetir a bola parada.

Em movimento a v3 envia cerca de 15% mais mensagens (tabela acima). É o mesmo limiar de 50 ms do original (20 por segundo), só que agora conferido a cada subpasso de física e não uma vez por quadro, então chega mais perto dos 20/s pretendidos quando o FPS é baixo; em FPS alto não muda.

**Ponto de atenção (rede).** A mediana, o p95 e o atraso efetivo ficaram equivalentes, mas a **cauda extrema** dos passos do avatar remoto ficou um pouco maior na v3. Para investigar gravei as amostras brutas de 4+4 execuções extras (`resultados/rede_amostras/`; 1873 e 1891 quadros de observação) e comparei as distribuições. Passo exibido por quadro, v2 → v3: mediana 0,24 → 0,24 m, p95 0,54 → 0,56 m, p99 0,61 → 0,70 m, máximo 0,70 → 0,99 m; nenhum passo exibido passou de 1 m nessa série. Já a posição recebida da rede (antes da suavização) teve 2 passos acima de 1 m na v2 e 10 na v3 (máximo 1,08 → 1,51 m), embora o p95 e o p99 sejam iguais. Nenhum quadro passou de 95 ms, então não são engasgos de quadro. Minha explicação, **que não consegui provar**: na v2 o passo de tempo era limitado a 50 ms, então nos quadros mais longos o jogador andava em câmera lenta (nessa série, no máximo 0,33 m por quadro contra 0,54 m na v3) e a rede recebia passos menores; na v3 ele anda em tempo real e a variação natural de chegada dos *snapshots* (15 por segundo) aparece com o tamanho real. Se fosse um defeito do envio, eu esperaria um erro residual maior, e ele ficou igual. Mesmo assim, isso é uma diferença observada, e vale repetir o teste com dois aparelhos reais em rede real.

### 6.7 Carregamento

| Minijogo | Navegação → lobby (antes → depois) | "Iniciar" → cena do minijogo (antes → depois) |
|---|---|---|
| Corrida nas Alturas | 3,41 s → **2,99 s** (−12%) | 0,59 s → **0,42 s** (−29%) |
| Corrida de Obstáculos | 3,12 s → **3,11 s** (−0%) | 0,55 s → **0,45 s** (−18%) |
| Caça aos Cristais | 3,07 s → **2,94 s** (−4%) | 0,52 s → **0,39 s** (−25%) |
| Bola Gigante | 3,18 s → **3,05 s** (−4%) | 0,51 s → **0,41 s** (−20%) |

(mediana de 6 cargas frias por minijogo e por versão)

---

## Apêndice A — Como usar e ajustar

**Na URL** (úteis para testar; nenhuma é necessária para jogar):

| Parâmetro | Efeito |
|---|---|
| `?perf` | Mostra o monitor de desempenho |
| `?q=low` | Força a qualidade mínima (já existia) |
| `?aa=0` ou `?aa=1` | Desliga ou liga o antialias na criação do contexto |
| `?tex=512` | Limita as texturas grandes a esse tamanho (por padrão, 512 em celulares) |
| `?debug` | Habilita os ganchos de teste `__prDbg`, `__prHt`, `__prSp` |

**Em Configurações:** *Interface › Monitor de desempenho*; *Gráficos › Qualidade* (Auto, Alta, Média, Baixa). No modo Auto o controlador escolhe o nível; as opções fixas usam os níveis ultra (Alta), média (Média) e mín (Baixa), que são os predefinidos do jogo original.

**Níveis de qualidade** (`BASE` no módulo `PRPerf`; para ajustar, mude os valores dessa tabela):

| Nível | Pixel ratio (teto) | Mapa de sombras | Atualização das sombras | Partículas | Escala das distâncias de LOD |
|---|---|---|---|---|---|
| ultra | 2 | 2048 | todo quadro | 100% | 1 |
| alta | 2 | 1024 | todo quadro | 100% | 1 |
| média | 1,25 | 1024 | todo quadro | 75% | 1 |
| econ | 1 | 1024 | a cada 2 quadros | 50% | 0,8 |
| baixa | 0,85 | 512 | a cada 2 quadros | 35% | 0,65 |
| mín | 0,75 | desligado | — | 20% | 0,5 |

Nível inicial no Auto: computador = alta; celular = média; celular fraco (≤ 3 GB ou ≤ 4 núcleos) = econ; renderização por software = baixa; GPUs móveis antigas conhecidas = no mínimo econ.

## Apêndice B — Pacote de testes

`testes-otimizacao.zip` contém: `testes/` (scripts Node/Playwright e Python usados aqui), `patches/` (o módulo `PRPerf` legível e as trocas de texto, uma a uma, para auditar o que mudou no `index.html`, que é um arquivo único e minificado), `resultados/` (saída bruta de cada medição citada) e `imagens/` (folhas de comparação). O `LEIAME.md` do pacote explica como montar os servidores e rodar cada script.

---

## Atualização de 27/12/2026 — Infraestrutura e ping (servidor na Virgínia)

As seções anteriores tratam do desempenho **dentro do aparelho do jogador** (gráficos, memória, rede do cliente). Esta atualização registra a otimização do outro lado: **onde o servidor fica**, que é o que mais pesa no ping de quem joga do Brasil.

### O problema

O servidor do LDA rodava na região **Oregon** do Render (costa oeste dos Estados Unidos) — uma das regiões mais distantes possíveis dos jogadores brasileiros. Como o Render não tem região no Brasil nem na América do Sul (as opções são Oregon, Ohio e Virgínia nos EUA, Frankfurt na Alemanha e Singapura), a região mais próxima do Brasil é a **Virgínia** (costa leste).

Ping, em resumo, é o tempo que uma mensagem leva para ir do aparelho do jogador até o servidor e voltar. Quanto maior a distância física, maior esse tempo — nenhuma otimização de código compensa um servidor do outro lado do continente.

### O que foi feito

1. **Novo serviço criado na Virgínia** (27/12/2026), a partir do mesmo repositório e da mesma branch `main`, no plano gratuito: `Liga_Das_Aventuras`, endereço **https://liga-das-aventuras.onrender.com/**. O nome do serviço também resolveu um incômodo antigo: o endereço agora tem o nome do jogo, em vez do genérico `partygame-4b6x`.
2. **Correção de configuração**: o serviço novo inicialmente respondia só com um JSON de status, sem entregar o jogo. A causa era a variável de ambiente `CLIENT_DIR=.`, que existia no serviço antigo e faltava no novo. Sem ela, o `server.js` procura o cliente numa pasta `../client` que não existe no repositório, e a rota `/` devolve `{"client": false}`. Com a variável copiada, o endereço novo passou a entregar o jogo normalmente.
3. **Medição comparativa**: foi criado um medidor de ping que testa os dois servidores a partir do aparelho do jogador (10 medições em cada um, alternando, com aquecimento descartado). No teste feito no Brasil, **a Virgínia respondeu mais rápido que o Oregon**, como esperado pela distância menor.
4. **Links atualizados**: os links do README apontam para o endereço da Virgínia. Restam duas referências ao endereço antigo dentro do `index.html` (`canonical` e `og:url`), que não afetam o jogo e serão trocadas na próxima atualização do cliente.

### Estado atual e limites

- O serviço antigo de Oregon **continua existindo como reserva**, no endereço `partygame-4b6x.onrender.com`. Dormindo (após 15 minutos sem visitas), ele não consome das 750 horas gratuitas mensais compartilhadas; ele só acorda se alguém abrir o link antigo ou quando uma atualização no GitHub dispara deploy nos dois serviços.
- A Virgínia é uma melhora, não o ideal: o servidor continua fora do Brasil. Um servidor em território brasileiro reduziria o ping bem mais, e fica como possibilidade futura.
- Vale registrar a distinção: **separar o cliente em módulos** (um arquivo por minijogo, trabalho em andamento) melhora o **carregamento inicial** e a manutenção, mas **não melhora o ping** durante a partida. Ping depende de distância até o servidor, da internet de cada jogador e da quantidade/tamanho das mensagens trocadas por segundo — esta última já foi atacada na otimização v3 (−87% de tráfego de jogador parado).
