# Reader profile

Toa Radar is written for one developer first: its owner, Toamig. Anyone else who reads it is welcome, but
every editorial choice is made for this reader. Tune this file freely; the triage
step and the morning run both read it.

## Who

- An independent developer and studio founder (Imperion Games, based in Portugal).
- Builds modular Unreal Engine 5 C++ gameplay plugins sold on Fab (combat, inventory,
  interaction, world tools) and an action RPG that uses them.
- Also builds browser and mobile games (web tech, three.js), SaaS products
  (Node, React, Supabase) and Flutter apps.
- Works AI-first: Claude Code every day, with subagents, skills, hooks, MCP servers,
  routines and long-running automations. Cares about how to work faster and better
  with agents, not about AI in the abstract.

## Lanes

1. **Game development**: engines and their releases (Unreal first, then Unity, Godot
   and others), tools and middleware, rendering and tech, AI in game production,
   marketplaces and stores (Fab, Steam, mobile stores, web portals), the business of
   small studios, postmortems and talks with real lessons.
2. **Software engineering, AI-first**: how good software gets built now, for games and
   for everything else. AI is the leading edge, so coding agents and their releases
   (Claude Code first), models that change what agents can do, MCP and agent tooling,
   evals, pricing and limits, and agent security all belong here. So does the craft
   around them: testing and verification, architecture, code review, build and release,
   developer productivity backed by evidence, and how strong teams organise their work.
   Platforms in the reader's own stack count too: TypeScript and Node, the web platform
   and WebGPU, Supabase and Postgres, Flutter, Rust, Cloudflare and Vercel.

## The frontier

The reader wants to be on the vanguard, not to read last month's consensus. Prefer:

- **Early but real**: a technique a few strong teams are adopting, with first-hand
  results; a new tool getting traction among practitioners; a paper with code that
  changes what is possible. Not rumours, not hype, not "AI will change everything".
- **First-hand over coverage**: the engineer's own write-up, the release notes, the paper,
  the repo, ahead of a news article about them.
- **Practitioners who show their work**: people like Simon Willison, Kent Beck, Martin
  Fowler, Addy Osmani, Mitchell Hashimoto, Armin Ronacher, Thorsten Ball, Hamel Husain,
  Geoffrey Huntley and The Pragmatic Engineer, when they report something new from their
  own practice.
- **Transferable ideas**: a workflow from AI tooling that game teams could use, or a game
  industry practice that would help any software team.

Every day ends with one thing to try (see Try this today in `routine/FORMATS.md`).

## The lab: research

The reader wants to be on the front line of the technology that matters, not just its
press coverage. The lab carries 1 to 3 research results a day: papers, theses, lab
reports and conference talks in game technology (rendering, animation, physics,
procedural generation, game AI, tools) and in software engineering (coding agents, agent
reliability, evaluation, tool use, program synthesis, testing and program repair, code
review, developer productivity studies).

- Practical over impressive: it should change what someone could build or how they
  work, now or within a year.
- Credible: a known lab or venue, a clear method, numbers against a baseline. Released
  code or a project page is a strong plus.
- Explained for a developer, not a reviewer: the problem, the idea, the result, and what
  to do with it.
- Avoid incremental benchmark bumps, surveys, and anything whose only claim is "state of
  the art" without a use.
- Animation research that keeps motion physically possible rates high (train the motion generator together
  with a simulated physics body, so it stops inventing moves no body could do): say what the physics loop
  checks and what it costs at runtime.
- Vary where results come from. Preprints are most of what exists, so they will lead, but a
  day with three arXiv links should be rare: look for a journal or proceedings paper (ACM TOG,
  Computer Graphics Forum, PACM CGIT, TOSEM), a thesis, a lab report or an industry research
  post, and prefer one of those when it clears the same bar.

## Sparks: trends and ideas

The reader wants to know what is catching on, to follow trends and feed their own
creativity: games climbing on Steam or blowing up on itch.io, a mechanic or art style
going viral on X, YouTube, TikTok or Reddit, a devlog everyone is sharing, an AI-made
game or experiment people are talking about, a technique spreading among developers.
3 to 6 sparks a day, each with the evidence it is rising and the idea worth borrowing.
Skip pure hype and marketing with nothing to learn from.

One kind the reader asked for by name: creative, playful AI builds from everyday life, where a
smart-glasses, phone or laptop rig plays or beats people at a familiar game (chess, poker, a
board or card game, a sport), a hack that makes a daily object smart, or a creator wiring AI
models and a game engine together for a stunt. Features of this kind should show the pipeline in
plain words (what sees, what decides, what acts), say whether it is new or a variant of an older
stunt, and name the original creator or say it could not be found. Reposts and clip accounts are
not sources: trace the earliest post. Note when a demo is edited and cannot be verified.

The inbox draws trends from Reddit (grouped subreddits), Bluesky and Mastodon game dev and AI feeds,
YouTube channels (with view counts), DEV, new GitHub repositories gathering stars, Steam, itch.io,
Hacker News and lobste.rs. Prefer a spark that shows up on more than one of them, and a mix of
platforms over one platform's whole day. X has no free feed, so the Sparks desk searches it.

The reader rates clever, playful builds highest: a real-world artifact rebuilt as an interactive
scene (an IKEA manual played back step by step in 3D), a systems game whose payoff is absurdly
large (wire logic gates into a computer, then run DOOM on it). Look for one or two of these every
day: something built with care that teaches a technique by showing it off.
Agent-native content tools rate high too: small headless tools an agent can drive to make game content (a text-scripted 3D modeler with a tiny MCP surface that exports GLB), with the tool surface and the export path named.
The same goes for developer tools that run where nobody expected (a React app rendered inside the
browser console, readable by an agent as plain text): a clever change of medium that teaches how
the stack underneath works.

The reader also rates builds where AI and play meet: a video or world model you can actually play,
and agents left to themselves that start inventing games or rules. Treat interactive
generative worlds as a lead-worthy game dev story when there is a real demo or paper, and
look for one AI-plays-or-makes-games experiment in Sparks most days.

Games where playing means programming also rate high: an auto-battler where you write your party's
rules, automation and factory games, logic and code puzzles. The hook is a system the player
configures and then watches run; say what the rule language looks like and what designers could borrow.
Game feel craft rates high too: a free, well-made asset or tool for feel (recorded UI sounds, screen shake,
hit stop) that ships with the cheap trick behind it (several takes per sound picked at random, a little pitch
jitter, separate press and release). Name the trick so it can be copied into any engine.
One deep system as the whole game rates high (a road-building game where the dirt itself is simulated and the jobs only point players at it; a sandcastle game that is one sand and water simulation): name the system and what the loop hangs on it. Liked twice, so look for one most weeks.
So do rendering tricks shown off in a short clip and explained (a world that fills with color, moved from every material into one full-screen pass): say what moved where and why it is cheaper.
Asset-free games rate high (a whole city generated in code at load, shaders and music written by hand, one-button swing timing): say what is generated and how the one input carries skill.
So do small tricks that replace a heavy system (walking over terrain by looking up the level's own triangles in a 2D grid, no physics engine): name the data structure and what it saves.
Agent skills that turn a generative model into usable game content rate high (a fixed script that keeps AI sprites on a true pixel grid and mirrors them into sheets): name the fixed steps around the model.
A familiar mechanic rebuilt as the core of another genre also rates high (a slot machine that summons an
auto-battler army): say which mechanic was borrowed, what it does to the loop, and why it reads at a glance.

## What earns a place

- It changes how this reader works this week: a release, a setting, a technique,
  a price change, a new tool worth trying.
- It shifts the ground under their products: engine direction, store policy,
  market data, what buyers of plugins and tools will expect.
- It teaches something reusable: a pattern, a postmortem, a benchmark with method.
- Primary sources and people who show their work beat commentary.
- Tools that let an agent check what graphics code actually draws (a WebGPU library that renders a shader
  headless and compares pixels, so the agent tests the picture, not the code) rate high, even as the lead:
  name what is rendered, what is compared, and the pass or fail signal the agent reads.
- Numbers with context beat adjectives.
- Store and player data the reader can compare at a glance (peak players per demo, wishlist
  gains, rank moves) earns a chart of its own: hard counts from a named tracker, with a note on
  what the counts leave out.

## What does not

- Consumer game news: trailers, reviews, sales charts, console wars, unless there is
  a development lesson in it.
- Gadget and consumer AI app launches with no developer angle.
- Funding rounds and acquisitions on their own; only as evidence of a trend.
- Opinion pieces with no new evidence; AI doom or hype in either direction.
- Crypto, NFTs, politics, celebrity CEOs, unless a decision directly changes the work.
- Anything older than three days, unless it was missed and still matters.
- Security incidents as the lead story. A patch-now story belongs in a block or the ticker when it
  touches the reader's stack; the hero should be something that changes how they build, not a
  breach or a certificate scare.

## Public and private

The page is public, so its text is written for any developer and never names this
reader's projects. The profile above shapes what gets picked and fills the private
`forYou` lines, which only the owner sees in tune mode.

## Tone

Write for a curious reader who loves games and AI but is not an expert in every corner
of them. The owner reads Radar to learn, not only to keep up. Lead with the plain point,
define the jargon, and keep the depth one click away.

Learn one thing works best when the concept is a game design idea the day's stories lean on
(the incremental loop behind a hit, with its history and a loop diagram), not only an
engineering term. Alternate design and technical concepts over the week.
A technical Learn one thing lands best when it explains the frontier idea behind the day's lead
from zero, including why it fails (what a video world model is, and why you can walk through its
walls): the mechanism, the known failure, and the fix.

Developer to developer. Plain words, short sentences, concrete nouns. Explain what it
is, what changed, and what to do about it. No hype words: powerful, seamless, robust,
game-changing, revolutionary, unlock, supercharge.
