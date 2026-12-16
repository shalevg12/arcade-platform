# ✂️ barberCommon — מודעות המשחקים של אבי וקוקו

מודול JavaScript משותף לפרסומות הקומיקס המונפשות במשחקי המספרה: **Flappy Barber**, **Temple Run Maspera** **Barber Battle** ו־**Gabay Racing**. ללא שרת, ללא תשלום וללא צורך להפעיל GitHub Pages ברפו הזה.

## שילוב במשחק חדש

```html
<script async src="https://cdn.jsdelivr.net/gh/shalevg12/barberCommon@COMMIT/ads.js"
        integrity="sha384-DIGEST" crossorigin="anonymous"></script>
<script>
let client;
const ads = () => client ??= window.BarberCommonAds?.create({
  gameId: 'newBarberGame',
  deathsPerAd: 2,
  durationSeconds: 15,
  playerId: () => 'guest'
});

function onGameOver() { ads()?.recordGameOver(); }
function onRemoveAdsClick() { ads()?.removeAds(); }
</script>
```

## התנהגות

- כל **שתי פסילות** באותו משחק מוצגת מודעה, רק לאחר שהסיבוב הסתיים.
- מודעה ראשונה: דילוג אחרי **5 שניות**; שנייה: אחרי **3 שניות**; שלישית ואילך: **דילוג מיידי**.
- הסרטון המונפש נמשך **15 שניות** אם לא מדלגים עליו, ומסתיים אוטומטית.
- `removeAds()` הוא **פאנץ׳ בלבד**: „סתם, אי אפשר לבטל פרסומות 😅 אבל העיקר הבריאות והתסרוקת! ✂️”. הלחיצה לא מבטלת שום מודעה.
- מצב הפסילות והצפיות נשמר מקומית תחת `barberCommon:ads:v1` לצורך תאימות למשתמשים קיימים. שדות `adFree` מגרסאות קודמות אינם מקנים פטור.
- הצפיות נספרות **לכל מזהה שחקן** בכל המשחקים בדפדפן ובדומיין `shalevg12.github.io`. הפסילות נספרות בנפרד לכל משחק. `guest` אינו חשבון משתמש — אין סנכרון בין מכשירים.
- ב־Barber Battle הפסד של **קרב שלם** הוא פסילה אחת. ב־Temple Run וב־Flappy Barber כל סיום ריצה / מעוף הוא פסילה.
- המדיה מוטמעת ב־`ads.js` כאיורי SVG ותמונות WebP להנפשה ב־Canvas ואין צורך באחסון קבצים נפרד.

## אירוח והפצה

הקובץ המקורי נמצא ברפו הזה ב־`ads.js`. המשחקים טוענים אותו באמצעות CDN חינמי (jsDelivr) שמגיש ישירות קבצים מה־GitHub הציבורי. שינויים ב־`main` עשויים להופיע ב־CDN באיחור עקב מטמון.

תיקיית `barberCommon/` הישנה ברפו `barber-battle` נשמרת זמנית לתאימות עם גרסאות קודמות שכבר נטענו במכשירי הלקוחות.

## Review and release

Edit src/ads.js (API and styles) and src/film.js (timed animation). The layer atlas and unmodified WebP cutouts come from Gabay Racing. Run `python3 build.py` to generate ads.js and print its SHA-384 integrity value. Commit the generated script with its sources.

Serve this directory locally and open preview.html for the four-film selector with instant skip and no storage writes. The production script tag omits data-screening. Run `python3 tests/library.py` and `python3 tests/ad.py` with Python Playwright and its Chromium and WebKit browsers installed. CHROMIUM and WEBKIT optionally specify executable paths.

After approval, replace COMMIT and sha384-DIGEST with the full release SHA and its matching integrity value. Verify the CDN bytes against the build before changing the script tag in all four games. Keep async loading and anonymous CORS. Roll back both values together. This branch changes no live game pins.


## Commercial rotation

The optional `next` field in `barberCommon:ads:v1` starts at zero on upgrade. Each due impression advances it once, even when skipped. All four game paths share this cursor on the same browser origin. Loss counters stay per game and player. Skip progression stays per player. Concurrent calls within the same page reuse the pending promise.

To add a film, put a unique descriptor with id, name, title, beats and draw(ctx,width,height,seconds,reducedMotion) in src/spots, append it to catalog in src/ads.js and rebuild. The original Racing film uses src/film.js. Shared actor and stage helpers live in src/spots/cast.js. Only the selected renderer runs. No images or fonts are fetched during playback.
