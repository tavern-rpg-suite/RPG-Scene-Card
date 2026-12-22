# RPG Scene Card

<p>
<img width="2720" height="1530" alt="Gemini_Generated_Image_7363b770f9c49249 (2)" src="https://github.com/user-attachments/assets/99945445-e8c1-44d6-adb6-5e484034e20d" />
</p>

A compact **scene card** rendered at the **top of every character message** — the in-world date & weather, the time span of the scene, where you are, and the NPCs present — written by a **secondary model** kept separate from your main roleplay model, so it never eats into your story context.

**Version 1.5.6** 

---

## ✨ Features

<img width="676" height="220" alt="Screenshot_3" src="https://github.com/user-attachments/assets/51bddc54-36ff-4a44-a972-d41af0c424b8" />



- 🗞️ **At-a-glance scene header** on each reply, in a clean paper style.
- 🧠 **Secondary model** — its own OpenAI-compatible URL / key / model / temperature, independent of your main model.
- 🎚️ **Toggle every field**: 🗓️ date & weather · ⏳ time (start → end) · 📍 location · 👥 present characters.
- 👤 **Character read-outs** — each present NPC gets an emoji, name, a short visible physical state and one behaviour cue (never you, the player).
- ⏳ **Continuity guard & midnight rollover** — keeps the date, weather and location steady from message to message; normally only the time nudges forward, unless the scene clearly changes day, place or weather. When a scene crosses midnight, the date and weekday automatically roll forward by one day.
- 💉 **Optional injection & timing** — inject the card at the top of the prompt or **Insert in chat** at an adjustable depth. Choose **After the reply** or **Before the reply** (builds the card from your message so the bot answers already knowing the date, time and place).
- 🌅 **Opening scene detection** — only on the very first card of a chat, reads the characters' cards and scenario to infer a plausible date and time (editable).
- ✏️ **Card controls & folding** — fully editable prompt with reset, **inline-editable** fields on each card, **undo (`↶`)** for up to 3 previous versions, **regenerate / stop**, **fold older cards** into a compact one-line bar (click to expand), or **show only on the latest message**.
- 💾 **Export / import settings** — API key is never exported, and importing never overrides your own API connection.
- 🧩 **Custom fields** — add your own lines to the card (emoji, label, a hint for the model). 7 built-in examples come ready (switched off by default): 🌍 *The Living World* · ⭐ *Level* · 👗 *Outfits* · 🧍 *Positions* · 🔍 *Details & clues* · 🧵 *Open threads* · ⏳ *Next event*.
<img width="495" height="591" alt="Screenshot_4" src="https://github.com/user-attachments/assets/fadec32f-5a6d-428f-b043-44ec043d0554" />

- 🌍 **English / Русский** interface *and* generated output (translations live in modular `locales/en.js` and `locales/ru.js`).
- 💾 Cached per message and restored on reload.

## 🌦️ Weather & Atmosphere

<img width="475" height="285" alt="Screenshot_5" src="https://github.com/user-attachments/assets/77b56c5e-78a1-491f-991d-11471de0edee" />


Off by default — **Show weather over the chat** in *Weather & atmosphere*.

The card already knows the weather, the time and the place — this turns them into a living layer over the chat:

- 🌧️ **Weather** — rain, storms with lightning, snow, fog, wind gusts; light or heavy, as the card says.
- 🌅 **Light** — the colour of dawn, day, dusk and night, from the card's time.
- 🏰 **Place** — indoors or outdoors from the location (or always one of them), and a tint by place: castle, tavern, clinic, forest, sea, underground. Dust in a sunbeam, embers by a hearth.
- 🎚️ **Strength** slider and an **Animate** switch.

## 🕰️ Time Mode — In-world or Real

- **In-world** (default) — the model keeps the story's own date and time.
- **Real (companion)** — the date and time of this device, and the **real weather** for your city (search by name, or *use this device's location*); °C or °F. Regenerating an older message keeps that message's own timestamp and historical weather (up to 90 days via Open-Meteo). The character can also be told **how long the pause** before your message was. With no API key the card still shows the real date, time and weather.

Weather data: [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0) — free, no key needed.

## 🔗 Works with the suite

- **RPG Diary** — follows the card's day: a new in-game day brings a new diary entry (or a summary, as you set it there).
- **RPG Map** — the card can be given the map's room names, so the location matches a real room; the map follows the card's location, clock and present characters (*Who is where*, routines, the off-screen chronicle).
- **RPG Living Scene** — reads who is present from the card.

## 📦 Install

Copy the `RPG Scene Card` folder into your third-party extensions folder (e.g. `SillyTavern/data/<user>/extensions/`), reload (**Ctrl+F5**), and enable it under **Extensions → RPG Scene Card**.

## ⚙️ Setup

1. Enable the extension and pick a **Language**.
2. Fill in the **secondary** API **URL / Key / Model** (default `google/gemma-4-31b-it`) and a temperature.
3. Choose how many **recent messages** to analyse (default 10) and flip on just the fields you want.
4. Optionally turn on **inject into the main model** and set its depth.

## 🧠 How it works

After each character reply the secondary model reads the last few messages and returns a small structured summary, which is rendered as the box and cached. Because it's a *separate* model, the analysis never competes with your roleplay model's context. With injection on, that same summary is quietly handed to your main model so it keeps the scene's time, place and weather consistent.

---
## ✨ Screenshots

<img width="1901" height="867" alt="Preview-RPG Scene Card" src="https://github.com/user-attachments/assets/80560cb4-b5ed-411e-a233-a167674bde63" />
