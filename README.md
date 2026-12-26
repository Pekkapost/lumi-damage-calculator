# Lumi Damage Calculator

A damage calculator for the game Lumi Masters, with a Lumi database, skill database and type chart.

The whole site is `index.html` plus three picture files. There is nothing to install or build.

- `index.html`: the page, with all its data built in
- `lumis-359-3.webp`, `skill-icons-2.webp`, `element-icons.webp`: pictures the page uses
- `lumis-256/`: one sharper picture per Lumi, loaded only when it is shown large. Rename the folder when its pictures change, so browsers load the new ones
- `lumi-database.json`, `skill-database.json`: the same data as separate files
- `boss-database.json`: the Boss Challenge bosses and the Lumis that raise the score on each
- `ranking-*.js`: the best Lumis and teams of three for each boss, calculated ahead of time. The boss ranking is still a work in progress
- `climbers.js`: the fight calculation behind the Climbers tab, which guesses a team against the enemy Lumis you enter

This is an unofficial fan project. Game art and names belong to their owners.
