# Strona rodowa

Strona o rodach Chylińskich, Królów, Mrozów, Gajewskich, Midaków i rodzin spokrewnionych. Buduje się ją z pliku GEDCOM, czyli z tego samego rodzaju pliku, który eksportuje i przyjmuje MyHeritage. Ten plik jest źródłem prawdy, a strona jest z niego tylko wytwarzana.

**Teraz drzewo zawiera wyłącznie osoby zmyślone.** Prawdziwe dane pojawią się po wykonaniu kroków poniżej.

## Co gdzie leży

| Miejsce | Co to jest | Czy trafia na GitHub |
|---|---|---|
| `prywatne/` | pełny GEDCOM, jego kopie, raport spójności | nigdy |
| `dane/drzewo-publiczne.ged` | wariant do pokazania, tworzony automatycznie | tak |
| `ustawienia.json` | decyzje o osobach żyjących | tak |
| `tresci/` | teksty o rodach i dane mapy | tak |
| `_site/` | gotowa strona do obejrzenia u siebie | nie, GitHub buduje ją sam |

## Podmiana drzewa, krok po kroku

Potrzebny jest program Node.js w wersji 20 lub nowszej (nodejs.org). Niczego więcej nie trzeba instalować.

1. W MyHeritage otwórz **Drzewo genealogiczne > Zarządzaj drzewami** i przy drzewie wybierz **Eksportuj do GEDCOM**. MyHeritage przyśle e-mail z odnośnikiem do pliku.
2. Zapisz plik na dysku. Nie wrzucaj go do repozytorium przez stronę GitHuba, bo tam ochrona z `.gitignore` nie działa.
3. W katalogu projektu uruchom:

   ```
   node skrypty/wczytaj.mjs "C:\Users\...\Pobrane\drzewo.ged"
   ```

   To jedno polecenie sprawdza, czy pliku da się użyć bez strat, tworzy raport spójności, wariant publiczny i stronę, a na koniec szuka danych osób, które miały być ukryte. Gdy coś się nie zgadza, zatrzymuje się i niczego nie podmienia.
4. Przeczytaj, ile osób żyjących i z jakimi danymi trafi na stronę. Otwórz `prywatne/raport-spojnosci.html`.
5. Otwórz `_site/index.html` i obejrzyj stronę.

Test na danych zmyślonych: `node skrypty/wczytaj.mjs testy/fikcyjne/drzewo-testowe.ged`

## Osoby żyjące

Za zmarłą uznawana jest tylko osoba, która ma wpisaną śmierć lub pochówek albo urodziła się ponad 110 lat temu. Bez daty urodzenia liczą się daty potomków. Każda inna osoba jest traktowana jako możliwie żyjąca. Jeśli ktoś zmarł, a w drzewie tego nie ma, dopisz śmierć.

W `ustawienia.json` pole `trybZyjacych` przyjmuje jedną z wartości:

- `jawnie`: pełne dane,
- `bez-szczegolow`: imię, nazwisko i relacje, bez dat, miejsc i notatek (ustawione teraz),
- `ukryj`: tylko napis „osoba żyjąca”.

Pole `ukryjNiepelnoletnich` (teraz `true`) dodatkowo ukrywa dzieci jako „osoba żyjąca”, do końca roku, w którym kończą 18 lat. Wiek liczony jest z daty urodzenia. Osoby bez tej daty skrypt wypisuje po wczytaniu; jeśli są wśród nich dzieci, dopisz je do wyjątków.

Pojedyncze osoby można potraktować inaczej, podając ich identyfikator z drzewa (widać go w edytorze, w nawiasie):

```
"wyjatki": [ {"id": "I123", "tryb": "ukryj"}, {"id": "I124", "tryb": "bez-szczegolow"} ]
```

Nie wpisuj tu nazwisk, bo ten plik trafia do repozytorium. Po każdej zmianie ustawień uruchom ponownie `node skrypty/wczytaj.mjs`. Identyfikatory mogą się zmienić po nowym eksporcie, dlatego skrypt wypisuje nazwiska wyjątków i zatrzymuje się, gdy pod numerem jest ktoś inny.

W każdym trybie pomijane są: przyczyny zgonu, e-maile, telefony, adresy osób żyjących, odnośniki do zdjęć oraz nazwiska właścicieli cudzych drzew z dopasowań Smart Match. Dane kontaktowe i odnośniki do zdjęć można włączyć ustawieniami `publikujDaneKontaktowe` i `publikujOdnosnikiDoZdjec`.

**Historia zostaje.** Git pamięta każdą zapisaną wersję. Jeśli ktoś poprosi o ukrycie po upublicznieniu repozytorium, zmiana ustawień usunie go ze strony, ale stary zapis nadal będzie w historii. Dlatego wyjątki najlepiej ustalić, zanim prawdziwe drzewo trafi do repozytorium. Wyczyszczenie historii oznacza w praktyce założenie repozytorium od nowa.

Automat szuka nazwisk (także odmienionych), dat i notatek osób ukrytych. Nie rozpozna opisu bez imienia, np. „najmłodsza wnuczka mieszka w Gdańsku”, ani zdrobnień. Takie notatki trzeba przejrzeć samemu.

## Publikacja

Zalecana nazwa repozytorium to `rod-chylinskich`, bo na adres https://soesspresso.github.io/rod-chylinskich/ prowadzi kod QR.

1. Załóż repozytorium jako prywatne i wyślij do niego ten katalog.
2. Przed wysłaniem uruchom `node skrypty/sprawdz.mjs`. Sprawdza pliki, gotową stronę i historię git.
3. Gdy zdecydujesz o publikacji, wejdź w **Settings > Pages** i jako źródło wybierz **GitHub Actions**.
4. Otwórz **Actions > Publikacja strony > Run workflow** i wpisz `PUBLIKUJ`. Publikacja nigdy nie uruchamia się sama.

Dwie ważne zasady GitHuba:

- Na bezpłatnym koncie strona działa tylko z repozytorium publicznego. Z prywatnego można publikować dopiero na planie płatnym, np. GitHub Pro ([dokumentacja](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)).
- Opublikowana strona jest widoczna dla wszystkich także wtedy, gdy repozytorium jest prywatne ([dokumentacja](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)). Dopóki chcesz pokazywać ją tylko sobie, oglądaj ją z dysku.

Strona prosi wyszukiwarki, by jej nie pokazywały. Zmienia to `indeksowanieWWyszukiwarkach`.

## Edytor

Strona ma zakładkę **Edytor**. Otwiera pełny plik GEDCOM z dysku, pozwala poprawić lub dodać osobę i powiązania, a potem pobrać nowy plik. Działa w przeglądarce i niczego nie wysyła. Zmienia tylko poprawione pola, reszta pliku zostaje taka sama. Pobrany plik wczytaj poleceniem z kroku 3.

## Powrót do MyHeritage

Do MyHeritage wysyłaj **pełny** plik (`prywatne/drzewo.ged` lub pobrany z edytora), nigdy wariant publiczny.

W MyHeritage wybierz **Drzewo genealogiczne > Importuj GEDCOM**. Trzeba jednak wiedzieć:

- **Import tworzy nowe, osobne drzewo.** Nie aktualizuje i nie scala obecnego ([pomoc MyHeritage](https://www.myheritage.com/help/en/articles/12851241-can-i-move-my-family-tree-from-one-family-site-to-another)).
- Scalanie jest możliwe w programie Family Tree Builder, ale powtórzone osoby usuwa się wtedy ręcznie ([pomoc MyHeritage](https://www.myheritage.com/help/en/articles/12851997-how-do-i-merge-two-family-trees)).
- GEDCOM nie zawiera zdjęć, najwyżej odnośniki do nich ([pomoc MyHeritage](https://www.myheritage.com/help/en/articles/12852096-how-do-i-upload-import-a-gedcom-file-to-my-family-site-on-myheritage)).
- Limit osób w planie MyHeritage nadal może obowiązywać przy imporcie. Sprawdź go na swoim koncie.

Praktyczny wniosek: wybierz jedno miejsce, w którym wprowadzasz zmiany. Jeśli edytujesz i tu, i w MyHeritage, zmian nie da się automatycznie połączyć.

## Teksty i mapa

Teksty rodów są w `tresci/rody/`, po jednym pliku na ród. `## ` zaczyna nagłówek, `- ` listę, `> ` uwagę. Lista rodów i przypisane nazwiska są w `tresci/rody.json`, a miejsca na mapie w `tresci/migracje.json` (szerokość, długość, nazwa i ewentualna uwaga o położeniu). Po zmianie uruchom `node skrypty/wczytaj.mjs`.

## Testy

`node --test testy/*.test.mjs`

## Wydruki

Każdy ród ma stronę `druk/<ród>.html` z przyciskiem „Drukuj lub zapisz PDF”. Powstaje automatycznie przy budowaniu, z tekstów w `tresci/rody/`, mapy i drzewa. Całość jest w `druk/wszystkie-rody.html`.

Mapa na stronach działa na bibliotece Leaflet 1.9.4 (kopia w `strona/js/leaflet.js`, licencja BSD-2 obok) i podkładzie OpenStreetMap, który przeglądarka czytelnika pobiera z `tile.openstreetmap.org`. Podpisu „© autorzy OpenStreetMap” nie wolno usuwać ([zasady](https://operations.osmfoundation.org/policies/tiles/)). Strony z mapą wysyłają adres witryny (Referer), bo wymagają tego te zasady. Wydruki mają rysunek schematyczny i niczego z zewnątrz nie pobierają.
