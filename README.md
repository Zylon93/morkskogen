# Mörkskogen

Ett 3D-överlevnadsspel med blockfigurer för hela familjen. Håll lägerelden vid liv, rädda de sex barnen och nå dag 99, ensam eller upp till fyra tillsammans.

## Så spelar man

- Allt byggs av **ved** och **skrot**. Stolar, däck, radioapparater och motorer från husen mals ner i den röda kvarnen.
- Vapen, yxor och säckar hittas i kistor eller byts mot pälsar hos pälshandlaren (dag 2, sedan var tredje dag).
- Varje sorts säng och varje räddat barn gör att en dag extra går per natt.
- Första natten stirrar Väsendet bara. Kultisterna anfaller elden var fjärde natt.
- Elden har sex nivåer i nya spel. Varje nivå öppnar mer av skogen, som är 184 meter till kanten. Gamla sparningar behåller den lilla skogen.
- Kistor ger en sak var. Varje päls kan bytas en gång per spelare.

## Platser i skogen

- **Älvängen**: plantera ekollon från svampvargarna vid moderträdets rötter. Belöning: stark yxa och älvtavla (älvodlingar).
- **Diamantslottet** (◆ på kartan från lägereld nivå 3): tre våningar med tre vågor kultister på varje. Gallret till nästa trappa öppnas när våningen är rensad. I skattrummet finns en diamantkista (5 diamanter till alla spelare som är där) och en rubinkista med ett vapen eller en utrustning. Repet i hörnet leder ut. Öppnar igen efter 20 minuter, en nivå svårare (högst nivå 4, jättar från nivå 3). Fler spelare ger fler fiender. Framstegen finns kvar om man dör eller går ut.
- **Verkstaden**: hitta tre städbitar, bygg städet och smid motorsåg, ammolåda eller bandage.
- **Vulkanen** (stora skogen): lava bränns. Offra skrot och pälsar vid altaret för belöningar.
- **Snöområdet** (stora skogen): man fryser utan varm jacka. Isbjörnen vaktar en frusen diamantkista.
- **Sågverket**: starta sågen med en bensindunk, sedan blir all ved dubbelt i tre nätter. En alfavarg vaktar huset.
- **Övergivna byn**: fyra hus att leta i. Ring i klockan så kommer fyra vargar, besegra dem så öppnas diamantkistan.
- **Storlek**: Liten, Stor eller Jättestor skog väljs på startskärmen.
- **Fyren** på ön i sjön: tänd den med en bensindunk så ritas hela skogen in på kartan, och den lyser hela natten.
- **Gläntan**: linda den skadade älgkalven, mata den två gånger och skydda den mot vargarna. Sedan vaktar den lägret.

## Bygg vid arbetsbänken

Nivå 2: hammare (titta på ett bygge och tryck Flytta eller G) och varm jacka. Nivå 3: radar, fartplatta och biobränsleverk. Nivå 4: teleporter (bygg två).

På startskärmen väljer man Liten eller Stor skog innan man startar en ny skog.

## Installera i Dockhand

1. Skapa en ny stack i Dockhand som heter **morkskogen**.
2. Välj att hämta den från Git-repot (privat repo: lägg in din GitHub-token). Compose-filen heter `compose.yml`.
3. Lägg till miljövariabeln **GITHUB_TOKEN** i stacken med samma token. Den används för att spelet ska kunna uppdatera sig självt.
4. Starta stacken. Första bygget tar någon minut.
5. Öppna `http://<serverns-ip>:8095` på mobilen eller datorn, eller `http://hemmet:8095` via Tailscale.

## Spela tillsammans

- Den som först trycker **Gå in i skogen** (eller **Fortsätt**) blir värd. Värdens skog sparas på värdens enhet.
- De andra öppnar samma adress, skriver sitt namn och trycker **Gå med**.
- Lämnar värden tar nästa spelare över automatiskt. Den som kommer sent kan gå med mitt i.

## Uppdatera

Det sker av sig självt. Servern kollar GitHub var 2:a minut och hämtar nya versioner.
Är det bara spelet som har ändrats räcker det att ladda om sidan. Ändras servern startar den om sig själv på någon sekund.
Utan `GITHUB_TOKEN` kör stacken den version som byggdes in och uppdateras bara vid redeploy i Dockhand.

## HTTPS via Tailscale (valfritt)

```sh
docker exec tailscale tailscale serve --bg --https=8095 http://127.0.0.1:8095
```

Spelet byter automatiskt till säker anslutning (wss) när det öppnas över https.

## Bra att veta

- Servern har inga beroenden, bara Node.js. `GET /health` visar antal spelare och vem som är värd.
- Klasser, diamanter och rekord sparas per webbläsare.
- Ingen inloggning: exponera inte porten mot internet, använd hemmanätverket eller Tailscale.


## Topplista
Servern sparar en topplista över hur många nätter varje spelare har överlevt. Den syns på startskärmen.
Listan sparas i volymen `morkskogen-data` (mappen `/data` i containern). Lägg gärna in volymen genom att uppdatera stacken i Dockhand en gång, annars nollställs listan när containern byggs om.


## 3D-modeller

Varg, hund och fladdermus kommer från Quaternius (CC0) via OpenGameArt, konverterade till glTF (JSON). Ligger i `public/models/`.
