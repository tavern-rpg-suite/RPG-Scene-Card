# 🗞️ RPG Scene Card

<p align="center">
  <img src="screenshots/main.jpg" alt="RPG Scene Card banner" width="100%" />
</p>

<p align="center">
  <b>🇬🇧 English</b> &nbsp;·&nbsp; <a href="README_RU.md">🇷🇺 Русский</a>
</p>

A compact **scene card** shown at the **top of every character message**: date and weather, time span, location, present NPCs, and optional story trackers. It runs on a **separate secondary model**, so it never crowds your main roleplay model's context.

**Version 1.7.0**

---

## ✨ Features

- 🗞️ **At-a-glance scene header** on each reply, in a clean paper style.
- 🧠 **Secondary model** — its own OpenAI-compatible URL / key / model / temperature, independent of your main model.
- 🎚️ **Toggle every field**: 🗓️ date & weather · ⏳ time (start → end) · 📍 location · 👥 present characters.
- 🎉 **Holidays & special dates** — per-chat manual dates & birthdays (100% trigger, optional all-day anticipation hint the day before) plus a smart seasonal dice roll with cooldown, quiet window, and world-tailored seasonal pool (0 extra tokens on quiet days).
- 👤 **Character read-outs** — each present NPC gets an emoji, name, a short visible physical state and one behaviour cue (never you, the player).
- ⏳ **Continuity guard & midnight rollover** — keeps the date, weather and location steady from message to message; normally only the time nudges forward, unless the scene clearly changes day, place or weather. When a scene crosses midnight, the date and weekday automatically roll forward by one day.
- 💉 **Optional injection & timing** — inject the card at the top of the prompt or **Insert in chat** at an adjustable depth. Choose **After the reply** or **Before the reply** (builds the card from your message so the bot answers already knowing the date, time and place).
- 🌅 **Opening scene detection** — only on the very first card of a chat, reads the characters' cards and scenario to infer a plausible date and time (editable).
- ✏️ **Card controls & folding** — fully editable prompt with reset, **inline-editable** fields on each card, **undo (`↶`)** for up to 3 previous versions, **regenerate / stop**, **fold older cards** into a compact one-line bar (click to expand), or **show only on the latest message**.
- 💾 **Export / import settings** — API key is never exported, and importing never overrides your own API connection.
- 🧩 **Custom fields** — add your own lines to the card (emoji, label, a hint for the model). 7 built-in examples come ready (switched off by default): 🌍 *The Living World* · ⭐ *Level* · 👗 *Outfits* · 🧍 *Positions* · 🔍 *Details & clues* · 🧵 *Open threads* · ⏳ *Next event*.
- 🌍 **English / Русский** interface *and* generated output (translations live in modular `locales/en.js` and `locales/ru.js`).
- 💾 Cached per message and restored on reload.

---
### 💡 Tested Models

| Role | Model |
| :--- | :--- |
| **Extension (cloud)** | `gemma-4-31B-it` |
| **Extension (local)** | `Gemma-4-26B-A4B-StyleTune-V2.Q4_K_S` |
| **Main roleplay / story** | `Gemini 3.1 Pro`, `Gemini Hydrogen`, `GLM 5.2` |

---

## ⚡ Quick Start (5 steps)

![Quick start and API setup](screenshots/en/01-setup-api.png)

1. Turn on **Enable Scene Card** (`1`).
2. Pick your **Language** (`2`) — changes both the interface and the generated card text (`English` / `Русский`).
3. Fill in your **secondary API connection** (`3`): OpenAI-compatible **URL** (usually ending in `/v1`), **API Key**, and **Model** (default `google/gemma-4-31b-it`). If you leave the key empty, the extension can borrow one from another installed Tavern RPG Suite module.
4. Adjust **Temperature** (`4`) — lower values (`0.2–0.5`) keep facts steady; default `0.8` gives natural descriptions.
5. Open a chat and send a message — a card appears at the top of each reply. (Older replies without a card get a **Make the Scene Card** button inside their message menu.)

---
## 🃏 Scene Card in Chat

![Scene Card in chat](screenshots/en/02-scene-card-chat.png)

- **Folded older cards** (`1`) — cards above the latest reply collapse to a single compact bar (title · date · time · place). Click the bar to expand it anytime.
- **Built-in scene rows** (`2`) — date & weather, time span (`start → end`), location, and present NPCs with short visible state and behaviour cues.
- **Custom tracker rows** (`3`) — any optional trackers you enabled (such as *Outfits* or *Open threads*) appear neatly below the built-in rows.
- **Card toolbar** (`4`):
  - **`↶` Undo** — swaps back to the previous version of the card (keeps up to **3** versions per message; press again to swap forward).
  - **`↻` Regenerate / Stop** — re-reads the scene for this reply; click again while spinning to stop.
  - **`✎` Edit** — edit any field inline right inside the card and save (the old version is kept under `↶`).
  - **`^` Fold** — shown on expanded older cards so you can tuck them back into one line.

> **Tip:** Older replies that were skipped, stopped, or written before enabling the extension have a **📋 Make the Scene Card** button in the message's extra menu.

---

## 🧩 Fields & Trackers — What Each One Does

![Fields and built-in trackers](screenshots/en/03-fields-trackers.png)

### Built-in fields (`1`)

All four can be toggled individually. Unchecked fields are neither shown nor requested from the model.

| Field | What it tracks | Why it matters |
| :--- | :--- | :--- |
| **🗓️ Date & weather** | In-world date (weekday, month, day, year) and a short weather forecast | Keeps seasons and days consistent; automatically rolls the date forward by one day when a scene crosses midnight. |
| **⏳ Time** | Time span of the scene (`start → end`, e.g. `18:20 → 18:28`) | Prevents sudden time jumps and drives the time-of-day lighting in Weather & Atmosphere. |
| **📍 Location** | Current place or room of the scene | Keeps spatial continuity; can be linked with **RPG Map & Locations Engine** room names. |
| **👥 Present characters** | Major NPCs currently in the scene — emoji, name, visible physical state, and one behaviour cue (never `{{user}}`) | Tells the bot (and other extensions!) who is actually in the room. **Used across the suite** via `window.RPG.scene`: **RPG Diary**, **RPG Living Scene**, **RPG Map & Locations Engine**, and other compatible modules read this list. |

### Built-in custom tracker examples (`2`)

On first install, **7 example fields** are added **switched off** — they cost **zero tokens** until you tick the box. You can edit their emoji, label, or hint, or delete any you don't need (deleted examples never come back).

| Example tracker | What it does |
| :--- | :--- |
| **🌍 The Living World** | Tracks **one** slow-burning background crisis in the wider world (rumors, political tension, distant threat) and a subtle ambient cue perceivable from where the characters are. Independent of the immediate chat plot. |
| **⭐ Level** | Cosmetic level and XP progress line (e.g. `Level 4 — 320/500 XP`). Only rises after major milestones (bosses, long training, decisive victories). |
| **👗 Outfits** | Tracks what each present character is wearing item by item and its current state (`dry`, `damp`, `loosened`, `torn`, `stained`, `removed`), carrying over from the previous card until the story changes it. |
| **🧍 Positions** | Tracks where each character is inside the room and their posture/proximity (standing, sitting, by the window, holding hands, etc.). |
| **🔍 Details & clues** | Notes 1–2 small physical details an attentive observer would notice (a misplaced object, stain, scent, nervous habit) without spoiling secrets. |
| **🧵 Open threads** | Keeps a compact list of unresolved promises, mysteries, unanswered questions, and pending decisions; drops an item only when the story resolves it. |
| **⏳ Next event** | Tracks the nearest planned or expected event (meeting, train, deadline, ball) and how much time remains from the current in-world date/time. |

### Adding your own fields (`3`)

Click **+ Add field** and fill in:
1. **Emoji** — shown at the left of the row on the card.
2. **Label** — names the field for the secondary model (not printed as a prefix on the card itself).
3. **Hint for the model** — write a short, concrete instruction (what to include, format, and when to change it). Keep hints focused so the card stays concise.

---

## 🕰️ Time Mode, Weather & Timing

![Time mode, weather and timing](screenshots/en/04-time-weather-timing.png)

### Time mode (`1`)

- **In-world (roleplay)** — default; the secondary model tracks the story's own date, time, and weather.
- **Real (companion)** — takes the real date and time from your device and real weather for your chosen city (search by name or use device geolocation). Units can be `°C, m/s` or `°F, mph`. You can also tell the character **how long the pause** before your message was. Even without an API key, Real mode still renders date, time, and weather.
- Weather data: [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0) — free, no key required.

### Weather & atmosphere (`2`)

Off by default — tick **Show weather over the chat** to turn the card's weather, time of day, and location into a live overlay over the chat:
- **Effects**: rain, storms with lightning, snow, fog, wind gusts, sunbeam dust, hearth embers, and dawn/day/dusk/night lighting.
- **Indoors**: *Follow the location*, *Always outdoors*, or *Always indoors*.
- **Strength**, **Tint by place** (castle, tavern, clinic, forest, sea, underground), and **Animate** toggle (respects `prefers-reduced-motion`).

### Generation, Timing & Context (`3`)

- **Messages to analyse** (default `10`) — how many recent chat messages the secondary model reads.
- **Previous Scene Cards to consider** (default `1`) — helps keep date, weather, and ongoing trackers consistent across turns.
- **Add Scene Card to the main model (inject)** — quietly passes the current scene summary to your main roleplay model.
- **Make the card**:
  - **After the reply** (default) — describes the reply that was just written.
  - **Before the reply** — builds the card from your message and the current scene *before* the bot replies, so the bot already knows the date, hour, and place on that very turn.
- **Give the Scene Card model the room names from RPG Map** — helps keep location names matched to real map rooms.
- **Insert in chat & Injection depth** — leave unchecked to place the card at the top of the prompt, or enable **Insert in chat** to inject at a chosen depth (useful for local models with KV-cache).
- **Show only on the latest message / Fold older cards into one line** — control how past cards appear in long chats.

### Other settings

- **Analysis prompt & First-card note** — both editable with one-click reset. The **first-card note** runs *only* on the very first card of a story to infer a plausible starting date and era from character cards and scenario.
- **Export / Import settings** — saves and restores your setup as JSON. Your **API key is never exported**, and importing a shared file **never overwrites** your own URL, key, or model.

---

## 🎉 Holidays & Special Dates

![Holidays and special dates settings and card preview](screenshots/en/05-holidays.png)

Off by default — turn on **Enable holidays** so characters celebrate birthdays, anniversaries, and world-fitting occasions without flooding every other day with festivals.

### How to set it up

1. **Dice, cooldown & anticipation (`1`)**:
   - **Enable holidays** — master toggle for this feature.
   - **Random chance per day** (`0%–20%`, default `7%`, roughly 1–2 events per in-game month; `0%` disables random holidays while keeping your manual dates).
   - **Cooldown after a holiday (days)** (default `6`) — minimum quiet gap before another random holiday can roll.
   - **Block dice before manual date (days)** (default `2`) — keeps random events from stealing the spotlight right before a planned date or birthday.
   - **Hint the main model the whole day before a manual holiday** — quietly adds a one-line note to `[Scene Card]` on the eve of a manual date (`Tomorrow's holiday: ...`) so characters can prepare or bring it up naturally.
2. **Generate world-fitting holidays (`2`)**:
   - Choose what to scan **only** when generating the pool: **Character card** (up to 5,000 chars), **Lorebook / World Info** (up to 5,000 chars), and/or **Scenario & chat opening**.
   - **Generate for this world** — runs one request to fill the chat's **seasonal pool** (`Winter`, `Spring`, `Summer`, `Autumn`) with 2–3 grounded, era-appropriate occasions per season — each with a concrete **tradition note** (4–8 words on what people actually do, eat, gift, or attend, avoiding vague fantasy poetry).
   - **Add basics** — adds 6 classic calendar dates (`01/01`, `14/02`, `01/05`, `21/06`, `31/10`, `25/12`) without duplicating dates already in your list.
3. **This chat's dates & birthdays (`3`)**:
   - Stored per chat in metadata so cyberpunk festivals never leak into a historical or fantasy story.
   - Add any custom date with **emoji + day + month + name + optional tradition note** (`+`), edit fields inline, or delete entries anytime.
   - Expand **Seasonal pool for dice (this chat)** at the bottom to view, add, edit, delete, **Reset used**, or **Clear pool** in one click — or press the **📅** icon on any pool card to assign an exact day and month and move it straight into your fixed dates above.
4. **How it appears in chat (`4`)**:
   - Holidays appear right at the end of the date row with their tradition note (`🗓️ Sunday, December 25, 1890 | ❄️ Light snow, -4°C | 🎄 Christmas (gift exchange and mulled wine by the fire)`) and are passed in full to `[Scene Card]` injection and `window.RPG.scene`. Folded older cards keep only the short name so they stay single-line.
   - Click `✎` on any card to edit or clear the **🎉 Holiday** field manually.

### Smart priority order (zero bloat on quiet days)

1. **Manual date matches today** → triggers **100%**, dice are skipped.
2. **Same day / swipe / regenerate** → reuses the locked decision for that date (never re-rolls).
3. **Inside the quiet window before a manual date** → dice are blocked.
4. **Inside the cooldown window after the last holiday** → dice are blocked.
5. **New day, all clear** → rolls once: on a hit, picks an unused occasion strictly from the **current season** in the pool (**0 API calls**). Only if that season's pool is empty does it make one tiny micro-call to invent a 2–4 word occasion matching the season and tone.

> **Tip:** Core Scene Card prompts are untouched. Even non-standard fantasy calendars (`Day 14`) work with the cooldown/dice logic — the season falls back to the card's weather hints (snow/frost → winter, blossom → spring, heat → summer, fog/leaves → autumn).

---

## 🔗 Works With the Suite

- **RPG Diary** — tracks the card's day number to trigger daily entries or summaries.
- **RPG Map & Locations Engine** — shares room names with the Scene Card and reads its location, clock, and present characters.
- **RPG Living Scene** — reads who is present from the card.
- **Other compatible extensions** — read scene state read-only through `window.RPG.scene` (date, time, weather, holiday, location, day, characters).

---

## 🛠️ Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `No API key` | Enter a key in **API Settings** (or configure one in another Tavern RPG Suite module). In **Real** mode, date/time/weather work even without a key. |
| `401 / 403` | Invalid key or no credit left with your provider. |
| `404` | Check the **URL** — OpenAI-compatible endpoints usually end in `/v1`. |
| `429` | Rate limited — wait a few seconds and click `↻` on the card. |
| Browser blocked request (`ERR_*` / `Failed to fetch`) | Usually a VPN/region block, ad blocker, mixed `http://` on `https://`, or CORS restriction. |
| Timeout after 3 minutes | Retry with `↻`; a slow local model may need a lighter context or lower **Messages to analyse**. |
| `👥 Present characters` is empty or wrong | Remember `{{user}}` is intentionally excluded. Edit it inline with `✎` or make sure the character card/chat names present NPCs clearly. |

---

## 📦 Install & Module Structure

Copy the `RPG Scene Card` folder into `SillyTavern/data/<user>/extensions/`, reload (**Ctrl+F5**), and open **Extensions → RPG Scene Card**.

```text
RPG Scene Card/
├── index.js          # entry point & SillyTavern events
├── manifest.json     # extension metadata (v1.7.0)
├── style.css         # card, drawer, custom controls & animations
├── core/             # constants, state, utils, API client, suite bridge
├── features/         # message processor, midnight rollover, holidays, realtime & weather
├── ui/               # card renderer, settings panel, custom dropdowns
├── locales/          # i18n loader, en.js, ru.js
└── screenshots/      # numbered EN/RU guide screenshots
```
