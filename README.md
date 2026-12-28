# Bilbana VR

Ett bilbanespel för Meta Quest 2 som körs direkt i headsetets webbläsare. Ingen installation behövs.

## Spela
1. Öppna spelets adress i webbläsaren i headsetet och välj **Starta i VR**.
2. Avtryckaren är gasen, greppknappen på sidan är bromsen. B eller Y pausar.
3. Styrspaken flyttar dig runt bordet (sidled) och höjer eller sänker dig (upp och ner). Tryck in den för att hamna mitt för bordet igen.
4. A eller X visar en tv i rummet med bilden inifrån bilen eller bakifrån.

I en loop måste bilen ha fart nog, annars faller den ner.

## Banan i ditt eget rum
Välj **Spela i ditt rum** i headsetet. Då syns ditt riktiga rum i stället för en miljö, och banan står på golvet eller i bordshöjd. Välj **Flytta banan** i menyn, eller håll in greppknappen när menyn är uppe och flytta handen. Greppa med båda händerna för att ändra storleken. Quest 2 visar rummet i svartvitt.

## iPad, telefon och dator
Välj **Spela här på skärmen**. På pekskärm finns GAS och BROMS på skärmen, och två kan spela på samma iPad. På dator: W och S, eller piltangenterna. Knappen **Vy** (tangent V) byter mellan hela banan, bakifrån, inifrån bilen och tv-kamera.

## Två spelare
Välj **Två** i menyn. Spelare 1 har headsetet och ena kontrollen, spelare 2 har den andra.
Spelare 2 öppnar samma adress på en dator eller platta och skriver koden som syns i headsetet. Skärmen visar spelare 2:s egen bil och om den leder.
Båda enheterna ska vara på samma wifi. Uppkopplingen går via den fria tjänsten PeerJS, sedan skickas läget direkt mellan enheterna.

## Utveckling
Ren JavaScript utan byggsteg. `python3 -m http.server` räcker för att köra lokalt, `npm test` kör testerna av fysik, banor och tävlingar.

| Fil | Innehåll |
| --- | --- |
| `js/track.js` | banbitar, färdiga banor, "bygg klart åt mig" |
| `js/sim.js` | fysik, bilarnas egenskaper, körhjälp, datorförare |
| `js/champ.js` | cup, grand prix, miniturnering |
| `js/env.js`, `js/cars.js`, `js/trackmesh.js` | miljöer, bilar och bana i 3D |
| `js/main.js` | menyer och styrning |
| `js/views.js` | kameravyer och förarplats |
| `js/screen.js`, `js/net.js` | skärmen för spelare 2 |

Bibliotek i `lib/`: three.js, PeerJS och qrcode-generator (MIT), Barlow Condensed (OFL).
