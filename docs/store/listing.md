# App Store page (draft, waits for the owner's yes)

Everything here is typed into App Store Connect by hand. Nothing in it is published by the code.

| Field | Text | Room |
|---|---|---|
| Name | Magus Valley | 12 of 30 |
| Subtitle | Outlast the dead with magic | 27 of 30 |
| Promotional text | Night falls over the valley, and the dead come out of the snow. You are the last magus, and twelve powers answer you. How long can you stand? | 141 of 170 |
| Keywords | zombie,survival,horror,wizard,open world,magic,physics,snow,undead,offline,sword,storm,action,winter | 99 of 100 |
| Category | Games: Action, Adventure | |
| Price | Free. One in-app purchase | |
| Copyright | 2027 and the seller's name | |

## Description

Survive as long as possible.

Winter has swallowed the valley, and the dead walk in it. They hear your steps, search where they last saw you, call the others and come from every side: out of drifts, out of the river, out of the mist between the trees. You are one man in a green robe. But the storm listens to you.

TWELVE POWERS, NO MANA BAR
Hurl a crowd down a hillside with wind. Set the woods alight and let the fire do the hunting. Call a dragon out of the river. Hold twenty of them in the air and let go. Freeze, blind, bury, slow, cut. Every power moves the real valley: trees fall, roofs break, snow melts, water runs. Use too much and you tire, so choose your moment.

THE DEAD THINK AS A CROWD
They listen more than they look. They lose you, and search. They take different sides. Some crawl under the snow, some wait until you look away, and one is taller than the houses' doors.

NO TWO NIGHTS THE SAME
Day and night, clear skies and white-out storms, sleepers, marches, a tide at the river. The valley builds up its fear and lets it go again; there are no waves and no timers.

LIT DOORS
Carry medicine to the last four houses. A lit door holds the dead back for a while.

YOUR RECORD
Longest night, most defeated, twenty deeds, robes and colors of magic to earn. Four ways to begin, from gentle to white.

Plays without the internet. No account. No energy, no loot boxes, no second currency.

One optional ad: watch it to rise again once in a run, or don't. Magus Valley Premium is a single purchase that removes the ad, gives you that one rise in every run at once, and adds robes and magic effects. It gives no extra power.

## What is new (version 1.0)

The valley opens.

## In-app purchase

| Field | Text |
|---|---|
| Type | Non-consumable |
| Product ID | com.zubersss.magusvalley.premium |
| Reference name | Premium |
| Price | USD 2.99 (Apple sets the matching price elsewhere) |
| Display name | Magus Valley Premium (20 of 35) |
| Description | No ads, one instant rise a run, robes, magic looks (50 of 55) |
| Review picture | a screenshot of the Premium page with its price, taken on your iPhone from the TestFlight build |
| Family Sharing | off (can be turned on later, never off again) |

## Age rating questions

| Question | Answer | Why |
|---|---|---|
| Cartoon or fantasy violence | Frequent | fighting the dead with magic and a sword |
| Realistic violence, prolonged graphic violence | None | no blood sprays, no gore, no living people are hurt by the player |
| Horror or fear themes | Frequent | the undead, darkness, being hunted |
| Guns or other weapons | Infrequent | one sword |
| Profanity, sexual content, nudity, alcohol, drugs, gambling, contests, loot boxes | None | |
| Medical or treatment information | None | medicine is only a thing that is carried |
| Unrestricted web access, user-made content, messaging | No | |
| Advertising | Yes | one optional rewarded ad |
| Parental controls, age assurance | No | |

With these answers Apple's tables give 13+. Apple decides; the number shown after the questions is the one that counts. The app is not made for children and does not go into the Kids category.

## Notes for App Review

Magus Valley is a single-player survival game. It has no account and needs no sign-in, and it works fully offline except for the ad and the purchase.

How to see the two things that earn money:
1. The ad. Press Start survival, choose any way, and stand still: the dead reach you within one or two minutes. On the screen that follows, "Watch ad to revive" shows one rewarded ad (Google AdMob). It is optional, is offered once in a run, and "Start new run" and "Main menu" are always there. No ad is shown at any other time, and the ad service is not started before that screen.
2. Premium (com.zubersss.magusvalley.premium, non-consumable). Main menu, Premium. Restore purchases is on the same page and in Settings. With Premium the ad button is replaced by "Rise again" and the ad service is never used. It changes looks and removes the ad; it gives no more health or power than the free revive.

The app does not track and does not use the advertising identifier, so it shows no App Tracking Transparency question. Where the law asks for consent (EEA, UK, Switzerland), Google's consent form appears before the first ad and can be opened again under Privacy.

The game's world, code and sounds are part of the app; no code is downloaded. It is drawn with WebKit's own graphics (WebGPU) inside the app, with native haptics, purchases, saving and life-cycle handling.
