/**
 * Single copy module for all student-facing messages in the forgiving engine and UI.
 * Wording only: warm, short, kind (ages 11-15), never blaming, <= 2 sentences, <= 1 '!'.
 */

export type MessageMood = 'repaired' | 'warning' | 'blocked' | 'runtime' | 'clean';

const OPENERS: Record<MessageMood, readonly string[]> = {
  repaired: ['Oh!', 'No worries,', 'Nice,', 'Got it:'],
  warning: ['Heads up:', 'Just so you know,', 'Quick note:'],
  blocked: ['Uh oh,', 'Hmm,', 'I hit a snag:'],
  runtime: ['Oh!', 'Hmm,', 'Hold on,'],
  clean: ['All clean!', 'Looking good!', 'Nice work!'],
};

export function hashProgramAndLine(program: string, line: number): number {
  let h = 2166136261 ^ line;
  for (let i = 0; i < program.length; i++) {
    h ^= program.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickOpener(mood: MessageMood, program = '', line = 1): string {
  const list = OPENERS[mood];
  return list[hashProgramAndLine(program, line) % list.length];
}

export const MESSAGES = {
  cleanRun(program = ''): string {
    return pickOpener('clean', program, 1);
  },

  dialog: {
    indentHeading: () => 'We indented this line',
    indentExplanation: (line: number) => `Indented line ${line} to match its block.`,
    replaceWordHeading: (x: string, y: string) => `You typed ${x}. We read it as ${y}.`,
    replaceWordCallExplanation: (x: string, y: string) => `Interpreted ${x}() as ${y}().`,
    replaceWordExplanation: (x: string, y: string) => `Interpreted ${x} as ${y}.`,
    insertTokenHeading: (tok: string) => `We added a missing ${tok}`,
    insertTokenExplanation: (tok: string, line: number) =>
      `Added a missing \`${tok}\` at the end of line ${line}.`,
    deleteInvisibleHeading: () => 'We removed an invisible character',
    deleteInvisibleExplanation: (line: number) =>
      `Removed an extra invisible character on line ${line}.`,
    deleteTokenHeading: (tok: string) => `We removed an extra ${tok}`,
    deleteTokenExplanation: (tok: string, line: number) =>
      `Removed an extra \`${tok}\` on line ${line}.`,
  },

  editSummary: {
    indent: () => 'Indented this line',
    replaceWord: (x: string, y: string) => `Changed \`${x}\` to \`${y}\``,
    insertToken: (tok: string) => (tok ? `Added a missing \`${tok}\`` : 'Added a missing token'),
    deleteToken: (tok: string) => (tok ? `Removed an extra \`${tok}\`` : 'Removed an extra token'),
  },

  blocked: {
    cannotUnderstandLine: (line: number, program = '') => {
      const opener = pickOpener('blocked', program, line);
      return opener === 'I hit a snag:'
        ? `I got stuck on line ${line} and couldn't understand it.`
        : `${opener} I couldn't understand line ${line}.`;
    },
    budgetExhausted: (line: number, program = '') =>
      `${pickOpener('blocked', program, line)} we ran out of time trying to repair line ${line}.`,
    unrepairedLine: (line: number, program = '') =>
      `${pickOpener('blocked', program, line)} line ${line} could not be automatically repaired.`,
    maxRepairs: () =>
      "I couldn't run this yet because it still has syntax issues after 10 automatic repairs.",
    earlierRepairedPrefix: (fixedCount: number) =>
      `I fixed ${fixedCount} earlier ${fixedCount === 1 ? 'thing' : 'things'}, but `,
  },

  runtime: {
    zeroDivision: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} line ${line} divides by zero.`,
    nameError: (name: string, line: number, suggestion: string | null, program = '') => {
      const opener = pickOpener('runtime', program, line);
      const base = `${opener} \`${name}\` hasn't been given a value yet on line ${line}.`;
      return suggestion ? `${base} Did you mean \`${suggestion}\`?` : base;
    },
    unboundLocal: (name: string, line: number, assignLine: number | null, hasGlobal: boolean) => {
      if (assignLine !== null) {
        const base = `Line ${line} uses \`${name}\` before it has a value, because line ${assignLine} gives \`${name}\` a value inside this function.`;
        return hasGlobal
          ? `${base} To use the global one, add \`global ${name}\` at the top.`
          : base;
      }
      return `Line ${line} uses \`${name}\` before it has a value inside this function.`;
    },
    typeErrorLen: (valDesc: string, line: number, program = '') =>
      `${pickOpener('runtime', program, line)} len() counts items in text or a list, but ${valDesc} on line ${line} is a number.`,
    typeErrorStrInt: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} line ${line} mixes text and a number with +, so try str() or an f-string.`,
    valueErrorInt: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} int() on line ${line} can't turn that text into a number.`,
    indexError: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} that position on line ${line} is past the end of the list.`,
    keyError: (key: string | null, line: number, program = '') =>
      `${pickOpener('runtime', program, line)} the dictionary on line ${line} has no key ${key ?? 'like that'}.`,
    attributeError: (
      typeName: string,
      attr: string,
      suggestion: string | null,
      line: number,
      program = ''
    ) => {
      const opener = pickOpener('runtime', program, line);
      const base = `${opener} a ${typeName} doesn't have \`${attr}\` on line ${line}.`;
      return suggestion ? `${base} Did you mean \`${suggestion}\`?` : base;
    },
    moduleNotFound: (mod: string | null, line: number, program = '') =>
      `${pickOpener('runtime', program, line)} I couldn't find the module \`${mod ?? 'requested'}\` on line ${line}.`,
    fileNotFound: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} I couldn't find that file on line ${line}.`,
    recursionError: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} a function on line ${line} kept calling itself too many times.`,
    stopIteration: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} there are no more items left on line ${line}.`,
    overflowError: (line: number, program = '') =>
      `${pickOpener('runtime', program, line)} the number on line ${line} got too big for Python.`,
    fallback: (line: number, errorType: string, program = '') =>
      `${pickOpener('runtime', program, line)} something went wrong on line ${line}: ${errorType}.`,
  },

  footer: {
    runtimeError: (line: number, score: number, episodeTotal: number) =>
      `Runtime error on line ${line}.\nSyntax: ${score}. Exercise total ${episodeTotal} so far.`,
    blocked: (score: number, episodeTotal: number) =>
      `Not run, syntax score ${score}. Exercise total ${episodeTotal} so far.`,
    clean: (score: number, episodeTotal: number) =>
      `Nice! Syntax score ${score}. Exercise total ${episodeTotal} so far.`,
  },
} as const;
