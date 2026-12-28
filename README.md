# Bilbana VR

Ett bilbanespel för Meta Quest 2 som körs direkt i headsetets webbläsare. Ingen installation behövs.

## Spela
1. Öppna spelets adress i webbläsaren i headsetet och välj **Starta i VR**.
2. Avtryckaren är gasen, greppknappen på sidan är bromsen. B eller Y pausar.
3. Styrspaken framåt och bakåt zoomar in och ut, i sidled flyttar den dig runt bordet. A eller X byter plats: vid bordet, sittande i bilen, eller vid bordet med tv. Tryck in den för att hamna mitt för bordet igen.
4. A eller X visar en tv i rummet med bilden inifrån bilen eller bakifrån.

I en loop måste bilen ha fart nog, annars faller den ner.

## Banan i ditt eget rum
Välj **Spela i ditt rum** i headsetet. Då syns ditt riktiga rum i stället för en miljö, och banan står på golvet eller i bordshöjd. Välj **Flytta banan** i menyn, eller håll in greppknappen när menyn är uppe och flytta handen. Greppa med båda händerna för att ändra storleken. Quest 2 visar rummet i svartvitt.

## iPad, telefon och dator
Välj **Spela här på skärmen**. På pekskärm finns GAS och BROMS på skärmen, och två kan spela på samma iPad. På dator: W och S, eller piltangenterna. Knappen **Vy** (tangent V) byter mellan hela banan, bakifrån, inifrån bilen och tv-kamera.

## Två till fyra spelare
Välj antal spelare i menyn. Spelare 1 har headsetet. Spelare 2 kan köra med den andra handkontrollen eller med en egen telefon, spelare 3 och 4 kör med telefon, iPad eller dator.
Öppna samma adress på telefonen, skriv koden som visas i headsetet och välj **Kör en bil**. Koden är alltid densamma och telefonen minns den. Var och en väljer bil, färg och körhjälp på sin egen skärm. **Bara titta** visar loppet utan att köra.
Enheterna ska vara på samma wifi. Uppkopplingen går via den fria tjänsten PeerJS, sedan skickas läget direkt mellan enheterna. Med tre eller fyra bilar får banan fyra spår.

## Backar, säng och bord
Uppför och nedför kan byggas flera efter varandra. I det egna rummet kan du under **Flytta banan** ange eller mäta höjden på en säng eller ett bord. Då bygger **Upp till sängen** backen åt dig, och banans topp hamnar på rätt höjd.

## Utveckling
Ren JavaScript utan byggsteg. `python3 -m http.server` räcker för att köra lokalt, `npm test` kör testerna av fysik, banor och tävlingar. Kör `npm run version` före varje push, annars kan webbläsaren blanda gamla och nya filer.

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

## Fler spelare
Spelare 1 öppnar sidan i sitt Quest och trycker på Anslut fler spelare. De andra öppnar samma adress på telefon, iPad eller ett eget Quest, skriver koden och väljer Kör en bil eller Kör en bil i VR. Alla ska vara på samma wifi. `js/gast.js` är VR-läget för den som ansluter.
