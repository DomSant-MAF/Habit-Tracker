# Habit-Tracker

Track your habits through the year and see whether you're on pace to meet your goals. It's a web app you install on your iPhone from this page. It works offline, needs no account, and keeps your data only on your phone.

## Install it on your iPhone

1. Open **https://domsant-maf.github.io/Habit-Tracker/** in Safari.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Open **Habits** from its new icon while you're online. Once **Settings** says "Ready to use offline", you no longer need a connection.

Install it before you add any habits. Safari and the installed app keep separate data, so habits added in Safari won't carry over. The same address also works in a browser on a computer or Android phone.

## Goals

| Type | Example |
| --- | --- |
| Days each week | Exercise 3 days a week |
| Times each month | Call family twice a month |
| Books in the year | Finish 50 books |
| Pages | Read 50 pages a day, 5 days a week, or any number a week, month or year |
| Total for the year | Run 500 km |
| Avoid or limit | No more than 2 takeaways a week, or none at all |

Your total so far is compared with where you should be by today, so a strong week makes up for a weak one. "Slightly behind" means within 15% of the pace, or one short. For things you avoid, only log when it happens: a day with nothing logged counts as a success. Goals carry on into the next year with a fresh count.

## Reading

Tap **Log reading**, choose a book, and enter the page you started on and the page you finished on. The next time, the start page is filled in for you. Use **Add another** to log several books. When you reach the last page or tick **I finished this book**, it counts towards your goal for books in the year and goes on your bookshelf.

With a goal like 50 pages a day, 5 days a week, a day counts once you reach 50 pages, and progress is shown in days.

## Points, streaks and badges

- Each habit has its own streak, counted in its own period: an "Exercise 3 days a week" streak grows by one each week you manage 3 days. Yearly goals count each month you finish on pace.
- Meeting a goal earns points: 2 for a day, 10 for a week and 40 for a month. Each one in a row earns 10% more, up to double. Reaching a yearly goal earns 100.
- Every 4 in a row (7 for daily goals) earns a streak saver, which is used automatically if you miss. You can hold 2.
- Points lead to levels, and milestones earn badges. Missing never takes points away.

## Your data

- Your habits are stored only on your device. The app never sends them anywhere, including to GitHub.
- Deleting the app or losing the phone loses your habits unless you have a backup. Use **Settings > Save a backup** and keep the file somewhere safe, such as iCloud Drive. The app reminds you once a month.
- To move to a new phone, install the app there and use **Settings > Restore a backup**.

## Publish it

GitHub Pages serves the `docs` folder. To turn it on, the repository must be public (or on a paid plan):

1. Go to **Settings > Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then the `main` branch and the `/docs` folder, and **Save**.

Later changes to `docs` on `main` are published automatically. Installed copies update after being opened online once or twice, and keep their data.

## For developers

Plain HTML, CSS and JavaScript in `docs/`, with no build step or dependencies.

- `logic.js`: pace calculations
- `game.js`: reading, streaks, points and badges
- `rewards.js`: the Rewards screen, bookshelf and celebrations
- `store.js`: saving on the device
- `app.js`: the screens
- `sw.js`: the offline copy

After editing anything in `docs/`, run `npm run stamp` so installed copies notice the update, then `npm test`.
