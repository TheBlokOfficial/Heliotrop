# Roadmapa

<!-- Centrum dowodzenia projektu: stan, co czeka na decyzję, etapy z krokami, pomysły na później, znane problemy.
Pisana po polsku (reguła językowa w `CLAUDE.md`). Aktualizuje ją `helio-end` (krok 3 listy kontrolnej skilla): zrobiony krok jest
odhaczany, nie usuwany; zakończony etap zwija się do jednej linii. -->

## Gdzie jesteśmy

Wersje do 3.1 są gotowe. Wersja 4.0 jest gotowa ([notatka projektowa](design/heliotrop-4.0.md)): silnik nie wchodzi
do projektu. Wszystko, co należy do silnika, leży w `.claude/heliotrop/` (kontrakt `contract.md`); bez bloku w
`CLAUDE.md` i bez narzucanych dokumentów. Silnik wymaga jakości dokumentów, nie ich rodzaju: dokumenty projektu
zostają w projekcie, w jego formatach, a kontrakt tylko na nie wskazuje. Projekty 3.x działają dalej, dopóki
`/heliotrop:helio-init` ich nie zmigruje. Wersja 4.1 jest gotowa ([rejestr](decisions.md)): sekcja `Core rules` zamiast
`Hard rules`, tryby pracy (Build, Conversation) zamiast „rodzajów pracy”, `handover` scalony z `end`, obsługa
awarii w regułach orkiestratora i protokole. Wersja 4.2 jest gotowa ([rejestr](decisions.md)): start sesji wstrzykuje
tylko reguły orkiestratora (do 8000 znaków), a kontrakt i wskazówki pracy (`core/working.md`) czyta w pierwszym z
pięciu kroków startu; każdy dokument, do którego silnik pisze, ma reguły zadeklarowane w kontrakcie (gdy ich brak,
silnik proponuje domyślne z `helio-write-doc`, a do decyzji aktualizuje dokument na miejscu, niczego nie usuwając ani
nie skracając); `helio-end` to lista sześciu kroków; każdy skill ma przedrostek `helio-` (`helio-init`, `helio-end`,
`helio-protocol`, `helio-write-doc`), więc goła nazwa (`/helio-init`) nie koliduje z wbudowanym `/init` (H7).
Istniejące kontrakty działają bez uruchamiania `/heliotrop:helio-init`; zmieniają się tylko nazwy komend (H8).
Następny krok: obserwacja w prawdziwych projektach, w tym migracja z 3.x.

## Czeka na Ciebie

- Obserwacja wersji 4.2 w realnych sesjach i uwagi do kolejnej.
- Przeinstalowanie wtyczki z wersji 4.2 (README). Komendy to teraz `/heliotrop:helio-init` (lub `/helio-init`) i
  `/heliotrop:helio-end` (lub `/helio-end`); przekazanie robi `helio-end`.

## Etapy

### ✓ Heliotrop 1.0, gotowe 2026-10-30 ([sesja](sessions/2026-10-30-heliotrop-1.0.md))

### ✓ Heliotrop 1.1: roadmapa jako centrum dowodzenia, gotowe 2026-10-30 ([sesja](sessions/2026-10-30-command-center.md))

### ✓ Heliotrop 1.2: odsyłanie do roadmapy, sprawy poboczne na koniec, gotowe 2026-10-30 ([sesja](sessions/2026-10-30-command-center.md))

### ✓ Heliotrop 2.0: krótki, organiczny silnik, gotowe 2026-10-30 ([notatka projektowa](design/heliotrop-2.0.md))

### ✓ Heliotrop 2.1: rodzaje pracy w rdzeniu, gotowe 2026-10-30

### ✓ Heliotrop 3.0: kontrakt, strażnik, gotowe 2026-10-30 (zatwierdzone i wypchnięte; poprzeczka jakości wycofana w 3.1)

### ✓ Heliotrop 3.1: struktury silnika zamiast poprzeczki jakości, gotowe 2026-10-31 ([rejestr](decisions.md))

### ✓ Heliotrop 4.0: silnik poza projektem, gotowe 2026-11-03 ([notatka projektowa](design/heliotrop-4.0.md))

### ✓ Heliotrop 4.1: Core rules, tryby pracy, jedno `end`, obsługa awarii, gotowe 2026-11-03 ([rejestr](decisions.md))

### ✓ Heliotrop 4.2: krótkie wstrzyknięcie, kontrakt czytany na starcie, reguły dokumentów, przedrostek `helio-`, gotowe 2026-12-06 ([rejestr](decisions.md))

### Wdrożenie

Silnik działa w prawdziwych sesjach, a jego zachowanie jest sprawdzone w praktyce.

- [ ] Przeinstalowanie wtyczki (patrz Czeka na Ciebie).
- [ ] Sprawdzenie, czy żadna inna wtyczka Claude Code nie nazywa się `heliotrop`.
- [ ] Pierwszy prawdziwy projekt (z kontraktem 3.x, notatkami 2.x lub kontraktem 1.x) przechodzi przez
  `/heliotrop:helio-init`, a jego sesje są obserwowane pod kątem: punktów kontekstu, zachowania strażnika, mapy
  dokumentów w kontrakcie, ścieżki kontraktu w subagentach (skill `helio-protocol`), raportu końcowego i przekazania.
- [ ] Test odinstalowania: po usunięciu `.claude/heliotrop/` nic poza nim nie wspomina silnika i nic się nie psuje.

### Pomiar

Koszt i przebieg sesji znów da się zmierzyć.

- [ ] Przywrócenie skryptu metryk i agenta-doktora z historii git, z nazwami Heliotrop, czytających transkrypty z
  `~/.claude/heliotrop-archive/` (i `~/.claude/stack-archive/` dla sesji 0.x). [CHANGELOG](../CHANGELOG.md)

## Później

- Pomiar, z czego składa się ok. 57k tokenów, które sesja niesie przed pierwszą wiadomością.
- Metryka `briefSizeReadK`: ile czytania (w tys. tokenów) zleca brief, na agenta; wymaga przywróconych metryk.
- Decyzja, czy role tylko do odczytu (researcher, reviewer, verifier) dostają własne progi budżetu.

## Znane problemy

- Brak.
