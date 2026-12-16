# BARBER ARCADE ✂️🎮

הפורטל המרכזי לכל המשחקים של אבי וקוקו במספרה, מותאם למובייל ולעברית (RTL).

**כתובת קבועה:** https://shalevg12.github.io/barberPortal/

**שלט QR להדפסה:** https://shalevg12.github.io/barberPortal/qr.html

## משחקים

- [קרב המספריים — Barber Battle](https://shalevg12.github.io/barber-battle/)
- [מרוץ המספרה — Temple Run Maspera](https://shalevg12.github.io/templeRunMaspera/)
- [פלפי ברבר — Flappy Barber](https://shalevg12.github.io/flappyBarber/)

## הוספת משחק חדש

כל משחק נשאר בריפוזיטורי נפרד. כדי להוסיף משחק לפורטל, מוסיפים אובייקט נוסף למערך שבקובץ [games.js](games.js), עם המאפיינים:

- id — מזהה ייחודי
- portalName, icon — השם והסמל שמופיעים בפורטל. סדר המשחקים נקבע לפי סדר המערך.
- name, englishName — שמות להצגה
- description, category, label, symbol — טקסטים וכיתוב בכרטיס
- theme — battle, run או flappy (אפשר להוסיף עיצובים בעתיד)
- url — הכתובת הציבורית של המשחק

יש לעדכן גם את קישורי הגיבוי ב־index.html עבור דפדפנים ללא JavaScript ואת רשימת המשחקים בבדיקה. אין צורך לעדכן את קוד ה-QR: הוא תמיד מפנה לפורטל ולא למשחק מסוים.

## GitHub Pages

האתר סטטי (HTML, CSS, JavaScript) ולא דורש התקנה, בנייה או שרת.

ב-GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → main → /(root) → Save**.

לאחר שהפריסה פעילה, ניתן להיכנס לכתובת הקבועה ולהדפיס את השלט מתוך qr.html.

## תמונות וקוד QR

תמונות אבי וקוקו נלקחו ממשחקי המספרה הקיימים. קובץ QR סטטי נשמר ב-assets/portal-qr.png ומקודד לכתובת הקבועה.

תמונת השיתוף המאושרת היא `assets/masperet-gabay-approved-og-v3.jpg`. תהליך היצירה הידני ב־GitHub Actions שומר הצעה לבדיקה בלבד ואינו משנה את הקבצים במאגר.

## הדמויות והאנימציה

שני האתרים משתמשים בעותקים זהים של `assets/barbers.js` ושל `assets/costumes.svg`. בעדכון הדמויות יש לסנכרן את שני הקבצים בין הפורטל למשחק ולבדוק את שני האתרים. אין תלות בשרת נוסף. תמונות הפנים המקוריות מוצגות בשכבה נפרדת מהגוף. הגדרת הפחתת תנועה במכשיר מכבה את תנועות הקישוט.

## בדיקות מובייל

בדיקות מקומיות ב־Chromium עם Playwright ופרופיל זמני. הבדיקה אינה פונה לאתר החי. נדרש Python 3. אפשר להגדיר את המשתנה `CHROMIUM` לנתיב דפדפן קיים במקום התקנת Chromium.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/mobile.py
```
