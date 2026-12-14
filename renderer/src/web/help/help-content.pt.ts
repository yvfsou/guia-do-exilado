import type { HelpSection } from './help-types';

export const HELP_PT: HelpSection[] = [
  {
    id: 'inicio',
    group: 'start',
    icon: 'compass',
    title: 'Primeiros passos',
    intro: 'O Guia do Exilado é uma ferramenta auxiliar para Path of Exile 2. Aqui, vamos aprender como utilizar tudo o que ele oferece.',
    blocks: [
      { t: 'h', text: 'Conectar ao jogo' },
      {
        t: 'p',
        text: 'O app acompanha o jogo pelo **arquivo de log** (o Client.txt), que o próprio PoE2 grava. Ele encontra esse arquivo sozinho nas instalações da Steam, da GGG e da Epic.',
      },
      {
        t: 'steps',
        items: [
          'Abra o Guia do Exilado e depois o jogo.',
          'Entre com um personagem. O rodapé do app passa a mostrar **Acompanhando o jogo**, com o nome, a classe e o nível do personagem.',
          'Se o rodapé avisar que o log não foi encontrado, escolha o arquivo Client.txt em **Configurações → Integrações**.',
        ],
      },
      { t: 'demo', demo: 'status', caption: 'Rodapé com o jogo conectado: personagem, nível e cronômetro da campanha.' },
      { t: 'h', text: 'Modo de tela' },
      {
        t: 'p',
        text: 'Os painéis por cima do jogo só aparecem com o PoE2 em **janela** ou **tela cheia sem bordas**. Em tela cheia exclusiva, o Windows não deixa nenhuma janela ficar por cima.',
      },
      { t: 'h', text: 'Idioma do app e idioma do jogo' },
      {
        t: 'list',
        items: [
          '**Idioma do aplicativo**: português ou inglês. Vale para menus, botões e explicações.',
          '**Idioma do jogo**: inglês (padrão) ou português. Vale para tudo o que é do jogo: itens, moedas, gemas, modificadores, áreas e chefes.',
        ],
      },
      { t: 'tip', text: 'Escolha o mesmo idioma do seu cliente do PoE2. As buscas de regex e a leitura dos itens dependem dele.' },
      { t: 'goto', label: 'Abrir Configurações → Geral e interface', route: '/configuracoes?s=interface' },
      { t: 'h', text: 'Abrir o app durante a partida' },
      {
        t: 'p',
        text: 'Com o jogo em primeiro plano, **segure** [[hk:guideHold]] ou aperte [[hk:openGuide]]. O Guia aparece por cima do jogo, sem pausar. Um toque rápido na tecla de segurar continua funcionando normalmente no jogo. As duas teclas podem ser trocadas em **Configurações → Atalhos**. Ao clicar de volta no jogo, o Guia some.',
      },
      { t: 'h', text: 'Fechar e atualizar' },
      {
        t: 'list',
        items: [
          'O **X** da janela só esconde o app. Para fechar de vez, use **Sair** no ícone da bandeja, ao lado do relógio do Windows.',
          'Quando sai uma versão nova, o rodapé mostra o aviso com o botão **Instalar**. O mesmo botão fica em **Configurações → Versão**.',
          'Configurações, buscas salvas, builds e notas continuam depois de atualizar.',
        ],
      },
    ],
  },
  {
    id: 'atalhos',
    group: 'start',
    icon: 'keyboard',
    title: 'Atalhos rápidos',
    intro: 'Todas as teclas do Guia do Exilado, do jeito que estão configuradas agora. Os atalhos só funcionam com o jogo aberto na tela; fora dele, as teclas continuam normais.',
    blocks: [
      { t: 'h', text: 'Geral' },
      {
        t: 'keys',
        rows: [
          { hk: 'guideHold', text: 'Segurar abre o Guia por cima do jogo.' },
          { hk: 'openGuide', text: 'Abre o Guia por cima do jogo.' },
          { hk: 'toggleHud', text: 'Mostra ou esconde o Act Tracker (HUD da campanha).' },
        ],
      },
      { t: 'h', text: 'Itens e preço' },
      {
        t: 'keys',
        rows: [
          { hk: 'omnikey', text: 'Mostra as informações do item, do Waystone, das gemas ou das emoções.' },
          { hk: 'priceCheck', text: 'Checa o preço (fecha ao afastar o mouse).' },
          { hk: 'priceLocked', text: 'Checa o preço (fica na tela).' },
          { hk: 'pobCompare', text: 'Mostra se o item melhora a sua build.' },
          { hk: 'stashPrices', text: 'Mostra os preços no baú (segurar).' },
          { hk: 'runeshape', text: 'Mostra as recompensas das runas.' },
        ],
      },
      { t: 'h', text: 'Campanha e mapas' },
      {
        t: 'keys',
        rows: [
          { hk: 'regexMenu', text: 'Abre o menu rápido de buscas.' },
          { hk: 'zoneLayouts', text: 'Mostra os layouts da área.' },
          { hk: 'passiveTree', text: 'Mostra a árvore da build por cima do jogo.' },
          { hk: 'next', text: 'Avança para a próxima etapa da campanha.' },
          { hk: 'prev', text: 'Volta para a etapa anterior da campanha.' },
          { hk: 'pause', text: 'Pausa ou retoma o cronômetro.' },
        ],
      },
      { t: 'h', text: 'Chat' },
      {
        t: 'keys',
        rows: [
          { hk: 'macroMenu', text: 'Abre o menu de macros.' },
          { hk: 'hideout', text: 'Vai para o hideout.' },
        ],
      },
      { t: 'tip', text: '**Dica:** para trocar ou desligar uma tecla, vá em **Configurações → Atalhos**.' },
      { t: 'goto', label: 'Personalizar atalhos', route: '/configuracoes?s=hotkeys' },
    ],
  },
  {
    id: 'campanha',
    group: 'tabs',
    icon: 'map',
    title: 'Campanha',
    intro: 'A aba Campanha acompanha sua progressão pelos atos. O guia avança sozinho lendo o log do jogo: não é preciso clicar em nada.',
    blocks: [
      { t: 'h', text: 'Progressão' },
      {
        t: 'list',
        items: [
          '**À esquerda**, a rota do ato, área por área. As setas ao lado do nome trocam de ato e o **i** mostra a legenda dos ícones (chefe, recompensa, cidade, waypoint).',
          '**À direita**, o **objetivo atual**, o bônus permanente que dá para pegar ali e o próximo destino.',
          '**Embaixo**, a faixa de progresso de cada ato e o cronômetro.',
          '**Voltar** e **Próxima etapa** ajustam o guia à mão quando for preciso.',
        ],
      },
      { t: 'h', text: 'Como o guia avança' },
      {
        t: 'list',
        items: [
          'Ao entrar na área de destino da etapa, o guia passa para a próxima.',
          'Quem pula etapas não precisa voltar: ao entrar numa área mais à frente, o guia se acerta.',
          'Morrer ou voltar ao checkpoint não conta como avanço.',
          'Conteúdo opcional (chefes extras, baús) aparece junto da etapa, sem desviar a rota.',
        ],
      },
      { t: 'h', text: 'Layouts da área' },
      {
        t: 'p',
        text: 'No objetivo atual, **Ver layouts da área** mostra os desenhos possíveis do mapa. Clique no desenho igual ao seu minimapa: o Guia lembra a escolha. No jogo, o mesmo painel abre por cima da tela com [[hk:zoneLayouts]].',
      },
      { t: 'h', text: 'Recompensas' },
      {
        t: 'p',
        text: 'Lista de todos os bônus permanentes da campanha (pontos passivos, Spirit, resistências, vida e outros), na ordem dos atos. Os filtros **Deveria ter pego** e **Ainda vou pegar** mostram o que ficou para trás e o que vem pela frente. A lista segue a etapa atual sozinha.',
      },
      { t: 'h', text: 'Desempenho e cronômetro' },
      {
        t: 'p',
        text: 'A visão **Desempenho** mostra o tempo de cada ato, o recorde, a diferença e as mortes da run. Em **Exportar** você salva tudo numa planilha, copia um resumo pronto para colar no Discord ou salva um arquivo de dados. O cronômetro pausa sozinho quando o jogo perde o foco, quando o personagem fica parado e na tela de login. As regras ficam em **Configurações → Campanha**.',
      },
      { t: 'h', text: 'HUD' },
      {
        t: 'p',
        text: 'A etapa atual também aparece por cima do jogo, num painel pequeno chamado **HUD**. O clique atravessa o painel: só os botões pegam o mouse. Dá para arrastar pelo quadradinho do canto e fechar no X.',
      },
      { t: 'demo', demo: 'hud', caption: 'HUD no Ato 2: chefe da área, bônus permanente, próximo destino, tempos e nível (em vermelho quando abaixo do nível da área).' },
      { t: 'goto', label: 'Abrir a Campanha', route: '/campanha' },
    ],
  },
  {
    id: 'regex',
    group: 'tabs',
    icon: 'search',
    title: 'Regex',
    intro: 'A ferramenta de Regex facilita a busca por equipamentos e modificadores dentro do jogo. É especialmente útil durante a campanha, quando você precisa procurar armas melhores, equipamentos com resistências ou botas com velocidade de movimento nos vendedores.',
    blocks: [
      {
        t: 'p',
        text: 'Você não precisa entender de Regex para usar a ferramenta. Basta selecionar o que está procurando e o Guia do Exilado monta a busca automaticamente.',
      },
      {
        t: 'p',
        text: 'Para utilizar uma busca, copie o Regex gerado, abra o vendedor ou o baú no jogo e pressione [[k:Ctrl+F]] seguido de [[k:Ctrl+V]]. O contador de caracteres ajuda a respeitar o limite de 250 caracteres do jogo.',
      },
      { t: 'h', text: 'Vendedor' },
      { t: 'p', text: 'A ferramenta é dividida em três seções:' },
      {
        t: 'list',
        items: [
          '**Criar**: monte suas próprias buscas escolhendo os equipamentos e modificadores que deseja encontrar. Você pode copiar, salvar ou adicionar a busca aos favoritos.',
          '**Biblioteca**: disponibiliza buscas prontas para facilitar a campanha, como botas com velocidade de movimento e modificadores importantes para cada tipo de arma. Você também pode personalizá-las de acordo com sua build.',
          '**Salvos**: reúne todas as buscas que você criou ou salvou. Aqui você pode editar, copiar, excluir ou adicionar uma busca ao menu rápido ([[hk:regexMenu]]). Também é possível importar e exportar suas buscas.',
        ],
      },
      { t: 'h', text: 'Tablets, Relics e Bases de itens' },
      {
        t: 'p',
        text: 'Além dos equipamentos da campanha, você também pode criar buscas específicas para Tablets, Relics e bases de itens.',
      },
      {
        t: 'p',
        text: 'Selecione o tipo de item, a raridade e os modificadores que deseja encontrar. Essas buscas são úteis tanto para organizar o baú quanto para identificar itens interessantes para sua estratégia de farm ou craft.',
      },
      { t: 'h', text: 'Menu rápido' },
      {
        t: 'p',
        text: 'Para facilitar o uso durante a campanha, o Guia do Exilado conta com um menu rápido que permite acessar suas buscas favoritas sem precisar sair do jogo.',
      },
      {
        t: 'p',
        text: 'Com o vendedor ou o baú aberto, pressione [[hk:regexMenu]]. O menu aparecerá próximo ao cursor do mouse, permitindo selecionar uma busca com o próprio mouse, com as setas do teclado e Enter ou com os números de 1 a 9.',
      },
      { t: 'p', text: 'Ao selecionar uma busca, o aplicativo preenche automaticamente o campo de pesquisa do jogo.' },
      { t: 'demo', demo: 'f6', caption: 'Buscas favoritas para uma campanha de Crossbow.' },
      {
        t: 'tip',
        text: '**Dica:** você pode personalizar o comportamento do menu rápido em **Configurações → Regex e mapas**, incluindo quais buscas serão exibidas, o fechamento automático do menu e a opção de colar o Regex no jogo.',
      },
      { t: 'goto', label: 'Abrir a Regex', route: '/regex' },
    ],
  },
  {
    id: 'mapas',
    group: 'tabs',
    icon: 'target',
    title: 'Mapas',
    intro: 'A ferramenta de Mapas ajuda você a decidir quais Waystones vale a pena fazer e quais é melhor evitar, de acordo com a sua build. Ela fica dentro da aba Regex.',
    blocks: [
      {
        t: 'p',
        text: 'Você marca uma vez os modificadores que atrapalham e os que você procura, e o Guia do Exilado usa essas escolhas para montar as buscas do baú e do trade.',
      },
      { t: 'h', text: 'Perfil' },
      { t: 'p', text: 'O perfil é dividido em duas partes:' },
      {
        t: 'list',
        items: [
          '**Evitar modificadores**: marque de 1 a 3 caveiras nos modificadores que atrapalham a sua build. Quanto mais caveiras, mais perigoso o modificador.',
          '**Procurar modificadores**: marque de 1 a 3 estrelas nos modificadores que você quer encontrar, como quantidade de itens, raridade ou tamanho dos grupos de monstros. Se quiser, defina um valor mínimo.',
        ],
      },
      { t: 'p', text: 'Você pode criar vários perfis, por exemplo um para cada build ou para cada estratégia de farm.' },
      { t: 'h', text: 'RegEx e Trade' },
      {
        t: 'p',
        text: 'Com o perfil pronto, a aba **RegEx** monta uma busca para o baú que esconde os Waystones perigosos e destaca os que têm o que você procura. A aba **Trade** usa as mesmas escolhas para procurar Waystones no site de trade, com filtros de liga, tier, preço e corrupção.',
      },
      { t: 'h', text: 'Histórico' },
      {
        t: 'p',
        text: 'O Guia do Exilado anota cada mapa que você faz. Escolha um mapa da lista para ver o layout, o chefe e como foram as suas passadas: quantas vezes você fez, o tempo médio, o melhor tempo e em quantas você morreu.',
      },
      { t: 'h', text: 'Painel do Waystone' },
      {
        t: 'p',
        text: 'Dentro do jogo, passe o mouse em cima de um Waystone e aperte [[hk:omnikey]]. Um painel mostra os números do mapa e uma avaliação (Bom, Risco baixo, médio ou alto), com os modificadores perigosos e os procurados no topo.',
      },
      { t: 'goto', label: 'Abrir Regex → Mapas', route: '/regex?type=maps' },
    ],
  },
  {
    id: 'filtro',
    group: 'tabs',
    icon: 'layers',
    title: 'Filtro de itens',
    intro: 'A ferramenta de Filtro permite ajustar o filtro de itens que você já usa, como o NeverSink ou um feito no FilterBlade. Você pode esconder o que não interessa e dar mais destaque ao que importa para a sua build.',
    blocks: [
      {
        t: 'p',
        text: 'A grande vantagem é que suas mudanças não se perdem: quando o filtro original recebe uma atualização, você aplica a versão nova com um clique e tudo o que você mudou continua lá.',
      },
      { t: 'h', text: 'Como usar' },
      {
        t: 'steps',
        items: [
          'Siga um filtro no site e selecione-o nas opções do jogo. Assim que o jogo baixar o filtro, ele aparece na ferramenta.',
          'Navegue pelas categorias no menu lateral. Para esconder um tier inteiro, basta desmarcar a caixinha ao lado dele.',
          'Para mudar o destaque de um item, abra o tier e arraste o item para outro tier. Você também pode usar o botão direito do mouse.',
          'Clique em **Aplicar no jogo**. Dentro do jogo, o filtro aparece com o nome **GuiaDoExilado**.',
        ],
      },
      { t: 'demo', demo: 'filter', caption: 'Mudanças no filtro "Zahduk campanha Crossbow", com duas moedas trocadas de tier.' },
      { t: 'h', text: 'Desfazer mudanças' },
      {
        t: 'p',
        text: 'Todas as alterações ficam reunidas em **Suas mudanças**. Você pode desfazer uma por uma ou voltar para o filtro original quando quiser.',
      },
      { t: 'h', text: 'Quando o filtro atualizar' },
      {
        t: 'list',
        items: [
          'Um ponto aparece na aba Filtro avisando que há uma versão nova. Clique em **Aplicar no jogo** para usá-la com as suas mudanças.',
          'Se quiser conferir na hora, **Buscar atualização** procura a versão mais recente do filtro.',
          'Se alguma mudança não fizer mais sentido na versão nova, ela fica marcada em **Suas mudanças** para você revisar.',
        ],
      },
      { t: 'tip', text: '**Dica:** o filtro original no site continua igual. As suas mudanças ficam guardadas apenas no Guia do Exilado.' },
      { t: 'goto', label: 'Abrir o Filtro', route: '/filtro' },
    ],
  },
  {
    id: 'upgrader',
    group: 'tabs',
    icon: 'swords',
    title: 'Upgrader',
    intro: 'O Upgrader mostra se um item é melhor para a sua build antes de você comprar ou equipar. É ideal para não gastar moedas em algo que, no fim, deixaria o personagem mais fraco.',
    blocks: [
      {
        t: 'p',
        text: 'Para funcionar, ele usa o Path of Building 2 instalado no seu computador. Você só precisa importar a build uma vez.',
      },
      { t: 'h', text: 'Como usar' },
      {
        t: 'steps',
        items: [
          'Instale o Path of Building 2. O Guia do Exilado encontra o programa sozinho; se não encontrar, indique a pasta em **Configurações → Integrações**.',
          'Em **Minhas builds**, importe a sua build pelo arquivo do Path of Building, pelo código da build ou por um link do pobb.in. Antes, deixe a sua habilidade principal de dano selecionada no Path of Building.',
          'No jogo, passe o mouse em cima de um item e aperte [[hk:pobCompare]]. Um card mostra uma nota e o que melhora ou piora.',
        ],
      },
      { t: 'demo', demo: 'upgrader', caption: 'Card de um arco com a build "Pathfinder ice shot".' },
      { t: 'p', text: 'Dentro do app, a ferramenta tem mais duas seções:' },
      {
        t: 'list',
        items: [
          '**Comparar item**: mostra a comparação completa, linha por linha, entre o item novo e o que você está usando.',
          '**Buscar upgrades**: procura no trade itens que melhoram a sua build e mostra a nota de cada um.',
        ],
      },
      { t: 'h', text: 'Como ler a nota' },
      {
        t: 'p',
        text: 'A nota **50** significa que o item é igual ao que você já está usando. Acima de 50, ele é melhor; abaixo, é pior. Se o item deixar alguma resistência abaixo do máximo ou faltar mana, nível ou atributo para usá-lo, o card avisa, mesmo com uma nota alta.',
      },
      { t: 'tip', text: '**Dica:** a build do Upgrader é a mesma da aba **Minha build**. Na barra de cima você troca de build (ela passa a ser a sua build) e escolhe se quer avaliar o item para **Mapa** ou para **Chefe**.' },
      { t: 'goto', label: 'Abrir o Upgrader', route: '/upgrader' },
    ],
  },
  {
    id: 'preco',
    group: 'game',
    icon: 'diamond',
    title: 'Checagem de preço',
    intro: 'A checagem de preço mostra quanto vale um item sem você precisar sair do jogo. Ela consulta o site de trade oficial e traz os anúncios mais parecidos com o seu item.',
    blocks: [
      {
        t: 'p',
        text: 'Passe o mouse em cima do item e aperte uma das teclas abaixo. A janela de preço abre ao lado do inventário ou do baú, sem cobrir o item, e você continua jogando normalmente.',
      },
      {
        t: 'keys',
        rows: [
          { hk: 'priceCheck', text: 'Abre a janela de preço, que fecha sozinha quando você afasta o mouse. Segure Ctrl para mantê-la aberta.' },
          { hk: 'priceLocked', text: 'Abre a janela de preço e ela fica na tela até você apertar Esc ou clicar fora.' },
        ],
      },
      { t: 'h', text: 'O que a janela mostra' },
      {
        t: 'list',
        items: [
          '**Valor estimado**: para itens raros, uma faixa de preço calculada a partir dos anúncios mais baratos e parecidos.',
          '**Anúncios**: preço, nível do item, vendedor e há quanto tempo o item está à venda. O ícone de olho mostra o item do anúncio.',
          '**Sussurro**: envia a mensagem pronta para o vendedor com um clique.',
          '**Moedas**: preço atual do poe.ninja, valor da pilha inteira e preço por unidade.',
        ],
      },
      { t: 'h', text: 'Ajustar a busca' },
      {
        t: 'p',
        text: 'Cada modificador pode ser marcado ou desmarcado, com valor mínimo e máximo. Use **Exata** para buscar itens com os mesmos valores do seu ou **Amplo** para ver itens um pouco mais fracos. Você também pode trocar a liga no topo da janela.',
      },
      { t: 'h', text: 'Conta do trade' },
      {
        t: 'p',
        text: 'Conectar sua conta do trade é opcional, mas deixa as buscas e o Upgrader mais completos. Para isso, vá em **Configurações → Preço → Entrar** e faça login na página oficial. O Guia do Exilado não tem acesso à sua senha.',
      },
      {
        t: 'tip',
        kind: 'warn',
        text: '**Dica:** se aparecer "Aguarde" com alguns segundos, é o limite de buscas do site de trade. Espere o tempo indicado e tente de novo.',
      },
    ],
  },
  {
    id: 'paineis',
    group: 'game',
    icon: 'window',
    title: 'Painéis no jogo',
    intro: 'Os painéis aparecem por cima do jogo quando você aperta uma tecla. Eles trazem informações na hora, sem você precisar abrir sites ou sair da partida.',
    blocks: [
      { t: 'h', text: 'Informações do item' },
      {
        t: 'p',
        text: 'Passe o mouse em cima de um item e aperte [[hk:omnikey]]. O painel que aparece depende do item:',
      },
      {
        t: 'list',
        items: [
          '**Equipamentos e outros itens**: atalhos para a Wiki, o PoE2DB e o Craft of Exile. Com uma build no Upgrader, aparece também o botão para buscar um upgrade.',
          '**Waystones**: a avaliação do mapa, explicada na seção Mapas.',
          '**Gemas**: os grupos de gemas da sua build, na etapa do seu nível. Use [[hk:gemSetPrev]] e [[hk:gemSetNext]] para trocar de grupo e clique numa gema para buscá-la no jogo.',
          '**Emoções (Liquid Ire e as outras)**: a quantidade vai direto para a ferramenta Instill.',
        ],
      },
      { t: 'h', text: 'Outros painéis' },
      {
        t: 'keys',
        rows: [
          { hk: 'zoneLayouts', text: 'Mostra os layouts da área atual. Escolha o desenho igual ao seu minimapa.' },
          { hk: 'passiveTree', text: 'Mostra a árvore da sua build por cima da árvore do jogo. Verde é ponto novo, branco continua e vermelho sai.' },
          { hk: 'stashPrices', text: 'Segure com uma aba especial do baú aberta, como Moedas ou Essências, para ver o preço de cada item.' },
          { hk: 'runeshape', text: 'Mostra as recompensas possíveis das runas, com o preço de cada uma.' },
        ],
      },
      { t: 'h', text: 'Mover, fixar e fechar' },
      {
        t: 'list',
        items: [
          'Você pode arrastar os cards e a árvore para onde preferir e fixá-los com a tachinha.',
          'Ao abrir um painel novo, o anterior fecha, a não ser que esteja fixado.',
          'Um toque no [[k:ESC]] fecha o painel aberto.',
        ],
      },
      {
        t: 'tip',
        text: '**Dica:** em **Configurações → Geral e interface** você pode ligar ou desligar cada painel e mudar o tamanho, a posição e o visual.',
      },
    ],
  },
  {
    id: 'economia',
    group: 'tabs',
    icon: 'coins',
    title: 'Economia',
    intro: 'A aba Economia mostra os preços do poe.ninja dentro do app, separados por categoria. É útil para saber o que vale a pena vender e acompanhar o mercado da liga.',
    blocks: [
      {
        t: 'list',
        items: [
          '**Categorias**: no menu da esquerda ficam Moedas, Fragmentos, Runas, Essências, Gemas, Delírio e outras. A estrela guarda um item nos seus **Favoritos**.',
          '**Destaques**: no topo aparecem os itens em destaque no momento, junto com a escolha da liga.',
          '**Variação**: cada item mostra o valor atual, um gráfico pequeno e quanto o preço mudou nos últimos 7 dias.',
          '**Conversor**: converte valores entre moedas, por exemplo quantos Exalted valem um Divine.',
        ],
      },
      { t: 'tip', text: '**Dica:** a pesquisa procura em todas as categorias de uma vez.' },
      { t: 'goto', label: 'Abrir a Economia', route: '/economia' },
    ],
  },
  {
    id: 'guias',
    group: 'tabs',
    icon: 'book',
    title: 'Guias e Builds',
    intro: 'Na aba Guias você encontra textos curtos para ler dentro do app, na aba Builds, uma biblioteca de builds de criadores de conteúdo, e na aba Minha build, a sua build.',
    blocks: [
      { t: 'h', text: 'Guias' },
      {
        t: 'p',
        text: 'Os guias são separados por tema (Campanha, Endgame, Farm, Crafting e Economia) e por nível (iniciante, intermediário e avançado). Você pode guardar os que quiser em **Favoritos** ou em **Ler mais tarde**, e o **Histórico** mostra o que você já leu.',
      },
      { t: 'h', text: 'Builds' },
      {
        t: 'p',
        text: 'Escolha a classe, se a build é para começo de liga ou endgame e o idioma do guia. Em **Ver build** você encontra o resumo, o estilo de jogo, a dificuldade e os links do criador, como guia escrito, vídeo e Path of Building.',
      },
      { t: 'h', text: 'Seguir uma build' },
      {
        t: 'p',
        text: 'Clique em **Seguir** numa build da biblioteca ou cole um código do Path of Building ou um link (pobb.in, poe.ninja, Maxroll, Mobalytics) na aba **Minha build**. O app separa a build nas etapas do criador e mostra as gemas, os itens, a árvore e as notas de cada uma. No jogo, [[hk:followBuild]] mostra a etapa do seu nível. Build de um personagem do poe.ninja tem o botão **Atualizar**: quando a build mudar lá, um clique traz a versão nova.',
      },
      {
        t: 'tip',
        text: '**Uma build só:** a sua build é a mesma do Upgrader, das gemas e da árvore ([[hk:passiveTree]]). Se ela não tiver Path of Building (Maxroll e a maioria do Mobalytics), o Upgrader fica sem build.',
      },
      { t: 'goto', label: 'Abrir os Guias', route: '/guias' },
      { t: 'goto', label: 'Abrir Minha build', route: '/minha-build' },
    ],
  },
  {
    id: 'ferramentas',
    group: 'tabs',
    icon: 'sliders',
    title: 'Ferramentas',
    intro: 'A aba Ferramentas reúne funções menores que ajudam no dia a dia do jogo. Cada uma fica em um item do menu lateral.',
    blocks: [
      { t: 'h', text: 'Macros' },
      {
        t: 'p',
        text: 'Os macros enviam comandos de chat sem você precisar digitar. Aperte [[hk:hideout]] para ir direto ao hideout ou [[hk:macroMenu]] para abrir um menu com os seus comandos, como /exit, /dnd e /played. Escolha com o mouse ou com os números de 1 a 9.',
      },
      { t: 'demo', demo: 'macros', caption: 'Menu de macros com os comandos de chat cadastrados.' },
      { t: 'h', text: 'Simulador de Craft' },
      {
        t: 'p',
        text: 'Teste moedas, essências e omens em uma base sem gastar nada no jogo. O **Pool de modificadores** mostra o que pode sair e a chance de cada modificador.',
      },
      { t: 'h', text: 'Instill' },
      {
        t: 'p',
        text: 'Mostra quais passivas você consegue fazer com as suas emoções. Digite quantas você tem ou passe o mouse numa pilha no jogo e aperte [[hk:omnikey]]. Depois, clique numa passiva para buscá-la no jogo.',
      },
      { t: 'h', text: 'Alarmes, Notas e Trocas' },
      {
        t: 'list',
        items: [
          '**Alarmes**: crie um temporizador ou escolha um horário. O aviso toca um som e aparece por cima do jogo.',
          '**Notas**: um caderno com modelos e lista de objetivos. Você pode fixar uma nota por cima do jogo.',
          '**Trocas**: calcula a razão entre moedas e guarda um diário das suas compras e vendas.',
        ],
      },
      { t: 'goto', label: 'Abrir as Ferramentas', route: '/ferramentas' },
    ],
  },
  {
    id: 'configuracoes',
    group: 'more',
    icon: 'gear',
    title: 'Configurações',
    intro: 'As Configurações ficam no botão de engrenagem, no topo da janela. Se não souber onde está uma opção, use a pesquisa no topo do menu.',
    blocks: [
      {
        t: 'list',
        items: [
          '**Geral e interface**: idiomas, tamanho da janela, abrir com ESC e as opções de cada painel do jogo.',
          '**Integrações**: personagem, jogo e Path of Building 2.',
          '**Atalhos**: todas as teclas. O app avisa quando outro programa já usa a mesma tecla.',
          '**Campanha**: como o guia e o cronômetro funcionam.',
          '**Regex e mapas**: opções do menu rápido e o perfil de mapas ativo.',
          '**Preço**: opções da checagem de preço e a sua conta do trade.',
          '**Transmissão (OBS)**: link para mostrar o Guia na sua live.',
          '**Versão**: versão instalada e botão de atualizar.',
        ],
      },
      {
        t: 'tip',
        text: '**Dica:** a **Escala da interface** muda o tamanho da janela principal, e o **Tamanho geral dos overlays** muda todos os painéis do jogo de uma vez.',
      },
      { t: 'goto', label: 'Abrir Configurações', route: '/configuracoes' },
    ],
  },
  {
    id: 'problemas',
    group: 'more',
    icon: 'info',
    title: 'Problemas comuns',
    intro: 'Se alguma coisa não estiver funcionando, veja abaixo as situações mais comuns e como resolver cada uma.',
    blocks: [
      {
        t: 'faq',
        items: [
          {
            q: 'Os atalhos não fazem nada',
            a: 'Os atalhos só funcionam com o jogo aberto na tela. Se aparecer um **!** vermelho no topo do app, o jogo está aberto como administrador: abra o jogo normalmente ou abra o Guia também como administrador. Se outro programa usa a mesma tecla, troque-a em **Configurações → Atalhos**.',
          },
          { q: 'Os painéis não aparecem por cima do jogo', a: 'Deixe o jogo em **janela** ou **tela cheia sem bordas**. Em tela cheia comum, o Windows não deixa nada aparecer por cima.' },
          {
            q: 'O rodapé não mostra "Acompanhando o jogo"',
            a: 'Vá em **Configurações → Integrações** e escolha o arquivo Client.txt, que fica na pasta logs, dentro da pasta do jogo.',
          },
          {
            q: 'O guia da campanha não avança',
            a: 'O guia avança quando você entra na área de destino. Entre numa área mais à frente para ele se ajustar ou use **Próxima etapa**.',
          },
          { q: 'As buscas de Regex não encontram nada', a: 'Confira se o **idioma do jogo** nas Configurações é o mesmo que você usa no Path of Exile 2.' },
          { q: 'O Upgrader não encontra o Path of Building 2', a: 'Indique a pasta do Path of Building 2 em **Configurações → Integrações**.' },
          {
            q: 'O jogo trava com o app aberto',
            a: 'Ligue **Desativar aceleração por hardware** em **Configurações → Geral e interface** e reinicie o app.',
          },
          {
            q: 'O Windows avisa "aplicativo não reconhecido"',
            a: 'Esse aviso é comum em programas independentes. Clique em **Mais informações** e depois em **Executar assim mesmo**.',
          },
        ],
      },
      { t: 'h', text: 'Segurança' },
      {
        t: 'p',
        text: 'O Guia do Exilado segue as regras da GGG para ferramentas de terceiros. Cada tecla faz no máximo uma ação no jogo, e o app não lê a tela nem a memória do jogo.',
      },
      { t: 'h', text: 'Suporte' },
      {
        t: 'p',
        text: 'Dúvidas, bugs e sugestões são atendidos pelo Discord. Se for um bug, envie junto o arquivo debug.log, que fica em %APPDATA%\\guia-do-exilado.',
      },
      { t: 'support' },
    ],
  },
];
