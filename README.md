# Spanish Flashcards

A phone-sized flashcard app for Dominican Spanish. Theo can add it to his home screen, study offline, and pick up new cards the next time the phone is online.

The site is published at [https://talion98.github.io/Spanish-Flashcards/](https://talion98.github.io/Spanish-Flashcards/).

## Add a card

Open [`cards.csv`](cards.csv) and append a row. Don't rename the columns.

```csv
id,spanish,english,dominican_note,example,tag
buenos-dias,Buenos días.,Good morning.,A warm hello in the morning.,"Buenos días, suegra.",greetings
```

- `id` is the stable slug for that card. Progress on the phone is stored under this id, so changing it later makes the card look new. Leave it blank to build one from the Spanish phrase.
- If a field contains a comma or a quotation mark, wrap it in double quotes. A quotation mark inside a quoted field is written twice (`""`).
- `tag` is the topic chip (food, family, greetings, and so on). New tags show up in the filter on their own.
- Push to `main`. The app fetches `cards.csv` from the network first, so an installed copy picks up the new rows the next time it is online. Old progress stays put.

## Study

Cards you haven't seen, and cards whose interval has elapsed, are due today. Rate the back of the card:

| Button | What it does |
| --- | --- |
| Again | Back to the first box. It comes around again in this session. |
| Hard | Stay in the box, and wait at least until tomorrow. |
| Good | Move up one box. |
| Easy | Move up two boxes. |

The boxes wait 0, 1, 3, 7, 14, 30, 60, then 120 days. Progress lives in `localStorage` on that phone.

Switch **Español → English** / **English → Español** for the prompt side. The back always includes the Dominican note and an example. **All words** lists the whole file.

## Install

Open the Pages URL once while online.

- iPhone: Safari → Share → **Add to Home Screen**. The icon is labeled Español.
- Android: Chrome → menu → **Install app** or **Add to Home screen**.

After that first visit the app shell and the cards are cached, so it opens with no signal.

## Publish

Every push to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which deploys with GitHub Actions.

Once, before the first deploy can succeed, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow passes `enablement: true` so Actions will try to do that itself, but GitHub does not let the default workflow token create a Pages site. After that one switch, later pushes deploy on their own. You can also rerun the workflow from the Actions tab.
