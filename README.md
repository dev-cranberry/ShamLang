# ⌘ ShamLang

## Write code like a beginner. Think like a programmer.

**A forgiving coding environment that teaches you real programming languages without letting syntax get in the way of  your ideas.**



## ⌘ What is ShamLang?

Learning to code is not supposed to be a battle against punctuation.

Think of having an amazing idea for a program, knowing precisely how it would work logically but being unable to implement your idea because of a forgotten semicolon, wrong bracket or missing boilerplate.

This is where ShamLang comes in.

**ShamLang is a beginner-friendly coding environment that allows learners to write more forgiving versions of real programming languages.**

Rather than forcing beginners to memorize all syntactical rules prior to trying their hands at programming logic, ShamLang makes certain accommodations based on a specified set of syntax errors.

It then translates the learner’s code into valid native code, describes all the accommodations made, and assesses the degree of correctness of the code.

The objective?

To slowly move students from using forgiving syntax to writing perfect native code on their own.

Because the ultimate goal isn't to make programming permanently easier.

#### It's to make learning programming easier.


## ⌘ The Philosophy

#### Logic should come before punctuation.

Programing inherently involves problem-solving, abstraction, logic, and creativity.

The syntax is the language that is used to express those ideas to a computer. It is important, but it should not unnecessarily hinder the learning of programming fundamentals.

ShamLang is built around a simple distinction:

- **Logic:** What does the programmer want the program to do?
- **Syntax:** How should this desire be written in the programming language?

Both are important. Nonetheless, novices do not need to learn these two things at once.

ShamLang lowers the initial barrier of syntax while retaining the underlying programming language, along with its notions and syntax rules.

It does not substitute programming languages for a toy language.

It makes a gradual transition to understanding them.

## ⌘ The Problem We're Trying to Solve

Beginners frequently encounter several obstacles when transitioning into text-based programming:

- Wasting more time on fixing punctuation issues rather than understanding their program.
- Being demotivated due to compiler errors which have nothing to do with the logic of their program.
- Having difficulty in switching from a block-based programming environment to normal programming languages.
- Depending upon AI generated solutions and not building their problem solving skills.
- Facing difficulties in shifting from an assisted programming environment to manual examination in native syntax.

ShamLang tries to tackle one specific aspect of this problem: **unnecessary syntactic friction at the early stages of learning.**

It does not claim to solve conceptual difficulties such as understanding loops, pointers, scope, recursion or debugging.

Those still require actual learning and practice.



## ⌘ A Practical Example

Consider a beginner learning C.

### Traditional C

```c
#include <stdio.h>

int main() {
    printf("Hello, World!");
    return 0;
}
```

### ShamLang — Forgiving Mode

```c
#include <stdio.h>

int main() {
    print("Hello, World!")
    return 0;
}
```
Both convey the same general intention.

In a supported forgiving mode, ShamLang can accommodate:

- The missing semicolon.
- The `print()` alias for `printf()`.

It then generates valid native C code for execution.

### What does the learner see?

```text
PROGRAM EXECUTED SUCCESSFULLY!

Output:
Hello, World!

Syntax Feedback:

[!] Missing semicolon          -2 marks
[!] Non-native print() alias   -2 marks

Syntax Score: 96/100

You still have some native C syntax
to practise.
```

#### *Illustrative example. Actual rules, scoring weights and deductions will be configurable and validated.*


## ⌘ Progressive Strictness System

ShamLang is not designed to keep the learners in an easygoing phase all the time.

Rather, it begins to impose more demanding criteria on them.

### Level 1 — Full Forgiveness 🟢

**Explore. Experiment. Understand.**

- Most syntax deviation accommodations are supported.
- Boilerplate generation optional.
- Gentle explanations.
- All accommodations shown.
- Learners can concentrate on programming basics.
- 
### Level 2 — Guided Learning 🟡

**Start writing like a native programmer.**

- There are fewer exceptions in syntax.
- There are more warnings and explanations.
- Repeated errors are identified.
- Learners are motivated to fix their syntax themselves.

### Level 3 — Strict Mode 🔴

**No more training wheels.**

- Syntax of native language is necessary.
- Compiler errors are standard.
- No forgiving transformations.
- Exercises become similar to conventional programming tests.

The progression can also use smaller intermediate steps, graddually disabling individual families of tolerance rules.

The progression may involve the use of smaller steps to disable individual family sets of tolerance rules.



## ⌘ Core Features

The following describes the intended product direction. Features are being developed and validated in stages.

| Feature | Description |
|---|---|
| Forgiving Editor | Write supported simplified syntax for real languages. |
| Tolerant Parser | Identify and interpret supported syntax deviations. |
| Translation Engine | Generate equivalent valid native code. |
| Transparent Diff | Display every accommodation made. |
| Syntax Scoring | Deduct marks for deviations from native syntax. |
| Independent Evaluation | Evaluate original code separately from translated code. |
| Progressive Strictness | Move from forgiving to native syntax. |
| Code Execution | Run translated programs in a restricted environment. |
| Explanations | Understand what was written and what the language expects. |
| Code Export | Export the equivalent valid native code. |

### Teacher Controls

For institutional purposes, ShamLang would offer the following features:

- Strictness settings for classes.
- Restrictions on the use of language and constructs.
- Teacher-directed AI support.
- Monitoring of students' progress.
- Syntax error reporting.
- Exercise management.

### Self-Learning

ShamLang also seeks to assist independent learners via:

- Strictness controlled by self.
- Independent exercises.
- Personal progress monitoring.
- Suggestions for moving towards stricter syntax.
- Self-service onboarding.


## ⌘ The AI Philosophy

This is one key point.

**ShamLang is not an AI code assistant.**

The AI should never replace the thinking process of the learner.

Its purpose is simply to explain programming concepts, syntax errors, and unfamiliar language constructs.

AI would NOT do the following:

- Provide complete solutions.
- Finish incomplete programs.
- Modify code written by the learner.
- Substitute learner’s logic.
- Quietly correct errors.
- Make a programming problem-solving exercise into a cut-and-paste activity.

The parser, rule engine, translator, and scorer would behave deterministically via regular code.

The AI system would be used as an alternative explanation generator where necessary templates fail to provide good coverage.

#### The learner would always remain the author of their program.


## ⌘ The Tolerance System

The tolerance engine is arguably the most important component of ShamLang.

Each supported deviation must have a documented rule specifying its behaviour.

There are three possible outcomes.

**1. Accept**

Only one interpretation is possible.

The program gets translated and executed with a visible diff and syntax deduction.

**2. Accept with Warning**

Though the intended meaning is probably clear, it is important that the learner be informed of a possible problem.

The program will run with a clear warning.

**3. Refuse**

There are multiple interpretations that could fit, or accommodating this input could affect the functionality of the program.

Execution is denied, and an explanation is given to the user.

The core question is:

*Does the correction affect how the program operates?*

And if it does, the system should not silently accommodate this input.

Guidelines will be specified, versioned, and validated against actual beginner errors.



## ⌘ Who Is ShamLang For?

Everyone learning to build, not just code.


## ⌘ Privacy and Student Safety

ShamLang is meant to adhere to the following practices:

- Gathering only the data necessary for providing educational functionality.
- Not including any advertising or data-selling practices.
- Providing appropriate access control measures.
- Ensuring the security of both the stored data and communications.
- Setting proper data retention/deletion policies.
- Ensuring proper consent procedures for minors.



## ⌘ What ShamLang Is NOT

Let's clear up a few things.

- It is NOT a new programming language.
- It is NOT a substitute for C, Java, Python or any other native programming language.
- It is NOT an automatic code generator for artificial intelligence.
- It is NOT an industrial-grade IDE.
- It is NOT meant to hide syntax errors forever.
- It is NOT meant to render the understanding of programming fundamentals unnecessary.

It is a training system that will help novices learn to program effectively.


## ⌘ One Last Thing

Programming is all about training machines to interpret our commands.

But before that happens, there needs to be a way for us humans to understand programming first.

A forgotten semicolon should not take away from a great idea.

An incorrectly placed bracket should not stop a curious mind.

And a machine should not have to program for the learner.

#### ShamLang exists to make that possible.



<p align="center">

# ⌘ ShamLang

**Learn the language. Master the logic. Lose the training wheels.**

</p>


