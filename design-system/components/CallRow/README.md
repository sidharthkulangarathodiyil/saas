# CallRow

One person in the agent's call sheet: avatar, name, the single most important reason, a channel icon and the score.

- Rows are 64px tall, `radius-md`, no borders; hover `surface-50`, selected `surface-100` with a `magenta-strong` avatar.
- The reason line is one line, `small`, `ink-muted`, truncated with an ellipsis; the full list of reasons lives in the detail panel.
- The channel icon uses the badge colours (call violet, message magenta, mail orange); its tooltip holds the legal wording.
- Scores of 60 and above show in `magenta-strong`; others in `ink`.
- Keyboard: J/K move, Enter opens, C logs a call, S snoozes. Consumers provide initials, name, reason, channel and score.
