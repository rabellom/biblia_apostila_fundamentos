# Verbo

App bíblico em HTML, CSS e JavaScript para leitura e estudo em português. Abra na aba **Leitura** e toque num versículo para explorar suas palavras originais, referências e notas. Toque ou selecione uma palavra para destacar sua correspondência no original quando identificada. Em **Aa**, é possível ler o livro inteiro em sequência, esconder números e subtítulos ou exibir o original junto do versículo.

O rodapé mostra o tempo aproximado até o fim do capítulo e do livro. O cálculo usa as palavras restantes, parte de 200 palavras por minuto e se ajusta com as amostras de leitura no navegador. O modo **Livro inteiro** usa os capítulos apenas para as estimativas e a busca por referências.

Em **Aa**, escolha o tema claro, sépia ou escuro e a cor das palavras de Jesus. O vermelho padrão é ajustado ao tema. A Bíblia Portuguesa Mundial fornece a marcação USFM de fala, usada diretamente nessa edição e aplicada às passagens correspondentes nas demais traduções. Em versículos com mais de uma voz, os limites da fala são estimados a partir das palavras e da pontuação de cada edição. [Bíblia Portuguesa Mundial](https://ebible.org/details.php?id=porbrbsl) · [Marcação USFM](https://docs.usfm.bible/usfm/3.1/char/features/wj.html)

## Estudo

Escolha uma coleção e uma lição na aba **Estudo**. As passagens são carregadas em ordem numa só página, com a tipografia e a tradução do leitor. Edições restritas ao Novo Testamento usam a Bíblia Livre para as passagens que faltam e indicam isso na referência. O app memoriza a última lição aberta no aparelho.

A **Trilha consolidada** reúne 17 lições temáticas com passagens selecionadas. O catálogo também inclui as 139 lições numeradas de Fundamentos e as lições das nove apostilas de Fazendo Discípulos do ZIP. Nas coleções de origem, a identificação de referências parte do texto dos PDFs e pode deixar de fora alusões sem citação completa. **Comparar coleções** abre a tabela com as principais correspondências, diferenças de ênfase e lacunas encontradas.

Nas coleções de origem, os textos de cada lição aparecem sob os cabeçalhos identificados nos PDFs. Cada seção exibe as páginas correspondentes. Uma mesma passagem pode aparecer novamente quando a apostila a cita em outro tópico. Referências cujo tópico ficou indeterminado aparecem juntas ao fim da lição.

Em **Grafo → Lições**, digite uma referência ou use **Ver no grafo** junto a uma passagem. Cada versículo aponta para as lições que o citam diretamente ou em intervalos. **Mapa inteiro** mostra as 139 lições de Fundamentos e as 104 de Fazendo Discípulos. O filtro permite explorar cada coleção. Em **Estudo**, use **Ver conexões da lição** para ver todos os seus textos e as lições que compartilham versículos. A referência institucional da contracapa de Fundamentos entra no mapa somente quando citada no corpo de uma lição.

Use **Filtrar grafo** para combinar apostilas individuais e ligar ou desligar lições, passagens bíblicas e linhas na visualização. O versículo ou a lição em foco continua visível. Os filtros são lembrados no navegador ou no app instalado.

## APK e anotações

Baixe [Verbo (GitHub) em Releases](https://github.com/rabellom/biblia_apostila_fundamentos/releases/latest) para Android 9 ou superior. Esse pacote inclui as edições abertas e pode ser instalado ao lado da edição local, com anotações e preferências próprias.

O `Verbo.apk` é o pacote assinado para uso local no Android. O leitor, as traduções, o Strong e o grafo funcionam com os arquivos incluídos no APK. As anotações e as preferências são salvas no armazenamento do app. O app instalado e a versão do navegador têm armazenamentos próprios.

Na leitura, toque no ícone da caneta para abrir a folha do capítulo. A largura inicial é calculada pela tela. Você pode escolher outra largura e travar a folha antes de escrever. O primeiro traço livre trava a folha automaticamente, preservando a largura, a fonte, os subtítulos, os números e a versão do texto usados na escrita. Ao girar a tela, a folha muda de escala e conserva as quebras de linha. Use **Mover** para rolar a folha durante as anotações.

Use **Marca-texto no texto** para grifar um intervalo de palavras que continua visível na leitura normal, mesmo quando muda a fonte ou o tamanho da tela. **Marca-texto livre** e os demais estilos de caneta ficam na folha travada. A opção **Só caneta** ignora toques de dedo no modo de desenho. As ferramentas que variam o traço leem a pressão quando o sistema a fornece.

Para recompilar no Windows, execute `./build-apk.ps1`. A compilação usa JDK 17, Android SDK Platform 35 e Build Tools 35 em `../biblia-fontes/android-build/`. Material de assinatura fica nessa pasta. A fonte Noto Serif está incluída sob a SIL Open Font License. [Licença da fonte](https://github.com/google/fonts/blob/main/ofl/notoserif/OFL.txt)

Use `./build-apk.ps1 -PublicRelease` para gerar a edição de distribuição, com pacote Android e assinatura próprios.

## Execução local

Execute `node serve.mjs` na pasta do projeto e abra `http://127.0.0.1:4173/`. O seletor de traduções abre ao tocar na sigla da Bíblia. ARA, ARC e NAA são servidas somente pelo servidor local a partir de `../biblia-fontes/local-editions/`. O diretório `dist/` contém o app e as traduções abertas.

As notas, os versículos salvos e os ajustes ficam no armazenamento do navegador. Use `[[João 1:1]]` para vincular uma passagem e `[[Título de outra nota]]` para ligar duas notas. No grafo, a aba **Versículo** mostra até 45 referências diretas, conexões entre elas e notas vinculadas. **Meu caderno** mostra as notas, os versículos salvos e os vínculos criados no caderno.

## Dados

- Bíblia Livre, © 2018 Diego Santos, Mario Sérgio e Marco Teles, CC BY 4.0. [eBible](https://ebible.org/details.php?id=porbr2018) · [Bíblia Livre](https://sites.google.com/site/biblialivre/)
- Bíblia Portuguesa Mundial, domínio público. [eBible](https://ebible.org/details.php?id=porbrbsl)
- Almeida 1911, edição histórica em domínio público. [damarals/biblias](https://github.com/damarals/biblias/tree/main/data/canonical/ALM1911)
- Biblica® Open Nova Bíblia Viva™ © 2007, 2010 Biblica, Inc., Bíblia Livre Para Todos © 2022 Free Bible Ministry, Inc. e Tradução para Tradutores © 2018 Ellis W. Deibler, Jr., sob CC BY-SA 4.0. A apresentação ajusta a tipografia e a estrutura visual, sob a mesma licença. [ONBV](https://ebible.org/details.php?id=poronbv) · [BLT](https://ebible.org/details.php?id=porblt) · [TFT](https://ebible.org/details.php?id=portft)
- ARA, ARC e NAA © Sociedade Bíblica do Brasil. Os arquivos JSON da coleção informada foram preparados para leitura local. [damarals/biblias](https://github.com/damarals/biblias)
- O alinhamento local usa o módulo **ARA com Strong** do Bíblia Codex. Outras edições herdam a correspondência apenas quando a palavra pode ser identificada de forma inequívoca na mesma passagem. [Bíblia Codex](https://github.com/welitonevoc/biblia-codex)
- Dados TAHOT, TAGNT, TBESH e TBESG, criados pelo STEPBible.org com base no trabalho de Tyndale House, Cambridge, CC BY 4.0. Foram selecionadas as formas do Texto Massorético e das edições gregas Textus Receptus e NA28. Palavras originais e traduções são associadas pela referência do versículo. A apresentação converte os IDs para o formato usado no app e acrescenta glosas em português a verbetes selecionados. As demais definições estão em inglês. [STEPBible Data](https://stepbible.github.io/STEPBible-Data/)
- Referências cruzadas do OpenBible.info, CC BY. Foram ordenadas por votos e agrupadas por versículo de origem. [OpenBible.info](https://openbible.info/labs/cross-references/)

O leitor usa a estrutura USFM das edições, subtítulos editoriais adicionais e regras tipográficas para falas e citações. Na Bíblia Livre, a apresentação poética complementa os dados da edição com a estrutura de versículos correspondentes da Bíblia Portuguesa Mundial. Passagens sem marcação explícita podem precisar de revisão editorial.

Para regenerar os dados, execute `node build-data.mjs ../biblia-fontes`. Essa pasta contém os arquivos USFM extraídos nos subdiretórios `blivre-usfm`, `bpm-usfm`, `onbv-usfm`, `blt-usfm` e `tft-usfm`, `ALM1911.json`, `cross_references.txt` do OpenBible.info, `TBESH.tsv`, `TBESG.tsv`, `TAGNT-Mat-Jhn.tsv`, `TAGNT-Act-Rev.tsv`, `TAHOT-Gen-Deu.tsv`, `TAHOT-Jos-Est.tsv`, `TAHOT-Job-Sng.tsv` e `TAHOT-Isa-Mal.tsv` do STEPBible. Com `ARA.json`, `ARC.json`, `NAA.json` e `ARA-strong.mybible` na pasta de fontes, a compilação prepara as edições e a correspondência de palavras para o servidor local.
