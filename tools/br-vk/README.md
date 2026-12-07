# Voight-Kampff and Baseline

One runner, two modes. Plain HTML, CSS and JS; no build step.

- **Voight-Kampff**: the tester rolls Insight; the subject rolls Manipulation with disadvantage. Only a win identifies the subject; a tie or a loss is inconclusive and the test is repeated. A Nexus-9 checkbox flags that a Baseline is the right test.
- **Baseline**: one Insight roll. A pass resets the track and gives a Replicant a Promotion Point. A failure gives a Humanity Point and moves the track on: warning, Recalibration (all stress healed, maximum Resolve down one), then flagged. *Apply to the character sheet* writes the new failure count and points back to the shared character.
- **Rolling**: the tool rolls with `/tools/br-dice.js` (the tester can push; the subject's roll is passive), or you enter successes from your own dice.
- **Records**: tests are kept in this browser (`br-vk-v1`) and shared with the campaign as `vk-test` entries, linked to the subject, so the Case File can pick them up.

## Data file (optional)

The page holds no book text. For a question list and outcome wording, import a JSON file in format `br-vk-data/1` (`questions`, `outcomes`). `data/sample.json` shows the layout with invented words.
