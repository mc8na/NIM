// Each tuple is [starting rows, one-based row to play, sticks to remove, optional rule].
// The explicit tuples document each level's distinct board and worked example;
// they are not generated from randomness or from the current strategy engine.
const chapters = [
  {
    title: 'First moves', category: 'Last stick wins', rule: 'last-wins',
    lesson: 'Take the last stick; look for a move that balances the rows.',
    levels: [
      [[1], 1, 1], [[2], 1, 2], [[3], 1, 3], [[1, 2], 2, 1], [[1, 3], 2, 2],
      [[2, 3], 2, 1], [[1, 1, 1], 1, 1], [[1, 1, 2], 3, 2], [[1, 2, 2], 1, 1], [[2, 2, 3], 1, 1]
    ]
  },
  {
    title: 'Two-row mirrors', category: 'Mirroring', rule: 'last-wins',
    lesson: 'Make the rows equal, then mirror the other player.',
    levels: [
      [[1, 4], 2, 3], [[1, 5], 2, 4], [[2, 4], 2, 2], [[2, 5], 2, 3], [[3, 5], 2, 2],
      [[4, 6], 2, 2], [[3, 7], 2, 4], [[5, 8], 2, 3], [[6, 9], 2, 3], [[7, 12], 2, 5]
    ]
  },
  {
    title: 'Three-row balance', category: 'Nim-sum', rule: 'last-wins',
    lesson: 'Under last-stick-wins, aim for a nim-sum of zero.',
    levels: [
      [[2, 2, 2], 1, 2], [[2, 2, 5], 3, 5], [[2, 2, 6], 3, 6], [[2, 3, 6], 3, 5], [[3, 4, 4], 1, 3],
      [[4, 4, 4], 1, 4], [[3, 5, 5], 1, 3], [[4, 5, 5], 1, 4], [[5, 5, 5], 1, 5], [[6, 6, 6], 1, 6]
    ]
  },
  {
    title: 'XOR practice', category: 'Nim-sum', rule: 'last-wins',
    lesson: 'Use bitwise XOR to find a move that makes the nim-sum zero.',
    levels: [
      [[1, 2, 4], 3, 1], [[1, 2, 5], 3, 2], [[1, 3, 4], 3, 2], [[2, 3, 4], 3, 3], [[2, 3, 5], 3, 4],
      [[2, 4, 5], 1, 1], [[3, 4, 5], 1, 2], [[3, 4, 6], 1, 1], [[3, 5, 7], 1, 1], [[4, 5, 7], 1, 2]
    ]
  },
  {
    title: 'Misère single sticks', category: 'Misère parity', rule: 'last-loses',
    lesson: 'Leave an odd number of single-stick rows for the opponent.',
    levels: [
      [[1, 1], 1, 1], [[1, 1, 1, 1], 1, 1], [[1, 1, 1, 1, 1, 1], 1, 1], [[1, 1, 1, 1, 1, 1, 1, 1], 1, 1], [[2], 1, 1],
      [[1, 2], 2, 2], [[1, 1, 2], 3, 1], [[1, 1, 1, 2], 4, 2], [[1, 1, 1, 1, 2], 5, 1], [[1, 1, 1, 1, 1, 2], 6, 2]
    ]
  },
  {
    title: 'Four-row transitions', category: 'Misère balance', rule: 'last-loses',
    lesson: 'Watch when a balancing move gives way to a single-stick endgame.',
    levels: [
      [[1, 1, 1, 4], 4, 4], [[1, 1, 2, 7], 4, 5], [[1, 1, 4, 7], 4, 3], [[2, 2, 4, 6], 1, 2], [[3, 4, 4, 4], 2, 1],
      [[2, 2, 6, 7], 4, 1], [[3, 4, 4, 7], 2, 4], [[1, 6, 6, 7], 2, 6], [[5, 5, 5, 6], 4, 1], [[6, 7, 7, 7], 2, 1]
    ]
  },
  {
    title: 'Misère endgames', category: 'Endgames', rule: 'last-loses',
    lesson: 'With one large row, leave an odd number of single-stick rows.',
    levels: [
      [[5], 1, 4], [[1, 5], 2, 5], [[1, 1, 5], 3, 4], [[1, 1, 1, 5], 4, 5], [[1, 1, 1, 1, 5], 5, 4],
      [[1, 1, 1, 1, 1, 5], 6, 5], [[1, 1, 1, 1, 1, 1, 5], 7, 4], [[1, 6], 2, 6], [[1, 1, 6], 3, 5], [[1, 1, 1, 6], 4, 6]
    ]
  },
  {
    title: 'Multiple winning choices', category: 'Move choices', rule: 'last-wins',
    lesson: 'More than one row can offer a move that balances the position.',
    levels: [
      [[1, 3, 3], 1, 1], [[1, 5, 5], 1, 1], [[1, 7, 7], 1, 1], [[2, 3, 3], 1, 2], [[2, 6, 6], 1, 2],
      [[2, 6, 7], 1, 1], [[2, 7, 7], 1, 2], [[3, 3, 3], 1, 3], [[3, 6, 6], 1, 3], [[3, 6, 7], 1, 2]
    ]
  },
  {
    title: 'Narrow escapes', category: 'Defensive choices', rule: 'last-wins',
    lesson: 'There is only one winning move; find it to avoid giving away the advantage.',
    levels: [
      [[1, 1, 1, 2], 4, 1], [[2, 3, 3, 6], 4, 4], [[2, 4, 7, 8], 4, 7], [[7, 7, 7, 8], 4, 1], [[1, 1, 1, 1, 2], 5, 2],
      [[3, 3, 4, 4, 8], 5, 8], [[7, 8, 8, 8, 8], 1, 7], [[1, 1, 1, 1, 1, 2], 6, 1], [[1, 4, 4, 5, 5, 8], 6, 7], [[6, 7, 8, 8, 8, 8], 2, 1]
    ]
  },
  {
    title: 'Mixed finale', category: 'Mixed mastery', rule: 'last-loses',
    lesson: 'Apply the active rule, combining row balance with endgame parity.',
    levels: [
      [[1, 1, 1, 1, 1], 1, 1, 'last-wins'], [[1, 1, 1, 1, 1, 1, 2], 7, 1], [[1, 2, 3, 5], 4, 5, 'last-wins'], [[2, 3, 5], 3, 4], [[1, 3, 6, 7, 8, 8], 2, 3, 'last-wins'],
      [[3, 3, 5, 5, 6, 7, 7], 3, 2], [[1, 2, 4, 8], 4, 1, 'last-wins'], [[2, 3, 5, 7, 7, 9, 9], 3, 4], [[1, 1, 2, 2, 3, 3, 4, 5], 1, 1, 'last-wins'], [[1, 3, 3, 4, 7, 7, 9], 7, 4]
    ]
  }
];

// In each chapter the ordered tuples above are the individual level plan.
// The localized introductions document the preceding board, the change in
// row/stick counts, and the concept being practiced. A chapter transition may
// deliberately simplify the board before introducing a new concept.
const lessons = [
  {
    es: ['Primeras jugadas', 'Último palillo gana', 'Toma el último palillo; busca una jugada que equilibre las filas.'],
    fr: ['Premiers coups', 'Dernière allumette gagnante', 'Prenez la dernière allumette ; cherchez un coup qui équilibre les rangées.']
  },
  {
    es: ['Filas espejo', 'Simetría', 'Iguala las filas y después imita al rival.'],
    fr: ['Rangées miroir', 'Symétrie', 'Égalisez les rangées, puis imitez votre adversaire.']
  },
  {
    es: ['Equilibrio de tres filas', 'Suma Nim', 'Con la regla del último palillo ganador, busca una suma Nim de cero.'],
    fr: ['Équilibre à trois rangées', 'Somme Nim', 'Si la dernière allumette gagne, cherchez une somme Nim nulle.']
  },
  {
    es: ['Práctica de XOR', 'Suma Nim', 'Usa XOR bit a bit para obtener una suma Nim de cero.'],
    fr: ['Exercices XOR', 'Somme Nim', 'Utilisez le XOR bit à bit pour obtenir une somme Nim nulle.']
  },
  {
    es: ['Palillos sueltos en misère', 'Paridad misère', 'Deja al rival un número impar de filas con un solo palillo.'],
    fr: ['Allumettes seules en misère', 'Parité misère', 'Laissez à votre adversaire un nombre impair de rangées à une allumette.']
  },
  {
    es: ['Transiciones de cuatro filas', 'Equilibrio misère', 'Observa cuándo el equilibrio da paso a un final de palillos sueltos.'],
    fr: ['Transitions à quatre rangées', 'Équilibre misère', 'Repérez quand l’équilibre laisse place à une fin avec des allumettes seules.']
  },
  {
    es: ['Finales misère', 'Finales', 'Con una sola fila grande, deja un número impar de filas con un palillo.'],
    fr: ['Fins de partie misère', 'Fins de partie', 'Avec une seule grande rangée, laissez un nombre impair de rangées à une allumette.']
  },
  {
    es: ['Varias jugadas ganadoras', 'Opciones de jugada', 'Más de una fila puede ofrecer una jugada que equilibre la posición.'],
    fr: ['Plusieurs coups gagnants', 'Choix de coups', 'Plusieurs rangées peuvent offrir un coup qui équilibre la position.']
  },
  {
    es: ['Escapes difíciles', 'Opciones defensivas', 'Solo hay una jugada ganadora; encuéntrala para conservar la ventaja.'],
    fr: ['Échappées difficiles', 'Choix défensifs', 'Un seul coup est gagnant ; trouvez-le pour conserver votre avantage.']
  },
  {
    es: ['Final mixto', 'Dominio mixto', 'Aplica la regla activa y combina el equilibrio de filas con la paridad del final.'],
    fr: ['Final varié', 'Maîtrise variée', 'Appliquez la règle active en combinant l’équilibre des rangées et la parité de fin de partie.']
  }
];

const signed = number => number > 0 ? `+${number}` : String(number);

function localizedText(locale, chapter, chapterIndex, index, rows, rule, row, count, remaining) {
  const [chapterTitle, category, lesson] = locale === 'en'
    ? [chapter.title, chapter.category, chapter.lesson] : lessons[chapterIndex][locale];
  const prior = index > 0
    ? chapter.levels[index - 1][0]
    : chapterIndex > 0 ? chapters[chapterIndex - 1].levels[9][0] : null;
  const sum = values => values.reduce((total, n) => total + n, 0);
  const delta = prior ? `${signed(rows.length - prior.length)}, ${signed(sum(rows) - sum(prior))}` : '';
  const oddSingles = rule === 'last-loses' && remaining.every(n => n <= 1);
  const singles = rows.filter(n => n === 1).length;
  const large = rows.length - singles;
  const focus = locale === 'es'
    ? chapterIndex === 1 ? 'igualar las dos filas' :
      chapterIndex === 7 ? 'elegir entre varias jugadas ganadoras' :
      chapterIndex === 8 ? 'encontrar la única jugada ganadora' :
      rule === 'last-loses' && large <= 1 ? `usar la paridad de ${singles} filas con un palillo` :
      `equilibrar ${large} filas grandes y ${singles} filas de un palillo`
    : locale === 'fr'
      ? chapterIndex === 1 ? 'égaliser les deux rangées' :
        chapterIndex === 7 ? 'choisir parmi plusieurs coups gagnants' :
        chapterIndex === 8 ? 'trouver le seul coup gagnant' :
        rule === 'last-loses' && large <= 1 ? `utiliser la parité de ${singles} rangées à une allumette` :
        `équilibrer ${large} grandes rangées et ${singles} rangées à une allumette`
      : chapterIndex === 1 ? 'matching the two rows' :
        chapterIndex === 7 ? 'choosing among multiple winning moves' :
        chapterIndex === 8 ? 'finding the only winning move' :
        rule === 'last-loses' && large <= 1 ? `using the parity of ${singles} single-stick rows` :
        `balancing ${large} large rows and ${singles} single-stick rows`;
  if (locale === 'es') return {
    title: `${chapterTitle} ${index + 1}`, category,
    objective: 'Gana al CPU difícil.',
    hintIntro: `${lesson} ${prior ? `Respecto al nivel anterior (${prior.join(', ')}), el tablero ${rows.join(', ')} cambia filas y palillos en ${delta}; el cambio permite practicar ${focus}.` : 'Empieza con un palillo para aprender quién toma el último.'}`,
    hintDetail: `Retira ${count} de la fila ${row}; quedan ${remaining.join(', ')}: ${oddSingles ? 'un número impar de filas con un palillo' : 'una suma Nim de cero'}.`
  };
  if (locale === 'fr') return {
    title: `${chapterTitle} ${index + 1}`, category,
    objective: 'Gagnez contre le CPU difficile.',
    hintIntro: `${lesson} ${prior ? `Par rapport au niveau précédent (${prior.join(', ')}), le plateau ${rows.join(', ')} change les nombres de rangées et d’allumettes de ${delta} ; ce changement permet de ${focus}.` : 'Commencez avec une allumette pour apprendre qui prend la dernière.'}`,
    hintDetail: `Retirez ${count} de la rangée ${row} ; il reste ${remaining.join(', ')} : ${oddSingles ? 'un nombre impair de rangées à une allumette' : 'une somme Nim nulle'}.`
  };
  return {
    title: `${chapterTitle} ${index + 1}`, category,
    objective: 'Win against the hard CPU.',
    hintIntro: `${lesson} ${prior ? `Compared with the previous level (${prior.join(', ')}), the board ${rows.join(', ')} changes rows and sticks by ${delta}; this change practices ${focus}.` : 'Start with one stick to learn who takes the last one.'}`,
    hintDetail: `Remove ${count} from row ${row}, leaving ${remaining.join(', ')}: ${oddSingles ? 'an odd number of single-stick rows' : 'a nim-sum of zero'}.`
  };
}

// Increment when a published level's canonical board, rule, or meaning changes.
export const PUZZLE_CATALOG_VERSION = 1;

export const PUZZLES = Object.freeze(chapters.flatMap((chapter, chapterIndex) =>
  chapter.levels.map(([board, row, count, ruleOverride], index) => {
    const level = chapterIndex * 10 + index + 1;
    const rows = Object.freeze([...board]);
    const rule = ruleOverride ?? chapter.rule;
    const remaining = [...rows];
    remaining[row - 1] -= count;
    const translations = Object.freeze(Object.fromEntries(['en', 'es', 'fr'].map(locale =>
      [locale, Object.freeze(localizedText(locale, chapter, chapterIndex, index, rows, rule, row, count, remaining))]
    )));
    return Object.freeze({
      id: `puzzle-${level}`, level, ...translations.en, rows, rule,
      initialTurn: 'player1', difficulty: 'hard', translations
    });
  })
));

export function puzzleByLevel(level) {
  return Number.isInteger(level) && level >= 1 && level <= PUZZLES.length
    ? PUZZLES[level - 1] : null;
}
