# Roadmapa

<!-- Centrum dowodzenia projektu: stan, co czeka na decyzję, etapy z krokami, pomysły na później, znane problemy.
Pisana po polsku (reguła językowa w `CLAUDE.md`). Aktualizuje ją `helio-end` (krok 3 listy kontrolnej skilla): zrobiony krok jest
odhaczany, nie usuwany; zakończony etap zwija się do jednej linii. -->

## Gdzie jesteśmy

Wersje do 3.1 są gotowe. Wersja 4.0 jest gotowa ([notatka projektowa](design/heliotrop-4.0.md)): silnik nie wchodzi
do projektu. Wszystko, co należy do silnika, leży w jednym katalogu (`.claude/heliotrop/`; kontrakt `contract.md`); bez bloku w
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
Ostatnie wydanie to 5.1.0 (2026-12-20). Obejmuje poprawki startu i delegowania w Codexie. Jeden build tworzy
paczki dla Claude Code i lokalnego Codexa w aplikacji ChatGPT na Windows. Oba warianty korzystają z tego
samego kontraktu, stanu i przekazania. Zapisują je w `.claude/heliotrop/`, a `CLAUDE.md` jest jedynym plikiem
instrukcji projektu. Projekty 4.x nie wymagają migracji, a stary kontrakt 3.x nadal działa. Następny krok to
próba obu wariantów na projekcie testowym. [Zmiany według wersji](../CHANGELOG.md#510--2026-12-20)

## Czeka na Ciebie

- Lokalna instalacja i przegląd hooków Codexa przed próbą w aplikacji ChatGPT. [Instrukcja](../README.md#codex-in-the-chatgpt-desktop-app-on-windows)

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

### ✓ Heliotrop 4.3–4.6, wydania z 2026-12-06 do 2026-12-14 ([historia zmian](../CHANGELOG.md))

### Heliotrop 5.0–5.1

- [ ] Próba instalacji, odświeżenia kopii i odinstalowania Codexa w aplikacji ChatGPT na Windows.
- [ ] Sprawdzenie startu Codexa przez `helio-start` w aplikacji ChatGPT, także gdy host pomija `SessionStart`.
- [ ] Próba przekazania Claude Code → Codex → Claude Code oraz weryfikacja dwóch równoległych subagentów,
  korekty raportu i dostępności pomiarów kontekstu.
- [ ] Sprawdzenie delegowania z `agent_type` i bez niego, w tym modelu i poziomu rozumowania uruchomionej roli.

### Wdrożenie

Silnik działa w prawdziwych sesjach, a jego zachowanie jest sprawdzone w praktyce.

- [ ] Przeinstalowanie wtyczki (patrz Czeka na Ciebie).
- [ ] Sprawdzenie, czy żadna inna wtyczka Claude Code nie nazywa się `heliotrop`.
- [ ] Pierwszy prawdziwy projekt (z kontraktem 3.x, notatkami 2.x lub kontraktem 1.x) przechodzi przez
  `/heliotrop:helio-init`, a jego sesje są obserwowane pod kątem: punktów kontekstu, zachowania strażnika, mapy
  dokumentów w kontrakcie, ścieżki kontraktu w subagentach (skill `helio-protocol`), raportu końcowego i przekazania.
- [ ] W projekcie po migracji sprawdzić, czy po wyłączeniu wtyczki i usunięciu `.claude/heliotrop/` dokumenty
  i instrukcje projektu pozostają użyteczne.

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
