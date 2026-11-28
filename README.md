# stronka
strona claude

## 📻 Radio GTA – radio jak w GTA 6 (folder `radio/`)

Aplikacja webowa (PWA) na iPhone'a. Stacje „grają” cały czas, także gdy ich nie słuchasz, tak jak w grze.
Przełączasz stację i trafiasz w środek utworu, który właśnie leci.

- Czysty HTML/CSS/JS, bez frameworków i backendu.
- Działa offline. Muzyka jest zapisana w pamięci aplikacji (IndexedDB) na Twoim telefonie.
- Aplikacja **nie pobiera muzyki**. Piosenki dodajesz sam z aplikacji **Pliki**.

### Jak to działa

Każda stacja ma stały **czas startu (epoch)** i **seed**. Z seeda powstaje zawsze ta sama, przetasowana
kolejność utworów. Jingle i wstawki DJ-a są wstawiane deterministycznie co 2–3 utwory.

```
pozycja = (teraz − epoch) mod łączna_długość_playlisty
```

Po przełączeniu aplikacja liczy, który utwór i która sekunda lecą teraz, i zaczyna od tego miejsca.
Gdy utwór się kończy, gra następny element z harmonogramu. Odtwarzana jest tylko jedna stacja naraz.
Reszta „gra” wyłącznie w obliczeniach.

| Plik | Co robi |
|---|---|
| `radio/index.html` | Strona aplikacji: jeden element `<audio>`, koło stacji |
| `radio/style.css` | Neonowy wygląd w klimacie Vice City |
| `radio/schedule.js` | Logika harmonogramu (tasowanie z seedem, pozycja na żywo) |
| `radio/db.js` | IndexedDB: stacje, pliki, długości utworów |
| `radio/app.js` | Interfejs, odtwarzanie, szum radiowy (Web Audio), Media Session |
| `radio/sw.js`, `radio/manifest.json` | Tryb offline, ikona, tryb pełnoekranowy (standalone) |
| `radio/tests/schedule.test.js` | Testy harmonogramu w Node |

### Funkcje

- Koło wyboru stacji w stylu GTA. Stuknij ikonę albo przeciągnij palcem po kole i puść.
  W trakcie przeciągania środek pokazuje, co **teraz** leci na wskazanej stacji.
- Na start wszystkie 24 stacje z gry (Cocoteo FM, Back Country Radio, AfroBank FM, The Chamber 106.6, Flash FM, Dirty South Classics, VCRR, Vice City FM, V-Rock i inne). Przy ponad 14 stacjach koło ma dwa pierścienie. Listy utworów: `muzyka/LISTY_UTWOROW.md`.
  Każda ma swój kolor. Bez logo Rockstara: możesz dodać własny obrazek jako logo.
- **Stacje** (przycisk w prawym górnym rogu): dodawanie, zmiana nazwy, koloru i logo, kolejność na kole, usuwanie.
- Utwory MP3/M4A oraz osobna lista **jingli i wstawek DJ-a**. Można zaznaczyć wiele plików naraz.
- Podgląd „Na antenie”: co leci teraz i co będzie dalej (z godzinami).
- Krótki szum radiowy przy przełączaniu, generowany przez Web Audio, bez pliku.
- **Wyłącz radio**: duży przycisk na dole i ikona ⏻ na górze koła.
- Ekran blokady: tytuł utworu i nazwa stacji. Przyciski ⏮ ⏭ przełączają **stacje**, nie utwory.
- Muzyka gra po zablokowaniu ekranu (jeden element `<audio>`).
- Po pauzie (np. połączenie telefoniczne) radio wraca „na żywo”, a nie tam, gdzie przerwało.

---

## 🚀 Publikacja na GitHub Pages – krok po kroku

GitHub Pages daje darmowy adres **HTTPS**. iPhone wymaga HTTPS, żeby działał service worker (tryb offline).

1. **Wgraj pliki do gałęzi `main`.**
   Jeśli zmiany są na innej gałęzi (np. `claude/...`), utwórz na GitHubie Pull Request i kliknij **Merge**.
   Folder `radio/` musi się znaleźć w `main`.
2. Na GitHubie wejdź w repozytorium → **Settings** (Ustawienia) → w menu po lewej **Pages**.
3. W sekcji **Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`, folder `/ (root)` → **Save**.
4. Poczekaj 1–2 minuty. Na górze strony Pages pojawi się adres, np.
   `https://TWOJA-NAZWA.github.io/stronka/`
5. Adres aplikacji to ten adres z dopiskiem **`radio/`**:
   **`https://TWOJA-NAZWA.github.io/stronka/radio/`**
   (dla tego repozytorium: `https://mixom157-pixel.github.io/stronka/radio/`).

> Repozytorium musi być publiczne albo mieć plan, który pozwala na Pages w prywatnych repozytoriach.

### Aktualizacja aplikacji

Po zmianie plików w `radio/` podbij numer wersji w `radio/sw.js`
(`const CACHE = 'gta-radio-v1'` → `'gta-radio-v2'`). Telefon pobierze nową wersję przy następnym
uruchomieniu i pokaże przycisk **Odśwież**. Twoja muzyka i stacje zostają.

---

## 📱 Dodanie do ekranu głównego iPhone'a

1. Otwórz **Safari** (to musi być Safari) i wejdź na `https://TWOJA-NAZWA.github.io/stronka/radio/`.
2. Stuknij przycisk **Udostępnij** (kwadrat ze strzałką w górę). Na nowszych iOS może być w menu **⋯**.
3. Przewiń w dół i wybierz **Do ekranu początkowego**.
4. Jeśli jest przełącznik **Otwórz jako aplikację internetową**, zostaw go włączonego.
5. Stuknij **Dodaj**. Na ekranie głównym pojawi się ikona **Radio GTA**.
6. **Od teraz otwieraj radio tylko z tej ikony.**
   Aplikacja z ekranu głównego ma **osobną pamięć** niż Safari. Muzykę dodaj już w aplikacji z ikony.

### Dodawanie muzyki

1. Najpierw skopiuj swoje pliki MP3/M4A do aplikacji **Pliki**
   (np. *iCloud Drive* albo *Na moim iPhonie*, przez AirDrop, kabel/Finder albo z chmury).
2. W radiu stuknij **Stacje** → wybierz stację → **+ Dodaj utwory (MP3 / M4A)**.
3. W oknie Pliki stuknij **Wybierz**, zaznacz wiele utworów i potwierdź.
   Aplikacja skopiuje je do swojej pamięci i odczyta długość każdego utworu.
4. Opcjonalnie dodaj **jingle i wstawki DJ-a**. Polecą automatycznie co 2–3 utwory.
5. Nazwa utworu to nazwa pliku. Najlepiej nazywaj pliki `Wykonawca - Tytuł.mp3`.
   Nazwę można też zmienić w aplikacji (✎).

Wyboru całego folderu nie ma, bo iOS go nie obsługuje. Zaznacz wiele plików naraz.

### Wskazówki

- **Pierwsze włączenie:** iOS wymaga dotknięcia ekranu, zanim zagra dźwięk. Stuknij środek koła albo stację.
- **Ekran blokady / CarPlay / słuchawki:** ⏭ i ⏮ zmieniają stację, ⏯ wstrzymuje.
- **Miejsce:** muzyka zajmuje miejsce w pamięci iPhone'a. Zajętość widać na dole ekranu **Stacje**.
  Zachowaj oryginały plików, bo usunięcie aplikacji z ekranu głównego usuwa też jej muzykę.
- **Przełącznik wyciszenia** nie wycisza muzyki. Szum przy zmianie stacji może być cichszy na starszych iOS.
- Dodanie lub usunięcie utworu zmienia harmonogram stacji. Bieżący utwór gra wtedy do końca.

---

## 🧪 Testy

Logika harmonogramu ma testy w Node (bez zależności):

```bash
npm test
```

Testy sprawdzają między innymi, że:

- wywołania w różnych chwilach tego samego utworu dają ten sam start i spójny offset;
- koniec utworu to dokładnie początek następnego;
- „przeskakiwanie” w losowe chwile daje tę samą oś czasu co liczenie krok po kroku;
- playlista powtarza się co pełny cykl;
- ten sam seed daje tę samą kolejność, niezależnie od kolejności plików na wejściu;
- wstawki są co 2–3 utwory.

Podgląd lokalny: `npm run serve` i otwórz `http://localhost:8080/radio/`.
