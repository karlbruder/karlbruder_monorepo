# Jogo do Esgriminho (Little Swordsman Game)

**Created**: 2026-12-22
**Last updated**: 2026-12-22

## Goal

Anyone using the Karlbrüder application can discover a short mascot game and return to what they were doing without losing their place.

## Scope and boundaries

This optional Easter egg owns the mascot, its animation, the play area, the countdown and the game score. Only the mascot inside the game dodges the mouse. Tournament Arena controls stay in place and work independently of the game. Playing cannot change tournament settings, matches or results.

## Rules

- **ESG-001:** One backend setting controls availability across the application. When enabled, show the mascot GIF on every application screen. When disabled, hide the mascot and all game controls.
- **ESG-002:** The first 49 activations of the mascot leave the game closed. The 50th opens the game, resets the activation count and offers Start. Opening the game does not start the countdown.
- **ESG-003:** Start gives the player 20 seconds to catch Esgriminho. Each catch adds one point and moves the mascot. Show the current score, remaining time and best score. At zero, stop scoring and offer another game. Playing again resets the score and timer while retaining the best score.
- **ESG-004:** Support mouse, touch and keyboard play. With reduced motion enabled, use a still mascot and suppress the falling mascot animation. Closing the game returns the player to the same screen.

## Acceptance criteria

- **ESG-AC-001:** With the game enabled, the launcher appears on sign-in, tournament and staff screens. With it disabled, all three screens remain usable without any game controls.
- **ESG-AC-002:** Activate the mascot 49 times, then once more. The game opens ready to play with all 20 seconds available. After closing it, one more activation does not reopen it.
- **ESG-AC-003:** Catch the mascot three times and let time expire. Another click leaves the score at three. Play again and verify that the score starts at zero and the best score is at least three.
- **ESG-AC-004:** With reduced motion enabled, open and play the game using the keyboard. Closing it leaves the original screen and its unsaved work intact. No tournament control moves away from the pointer.
