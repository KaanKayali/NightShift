# NightShift

This is a mobile-first web app that helps you keep track of your sleep schedule, naps, and how rested you feel. It is designed for phones and also works in a browser on desktop computers.

## Credits

NightShift is conceptually based on [Adaptive Sleep Alarm](https://github.com/Deploy-Games) by *Deploy-Games*. The original idea and approach to sleep need, sleep debt, and morning restedness come from that project.

NightShift is a standalone web app with its own name, interface, and Firebase integration.

## Getting started

1. Open the app and sign in, or create an account.
2. Sign in with Google or with an email address and password.
3. Use the three tabs at the bottom: **Sleep**, **Nap**, and **Statistics**.
4. Each morning, rate how rested you feel and save the night.
5. As you add nights, NightShift uses your recent sleep and morning ratings to personalize its recommendations.

> Nights and naps are saved to your account. Until you have sleep records, NightShift starts with an 8-hour sleep target.

## Screenshots

The screenshots below show the app in a mobile-sized layout. Each image is displayed at **355 px wide**; its height scales proportionally.

### 😴 Plan your sleep

<img src="public/screenshots/sleep-mobile.png" width="355" alt="NightShift sleep tab on a phone">

The Sleep tab shows your target sleep, suggested bedtime, and wake-up time. Rate how you feel in the evening, optionally set a latest wake-up time, and start sleep tracking.

### 🛏️ Start a nap

<img src="public/screenshots/nap-mobile.png" width="355" alt="NightShift nap tab on a phone">

Choose a **20-minute** nap or a **90-minute** sleep cycle. NightShift calculates the wake-up time and manages the nap timer and alarm.

### 📊 Statistics: sleep summary

<img src="public/screenshots/statistics-summary-mobile.png" width="355" alt="NightShift sleep statistics and last night summary on a phone">

The statistics summary shows your sleep need, current sleep debt, seven-day average restedness, and details from your last night.

### 📈 Statistics: week and history

<img src="public/screenshots/statistics-history-mobile.png" width="355" alt="NightShift weekly sleep chart and sleep history on a phone">

The weekly chart shows sleep duration and morning ratings. You can also add, edit, or delete past nights.

## How to use NightShift

### 🗓️ Log a night

**To track sleep as it happens:**

1. Open the **Sleep** tab.
2. Check your target sleep and suggested wake-up time.
3. Choose an evening rating from 1 to 10.
4. Optionally enable **Latest wake-up** and set a time.
5. Tap **Start sleep**.
6. In the morning, tap **I’m awake** or wait for the alarm.
7. Rate how rested you feel, optionally add a short note, and tap **Save and stop alarm**.

**To add a past night:**

1. Open **Statistics**.
2. Tap **Add a past night**.
3. Enter the date, bedtime, wake-up time, and evening and morning ratings.
4. Save the night. You can choose to replace an existing record for the same date.

### 💤 Log a nap

1. Open the **Nap** tab.
2. Choose 20 or 90 minutes.
3. Tap **Start nap**.
4. When the alarm goes off, rate whether you feel groggy, normal, or refreshed.
5. Save the nap to include it in your statistics.

### ⚙️ Settings

Use the settings button in the top-right corner to:

- switch between English and German,
- choose a 12-hour or 24-hour clock,
- save your preferences to your account.

Use the sign-out button to log out.

## How the recommendations work

### 🌙 Sleep need

The starting value is **8 hours**. There is currently no setting to change this value.

### 📉 Sleep debt

NightShift calculates a weighted difference between the 8-hour sleep need and your recent nights:

- Recent nights count more than older ones.
- Sleeping less than the sleep need increases sleep debt.
- Sleeping longer reduces the debt, but with a lower weight.
- Sleep debt is capped at a maximum of 30 minutes of sleep credit.

A positive value represents sleep debt; a negative value represents sleep credit.

### ⭐ Morning rating

After waking up, rate how rested you feel from **1 to 10**:

- Low ratings have a stronger influence on the adjustment.
- Ratings from 1 to 5 increase the correction.
- A rating of 9 makes a small downward adjustment.
- A rating of 10 makes a larger downward adjustment.
- Ratings from 6 to 8 are neutral.

The app also shows the average of your morning ratings from the last 7 days.

### 🎯 Tonight’s sleep target

The target combines your sleep need, sleep debt, and weighted morning ratings:

1. The 8-hour sleep need is the baseline.
2. Some sleep debt is added to tonight’s target.
3. Morning ratings adjust the target up or down.
4. The target is limited to **at least 7 hours** and **at most 10 hours**.
5. The result is rounded to the nearest 15 minutes.

### 🛏️ Bedtime and wake-up time

- When you start sleep now, the alarm is initially set for your target sleep plus 10 minutes to fall asleep.
- If you set a latest wake-up time, the alarm will ring no later than that time.
- The recommended bedtime is based on your sleep target and recent sleep habits.
- When enough weekday data is available, typical weekday wake-up times are considered separately from weekends.
- On weekends, the recommended wake-up time is kept from drifting too far from your usual weekday schedule.

The evening rating is saved with each night but does not directly affect the current calculation. Morning ratings are used for that adjustment.

## Tech stack

- Angular 20
- TypeScript
- SCSS
- Firebase Authentication
- Cloud Firestore
- PWA configuration with app icons and a web manifest

## Data and sign-in

The app uses Firebase for:

- user authentication,
- Google sign-in,
- email and password sign-in and password resets,
- storing personal sleep and nap records.

The Firebase configuration is in `src/app/app.ts`. Firestore security rules are in `firestore.rules`.

