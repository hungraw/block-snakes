// Each stop only uses keys the child has already met.
export const WORLDS = [
  {
    id: 'rug', name: 'The Rug', keys: 'Home row',
    stops: [
      { name: 'f and j', items: ['f', 'j', 'f', 'j', 'f', 'f', 'j', 'j', 'f', 'j'] },
      { name: 'd and k', items: ['d', 'k', 'd', 'k', 'f', 'j', 'd', 'k', 'k', 'd'] },
      { name: 's and l', items: ['s', 'l', 's', 'l', 'd', 'k', 's', 'l', 'f', 'j'] },
      { name: 'a and g h', items: ['a', 'g', 'h', 'a', 'g', 'h', 's', 'l', 'a', 'h'] },
      { name: 'First words', items: ['dad', 'sad', 'had', 'all', 'ask', 'add', 'lad', 'glad', 'fall', 'hall'] },
    ],
    boss: { name: 'Big Stripe', armour: ['f', 'j', 'd', 'k', 's', 'l'], words: ['dad', 'all', 'glad'], dash: ['a', 'g', 'h', 'j'] },
  },
  {
    id: 'blocks', name: 'Block Towers', keys: 'Top row',
    stops: [
      { name: 'e and i', items: ['e', 'i', 'e', 'i', 'f', 'j', 'e', 'i', 'd', 'k'] },
      { name: 'r and u', items: ['r', 'u', 'r', 'u', 'e', 'i', 'r', 'u', 'u', 'r'] },
      { name: 't and y', items: ['t', 'y', 't', 'y', 'r', 'u', 't', 'y', 'e', 'i'] },
      { name: 'w o q p', items: ['w', 'o', 'q', 'p', 'w', 'o', 'p', 'q', 'o', 'w'] },
      { name: 'Top row words', items: ['red', 'see', 'tea', 'sea', 'hug', 'top', 'pet', 'dog', 'toy', 'egg', 'fish', 'kite', 'tree', 'frog'] },
    ],
    boss: { name: 'Tall Tower', armour: ['e', 'r', 't', 'y', 'u', 'i', 'o', 'p'], words: ['tree', 'frog', 'kite'], dash: ['w', 'q', 'p', 'o', 't'] },
  },
  {
    id: 'books', name: 'The Bookshelf', keys: 'Bottom row',
    stops: [
      { name: 'v and n', items: ['v', 'n', 'v', 'n', 'f', 'j', 'v', 'n', 'n', 'v'] },
      { name: 'b and m', items: ['b', 'm', 'b', 'm', 'v', 'n', 'b', 'm', 'm', 'b'] },
      { name: 'c and x', items: ['c', 'x', 'c', 'x', 'b', 'm', 'c', 'x', 'd', 'k'] },
      { name: 'z', items: ['z', 'z', 'x', 'c', 'z', 'v', 'b', 'n', 'm', 'z'] },
      { name: 'Long words', items: ['cat', 'bus', 'van', 'sun', 'box', 'zoo', 'moon', 'ball', 'book', 'milk', 'jump', 'zebra', 'snake', 'happy'] },
    ],
    boss: { name: 'Book Worm', armour: ['z', 'x', 'c', 'v', 'b', 'n', 'm'], words: ['zebra', 'jump', 'happy'], dash: ['c', 'v', 'b', 'n', 'm', 'z'] },
  },
  {
    id: 'toybox', name: 'The Toy Box', keys: 'Space bar',
    stops: [
      { name: 'Two words', items: ['a cat', 'a dog', 'big bus', 'red ball', 'hot sun', 'my toy', 'fun box', 'a bee'] },
      { name: 'Little lines', items: ['i can run', 'the sun is hot', 'a big red bus', 'we can jump', 'my cat is fat', 'go go go'] },
    ],
    boss: { name: 'Box King', armour: ['q', 'z', 'p', 'x', 'm', 'y'], words: ['i can type', 'snakes go home', 'we did it'], dash: ['a', 's', 'd', 'f', 'j', 'k', 'l'] },
  },
];

export const FINGER = { q: 0, a: 0, z: 0, w: 1, s: 1, x: 1, e: 2, d: 2, c: 2, r: 3, f: 3, v: 3, t: 3, g: 3, b: 3, y: 4, h: 4, n: 4, u: 4, j: 4, m: 4, i: 5, k: 5, ',': 5, o: 6, l: 6, '.': 6, p: 7, ';': 7, '/': 7, ' ': 8 };
export const FINGER_NAME = ['left little finger', 'left ring finger', 'left middle finger', 'left pointer finger', 'right pointer finger', 'right middle finger', 'right ring finger', 'right little finger', 'thumb'];

// Spoken forms that a voice reads correctly as letter names.
export const LETTER_SAY = { a: 'ay', b: 'bee', c: 'see', d: 'dee', e: 'ee', f: 'eff', g: 'jee', h: 'aitch', i: 'eye', j: 'jay', k: 'kay', l: 'ell', m: 'em', n: 'en', o: 'oh', p: 'pee', q: 'cue', r: 'ar', s: 'ess', t: 'tee', u: 'you', v: 'vee', w: 'double you', x: 'ex', y: 'why', z: 'zee' };
