# 2026-12-05-reel-claude-hacks

Publication : 2026-12-05 à 16:30 (heure d'Algérie) — série Reels « Claude × Store »
Format : Reel ~29 s, 1080×1920, écran réel (n8n) aux couleurs IXEAM, son pro — `reel.mp4` (musique, clics), couverture `cover.jpg`

## Caption (copier-coller)

```
3 Hacks باش Claude يخدم خير في n8n ⚡

▫️ $fromAI: بلاصة ما تكتب رقم الطلبية بيدك، Claude يعمّر الـ Parameter تاع الـ Tool وحدو من الميساج.
▫️ Memory بـ sender_id: كل كليان عندو ذاكرة تاعو، والمحادثات ما يتخلطوش.
▫️ Pin data: تثبّت جواب تجريبي في الـ Node وتجرّب الـ Workflow بلا ما تخلص Tokens وبلا كليان حقيقي.
▫️ كلش في Workflow حقيقي: AI Agent + Claude + Shopify.

📌 سجّل الـ Reel باش ترجعلو
💬 اكتب HACKS في الكومنتار ونبعثلك الـ Expressions الـ 3 في الـ DM
🔁 بارطاجيه مع صاحبك اللي يخدم بـ n8n

تابع IXEAM AI Labs — كل أسبوع نشرحو AI و Automation بالدارجة

#n8n #Claude #AIAgent #NoCode #Automation #Shopify #AI #Workflow #ذكاء_اصطناعي #ecommerce #تجارة_إلكترونية #الجزائر #dz #algerie #ecommercedz
```

## Premier commentaire à épingler

```
شكون فيهم تجربو الأول: 1، 2 ولا 3؟ 👇
```

## Story

Partage le Reel en story avec un sticker Sondage :

- Question : شكون الـ Hack اللي تجربو؟
- Option 1 : $fromAI ✨
- Option 2 : Pin data 📌

## Réponse DM au mot-clé HACKS

```
مرحبا 👋 هاهم الـ 3 Hacks:

1) $fromAI — في الـ Parameter تاع الـ Tool (مثال: Order ID):
{{ $fromAI('order_id', 'The order number') }}
Claude يعمّرو وحدو من الميساج تاع الكليان.

2) Memory — في Simple Memory: Session ID = Define below، والـ Key:
{{ $json.body.sender_id }}
هكذا كل كليان عندو ذاكرة تاعو.

3) Pin data — في الـ Output تاع أي Node، اضغط على 📌 Pin. التجارب الجاية تستعمل الداتا المثبتة بلا ما تعيّط للـ API.
ما تنساش تنحّي الـ Pin قبل ما تحط الـ Workflow Active.
```

## Voix-off (optionnel, à coller dans ElevenLabs)

```
ثلاث hacks باش كلود يخدم خير في n8n.
الأول: fromAI. بلاصة ما تكتب رقم الطلبية بيدك، كلود يعمر الـ parameter وحدو من الميساج.
الثاني: الـ memory. حط الـ key هو sender id تاع الكليان، هكذا كل كليان عندو ذاكرة تاعو.
الثالث: pin data. تثبت جواب تجريبي في الـ node، وتجرب الـ workflow بلا ما تخلص tokens.
شكون فيهم تجربو الأول؟ اكتب HACKS في الكومنتار.
```
