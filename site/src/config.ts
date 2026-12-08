export const BRAND_NAME = 'Arche';

export interface NavLink {
  readonly label: string;
  readonly href: string;
}

export interface HowItWorksStep {
  readonly number: string;
  readonly title: string;
  readonly description: string;
}

export interface ComparisonRow {
  readonly competitor: string;
  readonly arche: string;
}

export interface LevelItem {
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly variant: 'outline' | 'filled';
  readonly widthPercent: number;
}

export interface FaqItem {
  readonly question: string;
  readonly answer: string;
}

export const NAV_LINKS: readonly NavLink[] = [
  { label: 'For Teachers', href: '#for-teachers' },
  { label: 'For Students', href: '#for-students' },
  { label: `What is ${BRAND_NAME}?`, href: '#what-is-arche' },
  { label: 'Contact Us', href: '#contact-us' },
];

export const HEADER_CTA_LABEL = 'Try it';
export const HERO_DEMO_LABEL = 'Live Demo Editor';
export const HERO_TAGLINE =
  'Write your code, see exactly what was forgiven, level up to real syntax.';
export const PRIMARY_CTA_LABEL = 'Try it.';
export const SECONDARY_CTA_LABEL = 'How it works.';

export const HOW_IT_WORKS_HEADING = 'How it works.';
export const HOW_IT_WORKS_STEPS: readonly HowItWorksStep[] = [
  {
    number: '01',
    title: 'Write your code.',
    description: 'Missing a semicolon? Forgot the boilerplate? Run it anyway.',
  },
  {
    number: '02',
    title: 'See what was forgiven.',
    description: 'Every fix is shown with the line number, what the language expects, and why.',
  },
  {
    number: '03',
    title: 'Level up.',
    description: `As you improve, ${BRAND_NAME} gets stricter, until you're writing real syntax on your own.`,
  },
];

export const C_BROKEN_SNIPPET = `#includ <stdio.h>

int binary_search(const int arr[] int size, int target)
    int left = 0
    int right = size - 1;

    while (left <= right) {
        int mid = left + (right - left) / 2;

        if (arr[mid] == target) {
            return mid; // Target found
        } else if (arr[mid] < target) {
            left = mid + 1; // Search right half
        } else {
            right = mid - 1; // Search left half
        }
    }

    return -1; // Target not found
}

int main() {
    int numbers[] = {3, 8, 15, 23, 42, 56, 72, 91};
    int size = sizeof(numbers) / sizeof(numbers[0]);
    int target = 42;

    int index = binary_search(numbers, size, target);

    if (index != -1) {
        printf("Found %d at index %d\\n", target, index);
    } else {
        printf("%d not found in the array\\n", target);
    }

    return 0;
}`;

export const C_DIAGNOSTICS_SNIPPET: readonly string[] = [
  "Line 1 (#includ <stdio.h>): The preprocessor directive is misspelled. It needs the missing 'e' (#include).",
  'Line 3 (const int arr[] int size): A comma is missing to separate the first two parameters (const int arr[], int size).',
  'Line 3 (End of line): The opening curly brace { that starts the binary_search function body was removed.',
  'Line 4 (int left = 0): A semicolon ; is missing at the end of the variable declaration (int left = 0;).',
];

export const C_FIXED_SNIPPET = `#include <stdio.h>

int binary_search(const int arr[], int size, int target) {
    int left = 0;
    int right = size - 1;

    while (left <= right) {
        int mid = left + (right - left) / 2;

        if (arr[mid] == target) {
            return mid; // Target found
        } else if (arr[mid] < target) {
            left = mid + 1; // Search right half
        } else {
            right = mid - 1; // Search left half
        }
    }

    return -1; // Target not found
}

int main() {
    int numbers[] = {3, 8, 15, 23, 42, 56, 72, 91};
    int size = sizeof(numbers) / sizeof(numbers[0]);
    int target = 42;

    int index = binary_search(numbers, size, target);

    if (index != -1) {
        printf("Found %d at index %d\\n", target, index);
    } else {
        printf("%d not found in the array\\n", target);
    }

    return 0;
}`;

export const DIFFERENCE_HEADING = 'The Difference.';
export const DIFFERENCE_COMPETITOR_HEADER = 'AI Code Fixers';
export const DIFFERENCE_ROWS: readonly ComparisonRow[] = [
  {
    competitor: 'Rewrite your code',
    arche: 'Runs your code as you wrote it',
  },
  {
    competitor: 'Hide your mistakes',
    arche: 'Shows every mistake it forgave',
  },
  {
    competitor: 'Hand you a working answer',
    arche: 'Scores your syntax so you can improve',
  },
  {
    competitor: 'You copy it and move on',
    arche: 'The ideas stay yours',
  },
];
export const MANIFESTO_TAGLINE = 'Your logic. Your code. Your progress.';

export const LEVELS_HEADING = 'Levels.';
export const LEVELS_SUBTITLE = 'Three levels, one goal: real syntax';
export const LEVELS_LIST: readonly LevelItem[] = [
  {
    number: '01',
    title: 'Explore.',
    description: 'Small mistakes are forgiven and explained. Just start building.',
    variant: 'outline',
    widthPercent: 66,
  },
  {
    number: '02',
    title: 'Practice.',
    description: 'Less is forgiven. You spot and fix your own mistakes.',
    variant: 'outline',
    widthPercent: 78,
  },
  {
    number: '03',
    title: 'Real code.',
    description: 'No syntax help. The same rules as a real compiler, and your exam.',
    variant: 'filled',
    widthPercent: 100,
  },
];

export const TEACHERS_HEADING = 'For teachers.';
export const TEACHERS_SUBTITLE = 'You decide how much help your students get';
export const TEACHERS_BULLETS: readonly string[] = [
  'Turn AI explanations on or off.',
  'See which mistakes your class makes most.',
  "Track each student's progress toward real syntax.",
];
export const TEACHERS_CTA_LABEL = 'Request a Trial';

export const EXAMS_HEADING = 'Built for exams.';
export const EXAMS_SUBTITLE = 'Exams are handwritten. Practice should get you ready.';
export const EXAMS_BODY = `In an exam, no editor catches a missing semicolon. ${BRAND_NAME} starts gentle and ends strict, so by exam day, correct syntax is a habit, not a headache`;

export const PYTHON_BACKGROUND_SNIPPET = `from pathlib import Path
import shutil

# Map destination folder names to file extensions
CATEGORIES = {
    "Images": {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"},
    "Documents": {".pdf", ".docx", ".doc", ".txt", ".xlsx", ".csv", ".pptx"},
    "Audio": {".mp3", ".wav", ".aac", ".flac"},
    "Videos": {".mp4", ".mkv", ".mov", ".avi"},
    "Archives": {".zip", ".tar", ".gz", ".rar", ".7z"},
}


def get_category(extension: str) -> str:
    """Return the matching category name for a file extension, or 'Other'."""
    ext = extension.lower()
    for category, extensions in CATEGORIES.items():
        if ext in extensions:
            return category
    return "Other"`;

export const TRUST_HEADING = 'Trust & Privacy.';
export const TRUST_SUBTITLE = 'Built to be safe for students';
export const TRUST_BULLETS: readonly string[] = [
  "We don't sell student data.",
  'We collect only what we need to show progress.',
  'Your code runs in your browser.',
  'No AI writes your solutions.',
];

export const FAQ_HEADING = 'FAQ';
export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: 'Is this a new language?',
    answer:
      'No. You write in a real programming language (like C, Java, or Python). Only a small, defined set of beginner syntax mistakes is tolerated, and you always see what the real language expects.',
  },
  {
    question: "Won't forgiving mistakes make students lazy?",
    answer:
      'No. Every forgiven mistake is shown clearly with its line number and deducts syntax marks. As you progress, strictness increases step by step until you write 100% real syntax on your own.',
  },
  {
    question: 'Does it use AI?',
    answer:
      'AI never writes, completes, or restructures student code. Parsing, tolerance rules, translation, and scoring are deterministic code; teachers can keep AI explanations turned off or allow cached explanations as a fallback.',
  },
];

export const FOOTER_TEXT = 'FOOTER TBD';
