export const MODULE_NAME = 'rpg_info_box';
export const PROMPT_KEY = 'rpg_info_box_injection';
export const SCENE_LIMIT_MS = 180000; // three minutes: enough for a slow local model, not for ever
export const VERSIONS_KEEP = 3;
export const PRE_LIMIT_MS = 90000;   // a reply is not held up longer than this; the card is then made after it
export const PRE_KEEP_MS = 10 * 60 * 1000;
export const KEY_SOURCES = ['tavern_rpg_engine', 'rpg_status_bar', 'tavern_bonds_engine', 'rpg_phone', 'rpg_diary', 'rpg_map_engine', 'rpg_map', 'rpg_dungeons', 'rpg_codex', 'tavern_doors'];
export const SCENE_KEYS = ['date', 'weather', 'time', 'location', 'characters', 'custom'];

/* ===================== DEFAULTS ===================== */
export const DEFAULT_PROMPT_EN =
`You are the in-world "Scene Card" logger for an immersive roleplay. Read the recent messages and report what the PROTAGONIST perceives about the CURRENT scene, right now.
Rules:
- Report the in-world date and a short weather forecast, the time span of the scene (start -> end), the location, and the major present characters.
- For characters: give a fitting emoji, the name, a short visible physical state, and one observable demeanour cue. NEVER include {{user}} ({{user_name}}). If there are no important NPCs present, return an empty list.
- Keep every value short and strictly in-world (no meta talk). Continue naturally from the previous Scene Card if one exists.`;

export const DEFAULT_PROMPT_RU =
`Ты — внутриигровой логгер «Scene Card» для ролевой игры. Прочитай последние сообщения и опиши то, что ГЛАВНЫЙ ГЕРОЙ воспринимает о ТЕКУЩЕЙ сцене прямо сейчас.
Правила:
- Укажи внутриигровую дату и короткий прогноз погоды, промежуток времени сцены (начало -> конец), локацию и главных присутствующих персонажей.
- Для персонажей: подходящий эмодзи, имя, короткое видимое физическое состояние и одна заметная деталь поведения. НИКОГДА не включай {{user}} ({{user_name}}). Если важных NPC рядом нет — верни пустой список.
- Все значения короткие и строго внутриигровые (без мета-разговоров). Продолжай логично от предыдущего Scene Card, если он был.`;

/* The very first card of a story has no earlier card to continue from, and an opening
   message rarely says the date or the hour. For that one card only, this note is added
   after the main prompt, with the characters' cards and the scenario to read the era from.
   The main prompt is not touched; every later card goes exactly as before. */
export const OPENING_PROMPT_EN =
`OPENING SCENE: this is the very first Scene Card of the story — there is no earlier card to continue from, and the messages may not state the date or the time.
Work them out from everything given: the characters' descriptions, the scenario, the world and its era, the season, and the time of day the opening implies (light, meals, lamps, what people are doing).
Choose ONE plausible date — weekday, month, day and a year that fits the era and the setting — and a time span that fits what is happening. If the text names any of it, use exactly that.
Never leave the date or the time empty. Do not explain the choice.`;
export const OPENING_PROMPT_RU =
`НАЧАЛО ИСТОРИИ: это самая первая Scene Card — продолжать не от чего, а в сообщениях дата и время могут быть не названы.
Определи их по всему, что дано: описания персонажей, сценарий, мир и его эпоха, время года и время суток, которое подразумевает начало (свет, трапеза, лампы, чем заняты люди).
Выбери ОДНУ правдоподобную дату — день недели, месяц, число и год, подходящий эпохе и миру, — и промежуток времени, подходящий происходящему. Если в тексте что-то из этого названо, бери ровно это.
Никогда не оставляй дату и время пустыми. Не объясняй выбор.`;

export const HOLIDAY_POOL_PROMPT_RU =
`Ты придумываешь внутриигровые праздники и местные традиции для мира ролевой игры. Опирайся на эпоху, страну и быт из описания персонажей, сценария и лорбука ниже:
- Если мир реалистичный или исторический — используй реальные или правдоподобные местные события этой эпохи (ярмарка, сочельник, день сбора урожая, городской бал, вечер костров и т. п.), а не выдуманный фэнтези-пафос.
- Избегай абстрактных поэтичных названий вроде «Праздник тишины» или «Ночь серебряного света».
- Для каждого праздника ОБЯЗАТЕЛЬНО напиши конкретную короткую традицию в поле note (4–8 слов: что именно люди делают, едят, дарят или куда идут).
Придумай по 2–3 праздника на каждый сезон (winter, spring, summer, autumn). Верни ТОЛЬКО валидный JSON без пояснений и markdown-рамок:
{"winter":[{"emoji":"🏮","name":"День фонарей","note":"запускают бумажные фонарики на воду и пьют горячий сидр"}],"spring":[...],"summer":[...],"autumn":[...]}
Пиши на русском языке.`;

export const HOLIDAY_POOL_PROMPT_EN =
`You create in-world holidays and local customs for a roleplay setting, strictly matching the era, place, and everyday life from the characters, scenario, and lorebook below:
- If the setting is realistic or historical, use grounded real or plausible local events of that era (street fair, harvest market, charity ball, bonfire night, feast day, etc.) — NOT vague fantasy poetry.
- Avoid abstract poetic names like "Harvest of Stillness", "Renewal of Breath", or "Feast of Silver Light".
- For every holiday, include a concrete note (4–8 words describing what people actually do, eat, gift, or attend).
Create 2–3 holidays per season (winter, spring, summer, autumn). Return ONLY valid JSON with no code fences or commentary:
{"winter":[{"emoji":"🏮","name":"Lantern Night","note":"float paper lanterns on the water and drink spiced cider"}],"spring":[...],"summer":[...],"autumn":[...]}
Write in English.`;

export const HOLIDAY_ONE_PROMPT_RU =
`Придумай ОДИН конкретный внутриигровой праздник или местное событие для сезона «{season}» (дата: {date}, погода: {weather}) строго в духе эпохи и мира сцены. Без абстрактной поэзии — укажи конкретное действие/традицию (4–8 слов: что люди делают, едят или куда идут). Верни ТОЛЬКО JSON: {"emoji":"🏮","name":"2–4 слова","note":"4–8 слов, что делают"}. На русском языке.`;

export const HOLIDAY_ONE_PROMPT_EN =
`Invent ONE concrete in-world holiday or local event for {season} (date: {date}, weather: {weather}) strictly matching the era and setting. No abstract poetry — include a concrete tradition in note (4–8 words on what people actually do, eat, or attend). Return ONLY JSON: {"emoji":"🏮","name":"2–4 words","note":"4–8 words on what people do"}. In English.`;

export const defaultSettings = {
    enabled: false,
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    model: 'google/gemma-4-31b-it',
    temperature: 0.8,
    strictJson: true,
    scanCount: 10,
    statsCount: 1,
    injectContext: true,
    injectDepth: 0,
    inChat: false,          // off: the card goes to the top of the prompt, as always; on: into the chat at the depth (a local model then re-reads only the end)
    mapHint: true,      // pass RPG Map's room names to the secondary model
    onlyLast: false,
    language: 'en',
    title: 'Scene Card',
    // No longer a switch in the panel: only the fields you have ticked are ever asked
    // for. Kept as a setting so the logic below reads the same, and forced on so that
    // a fresh install behaves like an existing one.
    dynamicPrompt: true,
    showDate: true,
    showTime: true,
    showLocation: true,
    showCharacters: true,
    customFields: [],   // [{ id, emoji, label, hint, enabled }]
    examplesSeeded: false,   // the built-in examples are offered once and never again
    examplesOffered: null,   // ids of the examples already offered (newer ones are offered once too)
    opening: true,           // the first card of a story works the date and time out by itself
    foldOld: true,           // cards above the newest reply fold into one line (open on a click)
    openingPrompt: '',       // '' = the default above, in the card's language
    prompt: DEFAULT_PROMPT_EN,
    // Atmosphere driven by the card's own weather / time / location fields.
    wxEnabled: false,
    wxStrength: 60,
    wxMotion: true,
    wxThemes: true,
    wxIndoor: 'auto',      // auto | outdoor | indoor
    // Second mode: the real date, time and weather instead of an in-world one.
    clockMode: 'story',    // story | real
    realPlace: null,       // { name, admin, country, lat, lon, tz }
    realWeather: true,
    realUnits: 'metric',   // metric | imperial
    realGap: true,         // tell the character how long the pause before her message was
    cardWhen: 'after',     // after: the card reads the reply (as always) · before: it is made from your message and goes to the bot with it
    // Holidays & special dates (per-chat manual dates + seasonal pool + smart dice)
    holidaysEnabled: false,
    holidayChance: 7,
    holidayCooldown: 6,
    holidayQuietBefore: 2,
    holidayHintBefore: true,
    holidayScanCard: true,
    holidayScanLore: true,
    holidayScanScene: false,
};

/* Examples, added once and left switched off. They are there to show what a custom
   field is for — a good hint is a whole instruction, not a word — and they cost
   nothing until someone ticks the box. Deleted ones stay deleted: the flag remembers
   that they were offered, so they never come back. */
export const EXAMPLE_FIELDS = [
    {
        id: 'ex_world', emoji: '🌍', label: 'The Living World',
        hint: "ONE slow-burning, escalating macro-crisis in the wider world (Scandalous Rumors,brewing conflict, political tension, silent threat, murder), and its physical or ambient impact on the surrounding environment/cityscape visible or perceivable from the characters' location (e.g., unusual silences, altered city traffic, distant warning signals, environmental cues). The event must not be connected in any way to what is already happening in the chat. It is a separate MAJOR EVENT that affects the world and the characters around it independently. Very short."
    },
    {
        id: 'ex_level', emoji: '⭐', label: 'Level',
        hint: "The character's level and progress, as a short line like \"Level 4 — 320/500 XP\". Raise it only after something that earns it: a boss defeated, a long training arc, a decisive victory. Never lower it, never move it every message. Cosmetic — no rules attached."
    },
    {
        id: 'ex_outfit', emoji: '👗', label: 'Outfits',
        hint: "What each present character is wearing right now, item by item, and its state: removed, loosened, torn, wet, stained. Keep it from the previous card and change it only when the messages show it. Per person, very short: \"Name — items (state)\"; people separated by ';'."
    },
    {
        id: 'ex_places', emoji: '🧍', label: 'Positions',
        hint: "Where each present character is in the room and how: standing, sitting, lying; by the window, at the door, beside whom; who is touching or holding whom. Per person, very short; people separated by ';'."
    },
    {
        id: 'ex_clues', emoji: '🔍', label: 'Details & clues',
        hint: "One or two small concrete details an attentive observer would notice in the scene right now: an object out of place, a stain, a smell, a nervous habit, something half-hidden. Only what is physically there — never solve anything or reveal a secret outright. Very short."
    },
    {
        id: 'ex_threads', emoji: '🧵', label: 'Open threads',
        hint: "The unresolved questions of the story so far — promises, mysteries, unanswered questions, decisions still pending — in one line, separated by ';'. Keep them from the previous card; drop one only when the messages resolve it. Very short."
    },
    {
        id: 'ex_next', emoji: '⏳', label: 'Next event',
        hint: "The nearest planned or expected event (a meeting, a deadline, a train, a ball) and how long until it, counted from the current date and time, like \"Ball at the Duke's — in 2 days\". Empty if nothing is planned."
    }
];
