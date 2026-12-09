/* Known accessibility violations that tests/a11y.spec.mjs accepts for now, so CI stays green while nothing new slips in.
   Each entry: the axe rule id, where it applies ('*' for every scan, 'screen:<name>' or 'game:<id>') and why it is
   still here. Fixing one? Remove its entry in the same pull request; the spec notes entries that no longer fire.
   Most game entries are written up as starter tasks in docs/good-first-issues.md. */
export const allowlist = [
  // Shell, every screen
  { rule: 'meta-viewport', where: '*', reason: 'maximum-scale=1 and user-scalable=no in index.html are deliberate: pinch and double-tap zoom get in the way of drag and rapid-tap games. iOS Safari ignores them anyway. Revisit together with a text size setting.' },

  // Games: role or label problems on custom boards
  { rule: 'aria-required-children', where: 'game:kakuro', reason: 'role="grid" without role="row" between the grid and its cells.' },
  { rule: 'aria-required-parent', where: 'game:kakuro', reason: 'Same as above: the gridcells have no row parent.' },
  { rule: 'aria-required-children', where: 'game:minesweeper', reason: 'role="grid" whose children are plain buttons, without rows and gridcells.' },
  { rule: 'aria-prohibited-attr', where: 'game:link-up', reason: 'aria-label on the board <div> without a role.' },
  { rule: 'svg-img-alt', where: 'game:link-up', reason: 'The board <svg role="img"> has no name.' },
  { rule: 'aria-prohibited-attr', where: 'game:codebreaker', reason: 'aria-label on the hidden code <div> without a role.' },
  { rule: 'button-name', where: 'game:codebreaker', reason: 'The peg buttons have no accessible name (colour and position).' },
  { rule: 'aria-prohibited-attr', where: 'game:merge-tiles', reason: 'aria-label on the board <div> without a role.' },
  { rule: 'aria-prohibited-attr', where: 'game:little-bot', reason: 'aria-label on the canvas stage <div> without a role.' },
  { rule: 'aria-prohibited-attr', where: 'game:solitaire', reason: 'aria-label on every card and slot <div> without a role; cards need a role (button) and keyboard play.' },
  { rule: 'label-content-name-mismatch', where: 'game:alchemy', reason: 'Slot buttons say "Pick 1st" but are named "First element slot".' },
  { rule: 'label-content-name-mismatch', where: 'game:chess-puzzles', reason: 'Board squares show the piece glyph but are named "a8, black queen".' },
  { rule: 'label-content-name-mismatch', where: 'game:dice-five', reason: 'Score rows show "sum" but are named "<category>: open".' },

  // Games: colour contrast in the light theme
  { rule: 'color-contrast', where: 'game:murderdoku', reason: 'The 0/8 counter in the heading uses opacity .45.' },
  { rule: 'color-contrast', where: 'game:alchemy', reason: 'The "Pick 1st" placeholder text is too light (3.7:1).' },
  { rule: 'color-contrast', where: 'game:word-spies', reason: '"Team Red" in --p-red on paper is 4.3:1; only when red starts.' },
  { rule: 'color-contrast', where: 'game:who-am-i', reason: 'The green and red "Tilt" hints on their tinted background are 3.4:1.' },
  { rule: 'color-contrast', where: 'game:sequence', reason: '"tap here" on the red pad is 3.6:1.' },
  { rule: 'color-contrast', where: 'game:reaction-duel', reason: 'White on the player colours is just under 4.5:1.' },
  { rule: 'color-contrast', where: 'game:solitaire', reason: 'Red card ranks are 3.8:1 on the card face.' },
  { rule: 'color-contrast', where: 'game:werewolves', reason: 'The green "Balanced" message is 3.95:1.' },
];
