import type { Card } from "../types";

export const MAJORS: Card[] = [
  {
    id: "maior-00-louco",
    name: "O Louco",
    arcana: "major",
    number: 0,
    element: "air",
    upright: {
      keywords: ["começo", "espontaneidade", "liberdade", "confiança", "aventura"],
      meaning: [
        "O Louco é o ponto de partida de toda a jornada dos Arcanos Maiores. Na imagem, um jovem caminha despreocupado à beira de um penhasco, com uma trouxa leve no ombro, uma flor branca na mão e um cachorrinho ao lado. Ele não sabe exatamente para onde vai, e é justamente isso que o torna livre: a carta fala de abertura ao novo, de dar um passo sem ter todas as respostas.",
        "Quando aparece em uma leitura, costuma indicar um recomeço, uma mudança de rumo ou um convite para confiar mais no próprio impulso. Pode ser uma viagem, um projeto inesperado ou simplesmente uma atitude mais leve diante da vida. A carta pede que você se permita experimentar, sem se prender demais ao medo de errar.",
      ],
    },
    reversed: {
      keywords: ["imprudência", "hesitação", "dispersão", "medo do novo"],
      meaning: [
        "Invertido, o Louco mostra que a energia de começo está desregulada. Às vezes ela transborda: você se joga sem olhar para o penhasco, ignora sinais óbvios e confunde liberdade com falta de cuidado. Outras vezes ela trava: existe vontade de mudar, mas o receio do desconhecido faz você adiar indefinidamente o primeiro passo.",
        "Na leitura, observe qual dos dois lados ressoa com a sua situação. A carta não proíbe o salto; ela sugere olhar o chão antes, ou então admitir que o medo, e não a prudência, é o que está segurando você.",
      ],
    },
  },
  {
    id: "maior-01-mago",
    name: "O Mago",
    arcana: "major",
    number: 1,
    upright: {
      keywords: ["iniciativa", "habilidade", "foco", "manifestação"],
      meaning: [
        "O Mago está diante de uma mesa onde repousam os símbolos dos quatro naipes: a taça, a espada, o bastão e o pentáculo. Uma das mãos aponta para o céu e a outra para a terra, como se ele fosse um canal entre a ideia e a realidade. É a carta de quem tem as ferramentas nas mãos e sabe usá-las.",
        "Em uma leitura, o Mago indica que você tem os recursos necessários para começar algo concreto. É hora de agir com intenção, organizar seus talentos e colocar a vontade em movimento. Costuma surgir quando a pessoa precisa parar de esperar o momento perfeito e assumir a autoria do que deseja construir.",
      ],
    },
    reversed: {
      keywords: ["manipulação", "talento desperdiçado", "bloqueio", "falta de foco"],
      meaning: [
        "Invertido, o Mago sugere que a habilidade está presente, mas mal direcionada. Pode ser energia espalhada em muitas frentes sem concluir nenhuma, insegurança que impede você de usar o que sabe, ou ainda o uso da esperteza para convencer e enganar, seja os outros, seja a si mesmo.",
        "Na leitura, vale perguntar: estou usando meus recursos de forma honesta e focada? A carta pode também alertar para alguém ao seu redor que fala muito bem, mas cujas promessas não se sustentam.",
      ],
    },
  },
  {
    id: "maior-02-sacerdotisa",
    name: "A Sacerdotisa",
    arcana: "major",
    number: 2,
    upright: {
      keywords: ["intuição", "silêncio", "mistério", "sabedoria interior"],
      meaning: [
        "A Sacerdotisa está sentada entre duas colunas, uma clara e uma escura, com um véu de romãs atrás dela e um pergaminho parcialmente escondido no colo. Ela guarda um conhecimento que não se revela pela pressa nem pela lógica, mas pela escuta atenta. A lua a seus pés reforça a ligação com os ciclos e com o que está abaixo da superfície.",
        "Quando aparece, a carta pede que você confie na intuição e dê espaço ao silêncio antes de decidir. Nem tudo está claro ainda, e tudo bem: algumas respostas amadurecem por dentro. É um bom momento para observar, sonhar, anotar percepções e não expor seus planos antes da hora.",
      ],
    },
    reversed: {
      keywords: ["intuição ignorada", "segredos", "desconexão", "ruído interno"],
      meaning: [
        "Invertida, a Sacerdotisa indica que a voz interior está abafada. Você pode estar buscando respostas só fora, em opiniões alheias, e deixando de lado o que sente. Também pode haver segredos pesando, informações escondidas ou uma tendência a se fechar tanto que a introspecção vira isolamento.",
        "Na leitura, a carta convida a reduzir o barulho e reencontrar um espaço de quietude. Se algo parece oculto, talvez seja hora de perguntar com mais clareza em vez de apenas desconfiar.",
      ],
    },
  },
  {
    id: "maior-03-imperatriz",
    name: "A Imperatriz",
    arcana: "major",
    number: 3,
    upright: {
      keywords: ["abundância", "criatividade", "cuidado", "fertilidade", "prazer"],
      meaning: [
        "A Imperatriz repousa em almofadas confortáveis no meio de um campo de trigo maduro, com uma floresta e um riacho ao fundo. Ela representa a natureza em pleno florescimento: o que é nutrido, cresce. É a carta da criatividade, do corpo, dos sentidos e do cuidado que faz as coisas vingarem.",
        "Em uma leitura, costuma apontar para um período fértil, seja para projetos, relações, a casa ou a própria saúde. Pode falar de maternidade em sentido literal ou simbólico, de criar algo com as mãos ou de se permitir desfrutar da beleza e do conforto. A carta lembra que crescer também exige tempo e acolhimento.",
      ],
    },
    reversed: {
      keywords: ["esgotamento", "dependência", "estagnação criativa", "descuido de si"],
      meaning: [
        "Invertida, a Imperatriz mostra que o fluxo de cuidado está desequilibrado. Você pode estar cuidando tanto dos outros que se esqueceu de si, ou sufocando alguém com proteção demais. Também pode indicar um bloqueio criativo, uma sensação de que nada floresce por mais que você se esforce.",
        "Na leitura, a carta sugere voltar ao básico: descanso, alimentação, contato com a natureza, prazer simples. Às vezes o terreno precisa ficar em pousio antes de voltar a dar frutos.",
      ],
    },
  },
  {
    id: "maior-04-imperador",
    name: "O Imperador",
    arcana: "major",
    number: 4,
    element: "fire",
    upright: {
      keywords: ["estrutura", "liderança", "estabilidade", "disciplina", "proteção"],
      meaning: [
        "O Imperador está sentado em um trono de pedra decorado com cabeças de carneiro, símbolo de Áries, diante de montanhas áridas. Ele veste uma armadura sob o manto: é a figura que organiza, define limites e sustenta o que foi construído. Onde a Imperatriz faz crescer, o Imperador dá forma e ordem.",
        "Quando aparece, a carta fala de responsabilidade, planejamento e autoridade, seja a sua, seja a de alguém com quem você lida, como um chefe ou uma instituição. É um convite a criar rotinas, estabelecer regras claras e assumir o comando da situação com firmeza e sem perder a justiça.",
      ],
    },
    reversed: {
      keywords: ["rigidez", "autoritarismo", "falta de limites", "insegurança"],
      meaning: [
        "Invertido, o Imperador mostra a estrutura desregulada. De um lado, pode surgir controle excessivo, teimosia ou uma autoridade que oprime em vez de proteger. Do outro, a ausência de disciplina: projetos sem base, dificuldade de dizer não, ou a sensação de que ninguém está segurando o leme.",
        "Na leitura, observe sua relação com o poder e com as regras. Talvez você precise flexibilizar algo que endureceu, ou então construir finalmente a organização que está faltando.",
      ],
    },
  },
  {
    id: "maior-05-hierofante",
    name: "O Hierofante",
    arcana: "major",
    number: 5,
    element: "earth",
    upright: {
      keywords: ["tradição", "ensino", "instituições", "valores", "orientação"],
      meaning: [
        "O Hierofante é uma figura religiosa sentada entre duas colunas, abençoando dois discípulos ajoelhados, com duas chaves cruzadas a seus pés. Ele representa o saber transmitido: escolas, religiões, tradições familiares e qualquer sistema que guarda e ensina um conjunto de valores.",
        "Em uma leitura, pode indicar a busca por um mentor, um curso, um ritual ou uma comunidade que compartilhe suas crenças. Também fala de seguir caminhos já testados, de respeitar o que funciona e de aprender com quem veio antes. Às vezes aparece em perguntas sobre compromissos formais, como casamentos e contratos.",
      ],
    },
    reversed: {
      keywords: ["rebeldia", "dogmatismo", "questionamento", "caminho próprio"],
      meaning: [
        "Invertido, o Hierofante questiona as regras. Pode ser um momento em que as tradições já não fazem sentido para você e surge a necessidade de pensar por conta própria. Também pode apontar o outro extremo: apego cego a normas, moralismo ou uma instituição que exige obediência sem explicar por quê.",
        "Na leitura, a carta pede discernimento. Nem toda tradição precisa ser descartada e nem toda regra precisa ser seguida; o desafio é encontrar valores que você reconheça como seus.",
      ],
    },
  },
  {
    id: "maior-06-enamorados",
    name: "Os Enamorados",
    arcana: "major",
    number: 6,
    element: "air",
    upright: {
      keywords: ["escolha", "união", "afinidade", "valores", "harmonia"],
      meaning: [
        "Na carta, um homem e uma mulher estão nus diante de um anjo que os abençoa do alto. Atrás da mulher há uma árvore com uma serpente; atrás do homem, uma árvore em chamas. A imagem fala de amor, mas também de escolha: unir-se a algo ou a alguém é uma decisão que envolve valores profundos.",
        "Em uma leitura, os Enamorados podem indicar um relacionamento significativo, uma parceria ou uma forte afinidade. Mas muitas vezes falam de uma decisão importante, em que você precisa escolher com o coração alinhado aos seus princípios. A pergunta da carta é: o que é verdadeiro para mim?",
      ],
    },
    reversed: {
      keywords: ["desalinhamento", "indecisão", "conflito de valores", "desequilíbrio"],
      meaning: [
        "Invertida, a carta indica desarmonia. Em relacionamentos, pode mostrar desequilíbrio, falta de comunicação ou a percepção de que vocês querem coisas diferentes. Em decisões, aponta para a dificuldade de escolher, ou para escolhas feitas por conveniência e não por convicção.",
        "Na leitura, vale revisar se suas ações estão de acordo com o que você valoriza. Às vezes o conflito externo é reflexo de uma divisão interna que precisa ser olhada com honestidade.",
      ],
    },
  },
  {
    id: "maior-07-carro",
    name: "O Carro",
    arcana: "major",
    number: 7,
    element: "water",
    upright: {
      keywords: ["determinação", "avanço", "vitória", "autocontrole"],
      meaning: [
        "O Carro mostra um guerreiro de pé em uma carruagem, puxada por duas esfinges, uma branca e uma preta. Ele não segura rédeas: conduz pela força da vontade, mantendo unidas forças que puxam para lados diferentes. É a carta do movimento com direção.",
        "Quando aparece, indica que você pode avançar se mantiver o foco e a disciplina. Fala de conquistas obtidas com esforço, de superar obstáculos e às vezes de viagens ou mudanças concretas. A carta lembra que vencer depende de alinhar emoção e razão, em vez de deixar uma delas dominar.",
      ],
    },
    reversed: {
      keywords: ["descontrole", "dispersão", "agressividade", "estagnação"],
      meaning: [
        "Invertido, o Carro perde o rumo. As esfinges puxam cada uma para um lado e você se sente sem controle, empurrado pelas circunstâncias ou pelos próprios impulsos. Também pode indicar forçar demais uma situação, atropelando pessoas, ou o oposto: ficar parado esperando motivação.",
        "Na leitura, a carta pede uma pausa para definir para onde você realmente quer ir. Sem destino claro, até muita energia vira apenas cansaço.",
      ],
    },
  },
  {
    id: "maior-08-forca",
    name: "A Força",
    arcana: "major",
    number: 8,
    element: "fire",
    upright: {
      keywords: ["coragem", "paciência", "compaixão", "força interior"],
      meaning: [
        "A Força mostra uma mulher que fecha suavemente a boca de um leão, sem esforço aparente. Acima de sua cabeça flutua o símbolo do infinito. A carta fala de uma força que não é bruta: é a coragem tranquila de lidar com os próprios instintos, medos e raivas com firmeza e gentileza ao mesmo tempo.",
        "Em uma leitura, indica que você tem recursos internos para enfrentar a situação. Pode ser preciso paciência, persistência ou a capacidade de acalmar alguém, inclusive a si mesmo. É uma carta de autoconfiança que não precisa se impor pelo barulho.",
      ],
    },
    reversed: {
      keywords: ["insegurança", "impulsividade", "autocrítica", "esgotamento"],
      meaning: [
        "Invertida, a Força indica que o leão está solto ou que a mulher perdeu a confiança em si. Pode aparecer como explosões de raiva, ansiedade, impulsos difíceis de conter, ou como uma voz interna que duvida de tudo o que você faz.",
        "Na leitura, a carta sugere reconstruir a força aos poucos, com compaixão por si mesmo. Domar o leão não é reprimi-lo, e sim aprender a conviver com ele sem deixar que ele decida tudo.",
      ],
    },
  },
  {
    id: "maior-09-eremita",
    name: "O Eremita",
    arcana: "major",
    number: 9,
    element: "earth",
    upright: {
      keywords: ["introspecção", "solitude", "busca", "sabedoria", "orientação"],
      meaning: [
        "O Eremita é um velho de capuz no alto de uma montanha nevada, segurando um cajado e uma lanterna com uma estrela dentro. Ele se afastou do movimento do mundo para enxergar com mais clareza. Sua luz não ilumina o caminho inteiro, apenas o próximo passo.",
        "Quando aparece, a carta sugere um período de recolhimento, reflexão e busca de sentido. Pode ser necessário passar um tempo sozinho, estudar, meditar ou se afastar de distrações. Também pode indicar um mentor discreto ou a sabedoria que você já acumulou e pode compartilhar.",
      ],
    },
    reversed: {
      keywords: ["isolamento", "solidão", "fuga", "excesso de reclusão"],
      meaning: [
        "Invertido, o Eremita mostra que o recolhimento passou do ponto ou foi evitado. De um lado, você pode estar se isolando demais, fugindo do contato por medo ou mágoa. Do outro, pode estar tão envolvido com o barulho externo que nunca para para se ouvir.",
        "Na leitura, a carta convida a equilibrar: buscar silêncio se faltar, e buscar pessoas se a solidão estiver pesando. A lanterna também serve para encontrar o caminho de volta.",
      ],
    },
  },
  {
    id: "maior-10-roda-da-fortuna",
    name: "A Roda da Fortuna",
    arcana: "major",
    number: 10,
    upright: {
      keywords: ["ciclos", "mudança", "destino", "oportunidade", "virada"],
      meaning: [
        "A Roda da Fortuna mostra uma grande roda no céu, cercada por figuras simbólicas: uma esfinge no topo, uma serpente descendo e uma figura subindo do outro lado, além de quatro seres alados nos cantos lendo livros. A imagem lembra que a vida se move em ciclos e que nada fica no mesmo lugar para sempre.",
        "Em uma leitura, a carta costuma indicar uma virada, um momento em que as coisas começam a se mover, muitas vezes de modo inesperado. Pode trazer oportunidades e boa sorte, mas sobretudo pede adaptação. Aproveite o movimento, sabendo que ele faz parte de algo maior do que o seu controle.",
      ],
    },
    reversed: {
      keywords: ["resistência à mudança", "repetição", "atraso", "má fase"],
      meaning: [
        "Invertida, a Roda parece emperrada. Você pode sentir que está repetindo os mesmos padrões, ou que as coisas não andam por mais que tente. Também pode indicar uma fase difícil, em que a roda está descendo, e a tentação de lutar contra o que não pode ser mudado.",
        "Na leitura, observe os ciclos que se repetem na sua vida. Entender o padrão é o primeiro passo para mudar a parte que depende de você; o resto pede paciência até a roda girar de novo.",
      ],
    },
  },
  {
    id: "maior-11-justica",
    name: "A Justiça",
    arcana: "major",
    number: 11,
    element: "air",
    upright: {
      keywords: ["equilíbrio", "verdade", "responsabilidade", "decisão", "causa e efeito"],
      meaning: [
        "A Justiça está sentada entre duas colunas, segurando uma espada erguida em uma mão e uma balança na outra. Ela olha de frente, sem venda: vê as coisas como são. A carta fala de avaliar com clareza, pesar os fatos e assumir as consequências das próprias escolhas.",
        "Quando aparece, pode indicar assuntos legais, contratos ou decisões que exigem imparcialidade. Em um sentido mais amplo, lembra que suas ações geram resultados e que agir com honestidade tende a trazer equilíbrio. É um convite a ser justo com os outros e consigo.",
      ],
    },
    reversed: {
      keywords: ["injustiça", "desonestidade", "parcialidade", "fuga da responsabilidade"],
      meaning: [
        "Invertida, a Justiça mostra a balança desequilibrada. Pode haver uma situação injusta, um julgamento parcial ou a sensação de não ser tratado com equidade. Também pode apontar para dentro: dificuldade de admitir a própria parte em um problema, ou culpa excessiva por algo que não depende só de você.",
        "Na leitura, a carta pede honestidade sobre os fatos. Antes de buscar reparação, vale entender com calma o que realmente aconteceu e o que cabe a cada um.",
      ],
    },
  },
  {
    id: "maior-12-enforcado",
    name: "O Enforcado",
    arcana: "major",
    number: 12,
    element: "water",
    upright: {
      keywords: ["pausa", "entrega", "nova perspectiva", "espera", "sacrifício"],
      meaning: [
        "O Enforcado está pendurado de cabeça para baixo por um pé, preso a uma árvore viva. Apesar da posição, seu rosto está sereno e há uma auréola em volta da cabeça. Ele não está sendo punido: escolheu parar e ver o mundo por outro ângulo.",
        "Em uma leitura, a carta indica um momento de suspensão, em que forçar não adianta. Pode ser preciso esperar, abrir mão de algo ou mudar completamente a forma como você enxerga a situação. Muitas vezes a solução aparece justamente quando você para de lutar e se permite observar.",
      ],
    },
    reversed: {
      keywords: ["impaciência", "estagnação", "sacrifício inútil", "resistência"],
      meaning: [
        "Invertido, o Enforcado mostra uma pausa que não está servindo para nada. Você pode estar preso em uma espera sem fim, adiando uma decisão por medo, ou se sacrificando por alguém ou algo que não devolve nada. Também pode indicar impaciência: querer sair da suspensão antes de entender o que ela tem a ensinar.",
        "Na leitura, pergunte se essa espera ainda tem propósito. Se não tiver, talvez seja hora de se soltar da árvore e seguir.",
      ],
    },
  },
  {
    id: "maior-13-morte",
    name: "A Morte",
    arcana: "major",
    number: 13,
    element: "water",
    upright: {
      keywords: ["fim de ciclo", "transformação", "desapego", "renovação"],
      meaning: [
        "A Morte aparece como um esqueleto de armadura montado em um cavalo branco, carregando uma bandeira com uma rosa branca. Diante dela, um rei caído, uma criança e um religioso reagem de modos diferentes. Ao fundo, o sol nasce entre duas torres. Apesar da imagem forte, a carta quase nunca fala de morte física: fala de fim e transformação.",
        "Quando aparece em uma leitura, indica que algo está terminando para dar lugar ao novo. Pode ser uma fase, uma relação, um emprego ou uma forma antiga de ser. A carta pede que você aceite o encerramento em vez de se agarrar ao que já cumpriu seu papel, porque é isso que abre espaço para a renovação.",
      ],
    },
    reversed: {
      keywords: ["apego", "medo de mudar", "transição arrastada", "estagnação"],
      meaning: [
        "Invertida, a Morte mostra uma transformação que está sendo evitada ou arrastada. Você pode estar se agarrando a algo que já acabou, prolongando uma situação por medo do vazio que viria depois. Isso costuma gerar cansaço e a sensação de estar parado no tempo.",
        "Na leitura, a carta convida a reconhecer o que precisa ser deixado. O fim pode ser gradual, mas resistir a ele indefinidamente costuma doer mais do que atravessá-lo.",
      ],
    },
  },
  {
    id: "maior-14-temperanca",
    name: "A Temperança",
    arcana: "major",
    number: 14,
    element: "fire",
    upright: {
      keywords: ["equilíbrio", "moderação", "paciência", "integração", "cura"],
      meaning: [
        "A Temperança mostra um anjo com um pé na água e outro na terra, despejando líquido de uma taça para outra em um fluxo contínuo. Ao fundo, um caminho leva a montanhas sob uma coroa de luz. A carta fala de misturar elementos diferentes na medida certa, sem pressa, até encontrar a harmonia.",
        "Em uma leitura, indica um período de ajuste e equilíbrio. Pode ser preciso conciliar desejos opostos, encontrar o meio-termo em uma relação ou cuidar da saúde com constância. É uma carta de cura lenta e de progresso que vem da paciência, não dos extremos.",
      ],
    },
    reversed: {
      keywords: ["excesso", "desequilíbrio", "impaciência", "falta de harmonia"],
      meaning: [
        "Invertida, a Temperança mostra a mistura desandada. Pode haver excessos, seja de trabalho, comida, gastos ou emoções, ou uma tendência a ir de um extremo a outro. Também pode indicar conflitos em que nenhum lado aceita ceder, ou pressa para resolver algo que pede tempo.",
        "Na leitura, a carta sugere voltar ao centro. Pergunte onde você está exagerando e onde está faltando, e ajuste aos poucos, uma taça de cada vez.",
      ],
    },
  },
  {
    id: "maior-15-diabo",
    name: "O Diabo",
    arcana: "major",
    number: 15,
    element: "earth",
    upright: {
      keywords: ["apego", "tentação", "vícios", "materialismo", "sombra"],
      meaning: [
        "O Diabo aparece como uma figura com chifres de bode e asas de morcego, sentado sobre um pedestal ao qual estão acorrentados um homem e uma mulher. Repare que as correntes estão frouxas em seus pescoços: eles poderiam sair, mas permanecem. A carta fala de prisões que aceitamos, muitas vezes sem perceber.",
        "Em uma leitura, pode indicar vícios, dependências, relações possessivas, obsessão por dinheiro ou prazer, ou qualquer padrão que tira sua liberdade. Também convida a olhar para a própria sombra, os desejos e medos que preferimos esconder. Reconhecer a corrente é o primeiro passo para tirá-la.",
      ],
    },
    reversed: {
      keywords: ["libertação", "consciência", "recaída", "medo da própria sombra"],
      meaning: [
        "Invertido, o Diabo costuma indicar o início de uma libertação: você percebe as correntes e começa a se afastar do que o prendia. Mas o processo pode ter idas e vindas, com recaídas e tentações de voltar ao conhecido.",
        "Em outros casos, a carta invertida aponta para uma sombra tão reprimida que age escondida, aparecendo em culpas, compulsões discretas ou julgamentos duros sobre os outros. Na leitura, a sugestão é encarar esse lado com honestidade, sem vergonha excessiva.",
      ],
    },
  },
  {
    id: "maior-16-torre",
    name: "A Torre",
    arcana: "major",
    number: 16,
    upright: {
      keywords: ["ruptura", "revelação", "mudança súbita", "libertação", "choque"],
      meaning: [
        "A Torre mostra uma construção alta sendo atingida por um raio, com a coroa do topo arrancada e duas pessoas caindo em meio às chamas. É uma das imagens mais dramáticas do tarô: estruturas que pareciam sólidas desabam de uma vez.",
        "Em uma leitura, a carta indica uma mudança repentina, uma revelação ou o colapso de algo construído sobre bases falsas. Pode ser desconfortável, mas costuma limpar o terreno: o que cai é o que já não se sustentava. Depois do choque, existe a chance de reconstruir de forma mais verdadeira.",
      ],
    },
    reversed: {
      keywords: ["crise evitada", "resistência", "mudança interna", "tensão acumulada"],
      meaning: [
        "Invertida, a Torre pode indicar uma crise que está sendo adiada. Você sente que algo precisa mudar, mas tenta segurar a estrutura de pé a qualquer custo, e a tensão se acumula. Também pode mostrar uma ruptura vivida mais por dentro, como uma mudança profunda de crenças, sem grandes eventos externos.",
        "Na leitura, a carta sugere que é melhor desmontar algumas coisas por escolha do que esperar o raio. Pequenas mudanças agora podem evitar um desabamento maior depois.",
      ],
    },
  },
  {
    id: "maior-17-estrela",
    name: "A Estrela",
    arcana: "major",
    number: 17,
    element: "air",
    upright: {
      keywords: ["esperança", "renovação", "inspiração", "serenidade", "fé"],
      meaning: [
        "Depois da Torre, vem a Estrela. Uma mulher nua se ajoelha à beira de um lago, despejando água de dois jarros, um na água e outro na terra. Acima dela brilham uma grande estrela e sete menores. A cena é calma, aberta, sem nada a esconder.",
        "Em uma leitura, a carta traz esperança e a sensação de que o pior passou. Fala de cura, de voltar a acreditar no futuro e de se reconectar com seus sonhos e propósitos. É um bom momento para cuidar de si, se inspirar e confiar que as coisas podem melhorar.",
      ],
    },
    reversed: {
      keywords: ["desânimo", "descrença", "desconexão", "esperança perdida"],
      meaning: [
        "Invertida, a Estrela indica que a esperança está apagada ou difícil de enxergar. Você pode estar desanimado, sem fé em si mesmo ou no futuro, ou sentindo que seus sonhos ficaram distantes. Também pode indicar expectativas tão idealizadas que qualquer realidade decepciona.",
        "Na leitura, a carta lembra que a estrela continua no céu mesmo quando há nuvens. Pequenos gestos de cuidado e de reconexão com o que você ama ajudam a reacender essa luz.",
      ],
    },
  },
  {
    id: "maior-18-lua",
    name: "A Lua",
    arcana: "major",
    number: 18,
    element: "water",
    upright: {
      keywords: ["incerteza", "ilusão", "medo", "intuição", "inconsciente"],
      meaning: [
        "A Lua ilumina um caminho que sai de um lago, de onde rasteja um lagostim, e passa entre duas torres. Um cachorro e um lobo uivam para o céu. A luz é fraca e as formas se confundem: é a paisagem dos sonhos, dos medos e daquilo que ainda não está claro.",
        "Em uma leitura, a carta indica um momento de incerteza, em que as aparências podem enganar e a imaginação pode aumentar os medos. Pede cautela antes de tirar conclusões e atenção à intuição e aos sonhos. Nem tudo é o que parece, e às vezes é preciso atravessar a confusão sem enxergar o fim do caminho.",
      ],
    },
    reversed: {
      keywords: ["clareza chegando", "medos revelados", "confusão interna", "autoengano"],
      meaning: [
        "Invertida, a Lua pode indicar que a névoa começa a se dissipar: segredos vêm à tona, medos perdem força e você passa a entender melhor a situação. Ao mesmo tempo, pode mostrar confusão vivida por dentro, ansiedade difusa ou uma ilusão que você ainda prefere manter.",
        "Na leitura, observe se a carta fala de alívio ou de autoengano. Em ambos os casos, ela convida a nomear seus medos com clareza, porque o que tem nome assusta menos.",
      ],
    },
  },
  {
    id: "maior-19-sol",
    name: "O Sol",
    arcana: "major",
    number: 19,
    upright: {
      keywords: ["alegria", "sucesso", "vitalidade", "clareza", "otimismo"],
      meaning: [
        "O Sol mostra uma criança nua e sorridente montada em um cavalo branco, segurando uma bandeira vermelha, diante de um muro com girassóis. No alto, um sol enorme brilha sobre tudo. É uma das cartas mais luminosas do tarô: tudo está à vista, sem sombras.",
        "Em uma leitura, indica alegria, sucesso e um período de energia e confiança. Pode falar de conquistas, de saúde, de relações felizes ou simplesmente de ver a situação com clareza. A carta convida você a se mostrar como é e a aproveitar o momento com leveza.",
      ],
    },
    reversed: {
      keywords: ["otimismo excessivo", "alegria contida", "atraso", "cansaço"],
      meaning: [
        "Invertido, o Sol continua sendo uma carta positiva, mas com o brilho filtrado. A alegria pode estar presente sem que você consiga senti-la por completo, ou o sucesso pode demorar um pouco mais a chegar. Também pode indicar otimismo exagerado, que ignora detalhes importantes.",
        "Na leitura, a carta sugere buscar o que tira seu brilho: cansaço, comparações, autocrítica. Às vezes basta abrir uma janela para o sol voltar a entrar.",
      ],
    },
  },
  {
    id: "maior-20-julgamento",
    name: "O Julgamento",
    arcana: "major",
    number: 20,
    element: "fire",
    upright: {
      keywords: ["despertar", "chamado", "renascimento", "avaliação", "perdão"],
      meaning: [
        "No Julgamento, um anjo toca uma trombeta no céu e pessoas se erguem de caixões flutuando sobre a água, de braços abertos. A imagem fala de despertar: um chamado que faz você se levantar e enxergar sua vida com novos olhos.",
        "Em uma leitura, a carta indica um momento de balanço e de decisão importante. Pode ser a hora de avaliar o caminho percorrido, perdoar a si e aos outros e responder a um chamado, seja uma vocação, uma mudança de vida ou um novo propósito. É uma carta de renascimento consciente.",
      ],
    },
    reversed: {
      keywords: ["autocrítica", "dúvida", "chamado ignorado", "culpa"],
      meaning: [
        "Invertido, o Julgamento mostra o chamado abafado. Você pode estar ignorando um sinal de que algo precisa mudar, por medo ou por comodidade. Também pode indicar um julgamento duro demais sobre si mesmo, preso a culpas antigas que impedem de seguir em frente.",
        "Na leitura, a carta convida a escutar a trombeta com mais gentileza. Fazer um balanço honesto não significa se condenar, e sim reconhecer o que aprendeu para poder recomeçar.",
      ],
    },
  },
  {
    id: "maior-21-mundo",
    name: "O Mundo",
    arcana: "major",
    number: 21,
    upright: {
      keywords: ["conclusão", "realização", "integração", "plenitude", "viagem"],
      meaning: [
        "O Mundo fecha o ciclo dos Arcanos Maiores. Uma figura dança no centro de uma grande guirlanda oval, segurando dois bastões, enquanto os mesmos quatro seres da Roda da Fortuna aparecem nos cantos. Tudo está integrado: a jornada que começou com o Louco chega a um ponto de inteireza.",
        "Em uma leitura, a carta indica conclusão, realização e a sensação de missão cumprida. Pode marcar o fim bem-sucedido de um projeto, uma fase de vida completa ou viagens e expansão de horizontes. É um bom momento para celebrar e reconhecer o quanto você cresceu, antes de começar um novo ciclo.",
      ],
    },
    reversed: {
      keywords: ["incompletude", "pendências", "atalhos", "dificuldade de encerrar"],
      meaning: [
        "Invertido, o Mundo mostra que falta pouco, mas algo ainda não se fechou. Pode haver pendências, etapas puladas ou a dificuldade de concluir e seguir adiante, seja por perfeccionismo, seja por medo do que vem depois.",
        "Na leitura, a carta pede que você identifique o que ainda está em aberto. Terminar bem uma etapa, mesmo que de forma simples, é o que permite que a próxima comece com leveza.",
      ],
    },
  },
];
