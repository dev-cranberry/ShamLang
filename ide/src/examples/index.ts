import forLoopCode from './for_loop.py?raw';
import functionCode from './function.py?raw';
import helloWorldCode from './hello_world.py?raw';
import ifElseCode from './if_else.py?raw';
import inputCode from './input.py?raw';
import listCode from './list.py?raw';
import numberGuessingCode from './number_guessing.py?raw';
import turtleSpiralCode from './turtle_spiral.py?raw';
import turtleSquareCode from './turtle_square.py?raw';
import whileLoopCode from './while_loop.py?raw';

export interface ExampleProgram {
  id: string;
  title: string;
  fileName: string;
  code: string;
}

export const EXAMPLE_PROGRAMS: ExampleProgram[] = [
  { id: 'hello-world', title: 'Hello World', fileName: 'hello_world.py', code: helloWorldCode },
  { id: 'input', title: 'Input', fileName: 'input.py', code: inputCode },
  { id: 'if-else', title: 'If / Else', fileName: 'if_else.py', code: ifElseCode },
  { id: 'for-loop', title: 'For Loop', fileName: 'for_loop.py', code: forLoopCode },
  { id: 'while-loop', title: 'While Loop', fileName: 'while_loop.py', code: whileLoopCode },
  { id: 'function', title: 'Function', fileName: 'function.py', code: functionCode },
  { id: 'list', title: 'List', fileName: 'list.py', code: listCode },
  { id: 'turtle-square', title: 'Turtle Square', fileName: 'turtle_square.py', code: turtleSquareCode },
  { id: 'turtle-spiral', title: 'Turtle Spiral', fileName: 'turtle_spiral.py', code: turtleSpiralCode },
  { id: 'number-guessing', title: 'Number Guessing', fileName: 'number_guessing.py', code: numberGuessingCode },
];
