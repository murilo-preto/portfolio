import type { Layout } from "./types";

// Layouts are data: 3+1, 3+1+1 or the Celtic Cross are a new entry here, with
// `row`/`col` placing each position on the table's grid.

export const LAYOUTS: readonly Layout[] = [
  {
    id: "uma-carta",
    name: "1 carta",
    description: "Uma carta central para a pergunta.",
    positions: [
      {
        name: "Mensagem",
        role: "o tema ou conselho central",
        hint: "Leia a carta como a resposta mais direta à pergunta: o que ela pede que você veja ou faça agora?",
        row: 1,
        col: 1,
      },
    ],
  },
  {
    id: "tempo",
    name: "Passado · Presente · Futuro",
    description: "Como a situação chegou aqui e para onde tende a ir.",
    positions: [
      {
        name: "Passado",
        role: "o que trouxe você até aqui",
        hint: "Procure uma causa ou um padrão antigo que ainda ecoa. Não é só o que aconteceu, mas o que ficou.",
        row: 1,
        col: 1,
      },
      {
        name: "Presente",
        role: "o que está em jogo agora",
        hint: "É o centro da leitura. Pergunte-se onde essa energia aparece hoje, no concreto.",
        row: 1,
        col: 2,
      },
      {
        name: "Futuro",
        role: "para onde as coisas tendem",
        hint: "Uma tendência, não uma sentença. Se o caminho continuar como está, é isso que ele favorece.",
        row: 1,
        col: 3,
      },
    ],
  },
  {
    id: "situacao",
    name: "Situação · Obstáculo · Conselho",
    description: "O quadro, o que atrapalha e o que fazer.",
    positions: [
      {
        name: "Situação",
        role: "o quadro como ele é",
        hint: "Descreva a situação com as palavras da carta, sem julgar ainda se é boa ou ruim.",
        row: 1,
        col: 1,
      },
      {
        name: "Obstáculo",
        role: "o que atrapalha",
        hint: "Mesmo uma carta luminosa pode ser obstáculo: excesso dela, ou apego a ela, pode ser o problema.",
        row: 1,
        col: 2,
      },
      {
        name: "Conselho",
        role: "a atitude que a leitura sugere",
        hint: "Leia como um verbo: o que a carta convida você a fazer diante das outras duas?",
        row: 1,
        col: 3,
      },
    ],
  },
  {
    id: "escolha",
    name: "Caminho A · Fator decisivo · Caminho B",
    description: "Duas opções e o que pesa entre elas.",
    positions: [
      {
        name: "Caminho A",
        role: "como tende a ser a primeira opção",
        hint: "Imagine-se já nesse caminho. A carta descreve o clima dele, não se ele é certo ou errado.",
        row: 1,
        col: 1,
      },
      {
        name: "Fator decisivo",
        role: "o que deve pesar na escolha",
        hint: "É o critério, não a resposta. Compare os dois caminhos à luz desta carta.",
        row: 1,
        col: 2,
      },
      {
        name: "Caminho B",
        role: "como tende a ser a segunda opção",
        hint: "Leia em paralelo com o Caminho A: o contraste entre as duas cartas diz mais que cada uma sozinha.",
        row: 1,
        col: 3,
      },
    ],
  },
];

export const DEFAULT_THREE_CARD_LAYOUT = "tempo";

export function getLayout(id: string): Layout | undefined {
  return LAYOUTS.find((layout) => layout.id === id);
}
