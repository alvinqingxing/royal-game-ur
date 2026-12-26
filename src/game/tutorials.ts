import { PlayerId } from './types';

export interface TutorialStep {
  id: string;
  title: string;
  lessonNumber: number;
  subtitle: string;
  instruction: string;
  detail: string;
  pieces: Record<PlayerId, number[]>;
  roll: number;
  showPathFor?: PlayerId;
  requiredAction: 'move' | 'info';
  targetToStep?: number; // Highlighted square the user should move onto
  targetFromStep?: number; // Highlighted source square if specific
  successMessage: string;
  hint: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'path',
    title: 'The Race & Path',
    lessonNumber: 1,
    subtitle: '20 Squares · 14 Steps to Victory',
    instruction: 'Follow the glowing route from your entry lane through the central battle lane and out past your corner rosette.',
    detail:
      'Both players begin with pieces off the board. Your pieces (shell ivory) travel along your private lane of 4 squares, merge into the shared central lane of 8 squares, and exit along your final 2 squares.',
    pieces: {
      light: [2, 0, 0, 0, 0, 0, 0],
      dark: [3, 0, 0, 0, 0, 0, 0],
    },
    roll: 0,
    showPathFor: 'light',
    requiredAction: 'info',
    successMessage: 'Every piece must travel all 14 squares and exit past the final rosette.',
    hint: 'Trace the numbered gold arrows along the light lane.',
  },
  {
    id: 'enter',
    title: 'Entering the Board',
    lessonNumber: 2,
    subtitle: 'Four Pyramidal Dice (0–4)',
    instruction: 'You rolled a 2. Tap a highlighted reserve piece or square 2 to enter your first piece onto the board.',
    detail:
      'Each turn you throw four 4-sided tetrahedral dice with two marked tips. Count the marked tips facing up (0–4). A roll of 2 lets you enter on square 2—or advance any piece already on the board by 2 squares.',
    pieces: {
      light: [0, 0, 0, 0, 0, 0, 0],
      dark: [0, 0, 0, 0, 0, 0, 0],
    },
    roll: 2,
    requiredAction: 'move',
    targetFromStep: 0,
    targetToStep: 2,
    successMessage: 'Your piece entered on square 2! You can never stack two of your own pieces on the same square.',
    hint: 'Tap the glowing destination tile on your entry lane.',
  },
  {
    id: 'rosette-extra',
    title: 'Rosette Extra Turn',
    lessonNumber: 3,
    subtitle: 'Lucky Flower Squares',
    instruction: 'You rolled a 2 and can land on your first rosette (square 4). Tap square 4 to earn an extra roll.',
    detail:
      'Five squares on the board display an eight-petal Mesopotamian rosette. Under the standard Finkel ruleset, landing on any rosette immediately grants you another roll of the dice.',
    pieces: {
      light: [2, 0, 0, 0, 0, 0, 0],
      dark: [1, 0, 0, 0, 0, 0, 0],
    },
    roll: 2,
    requiredAction: 'move',
    targetFromStep: 2,
    targetToStep: 4,
    successMessage: 'Rosette! In standard play, you get to roll again right away.',
    hint: 'Move your piece from square 2 onto the flower rosette at square 4.',
  },
  {
    id: 'capture',
    title: 'Capturing in the War Lane',
    lessonNumber: 4,
    subtitle: 'The Shared Central Row',
    instruction: 'You rolled a 2. Land directly on the dark piece at square 6 to knock it back to the start!',
    detail:
      'Squares 5 through 12 form the shared central lane where both armies collide. Landing on an enemy piece sends it completely off the board, forcing it to re-enter from square 0.',
    pieces: {
      light: [4, 0, 0, 0, 0, 0, 0],
      dark: [6, 3, 0, 0, 0, 0, 0],
    },
    roll: 2,
    requiredAction: 'move',
    targetFromStep: 4,
    targetToStep: 6,
    successMessage: 'Captured! Sending an opponent back from deep in the lane can swing the whole match.',
    hint: 'Select your piece on the rosette (square 4) and tap the occupied square 6.',
  },
  {
    id: 'safety',
    title: 'The Central Safe Haven',
    lessonNumber: 5,
    subtitle: 'Defending Square 8',
    instruction: 'You rolled a 2. Move from square 6 to the central rosette (square 8) to claim the strongest tile on the board.',
    detail:
      'The center rosette sits right in the middle of the battle lane. A piece resting here is completely immune to capture, blocks the opponent from passing onto it, and grants an extra roll in Finkel rules.',
    pieces: {
      light: [6, 15, 0, 0, 0, 0, 0],
      dark: [7, 5, 0, 0, 0, 0, 0],
    },
    roll: 2,
    requiredAction: 'move',
    targetFromStep: 6,
    targetToStep: 8,
    successMessage: 'Secured! Holding the central rosette gives you a safe bridge into the opponent’s half.',
    hint: 'Move from square 6 onto the glowing central flower tile.',
  },
  {
    id: 'bear-off',
    title: 'Bearing Off to Win',
    lessonNumber: 6,
    subtitle: 'Exact Count Exit',
    instruction: 'You rolled a 2—the exact number needed to exit from square 13. Tap the Exit button on the board to score your piece!',
    detail:
      'To score a piece off the board in Finkel rules, you must roll the exact count to step onto square 15 (off the board). From square 14 you need a 1; from square 13 you need a 2. In R. C. Bell’s rules, any roll equal or higher is enough.',
    pieces: {
      light: [13, 15, 15, 15, 15, 15, 15],
      dark: [11, 15, 15, 15, 15, 15, 15],
    },
    roll: 2,
    requiredAction: 'move',
    targetFromStep: 13,
    targetToStep: 15,
    successMessage: 'All seven pieces exited—you’ve mastered the Royal Game of Ur!',
    hint: 'Tap square 13 or the glowing Exit target beside the final rosette.',
  },
];
